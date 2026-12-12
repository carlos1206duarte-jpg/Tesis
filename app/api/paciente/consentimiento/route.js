import { NextResponse } from 'next/server'
import { getSupabaseAdmin, BUCKET_FOTOS, cedulaValida, fechaHoyColombia } from '@/lib/server/supabaseAdmin'

const MAX_FIRMA_BYTES = 1024 * 1024 // 1 MB

// Guarda un consentimiento firmado por el paciente.
// Repite todas las validaciones en el servidor: no se confía en lo que envía el navegador.
export async function POST(request) {
  try {
    const cuerpo = await request.json()
    const tipo = cuerpo?.tipo
    const cedula = String(cuerpo?.cedula || '').trim()
    const nombre = String(cuerpo?.nombre || '').trim().slice(0, 120)
    const apellidos = String(cuerpo?.apellidos || '').trim().slice(0, 120)
    const firma = String(cuerpo?.firma || '')

    if (tipo !== 1 && tipo !== 2) return NextResponse.json({ ok: false, error: 'Tipo de consentimiento inválido' })
    if (!cedulaValida(cedula)) return NextResponse.json({ ok: false, error: 'Cédula inválida' })
    if (tipo === 1 && (!nombre || !apellidos)) return NextResponse.json({ ok: false, error: 'Complete nombres y apellidos' })
    if (!firma.startsWith('data:image/png;base64,')) return NextResponse.json({ ok: false, error: 'Firma inválida' })
    const firmaBytes = Buffer.from(firma.slice('data:image/png;base64,'.length), 'base64')
    if (firmaBytes.length === 0 || firmaBytes.length > MAX_FIRMA_BYTES) return NextResponse.json({ ok: false, error: 'Firma inválida' })

    const db = getSupabaseAdmin()

    const { data: existentes, error: errC } = await db.from('consentimientos').select('tipo').eq('cedula', cedula)
    if (errC) throw new Error(errC.message)
    const tiene = (t) => existentes.some(c => c.tipo === t)
    if (tiene(tipo)) return NextResponse.json({ ok: false, error: `Este paciente ya tiene el Consentimiento ${tipo} firmado` })
    if (tipo === 2 && !tiene(1)) return NextResponse.json({ ok: false, error: 'Debe firmar primero el Consentimiento 1' })

    // Paciente: se reutiliza si ya existe; en el Consentimiento 1 se crea si no existe
    const { data: pac, error: errP } = await db.from('pacientes').select('id').eq('cedula', cedula).maybeSingle()
    if (errP) throw new Error(errP.message)
    let pacienteId = pac?.id
    if (!pacienteId) {
      if (tipo === 2) return NextResponse.json({ ok: false, error: 'Paciente no encontrado' })
      const { data: nuevo, error: errN } = await db.from('pacientes').insert({ nombre, apellidos, cedula }).select('id').single()
      if (errN) throw new Error(errN.message)
      pacienteId = nuevo.id
    }

    // Firma: se guarda en Storage; si falla, se conserva como data URL (igual que antes)
    let firmaUrl = firma
    const ruta = `firmas/${cedula}_c${tipo}_${Date.now()}.png`
    const { error: errUp } = await db.storage.from(BUCKET_FOTOS).upload(ruta, firmaBytes, { contentType: 'image/png', upsert: false })
    if (!errUp) firmaUrl = db.storage.from(BUCKET_FOTOS).getPublicUrl(ruta).data.publicUrl
    else console.warn('No se pudo subir la firma a Storage, se guarda como data URL:', errUp.message)

    const { error: errIns } = await db.from('consentimientos').insert({
      paciente_id: pacienteId,
      cedula,
      tipo,
      pdf_url: firmaUrl,
      fecha_firma: fechaHoyColombia()
    })
    if (errIns) throw new Error(errIns.message)

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Error al guardar consentimiento:', e)
    return NextResponse.json({ ok: false, error: 'Error al guardar el consentimiento. Intente de nuevo' }, { status: 500 })
  }
}
