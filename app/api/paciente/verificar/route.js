import { NextResponse } from 'next/server'
import { getSupabaseAdmin, cedulaValida } from '@/lib/server/supabaseAdmin'

// Verifica si un paciente puede firmar el Consentimiento 1 o 2.
// Solo devuelve lo mínimo necesario (nombre para mostrar en pantalla).
export async function POST(request) {
  try {
    const { tipo, cedula: cedulaBruta } = await request.json()
    const cedula = String(cedulaBruta || '').trim()
    if (!cedulaValida(cedula)) {
      return NextResponse.json({ ok: false, error: 'Ingrese un número de cédula válido (solo números)' })
    }
    const db = getSupabaseAdmin()

    const consentimientos = async (t) => {
      const { data, error } = await db.from('consentimientos').select('id').eq('cedula', cedula).eq('tipo', t).limit(1)
      if (error) throw new Error(error.message)
      return data.length > 0
    }

    if (tipo === 1) {
      if (await consentimientos(1)) return NextResponse.json({ ok: false, error: 'Este paciente ya tiene el Consentimiento 1 firmado' })
      return NextResponse.json({ ok: true })
    }

    if (tipo === 2) {
      if (!(await consentimientos(1))) return NextResponse.json({ ok: false, error: 'Debe firmar primero el Consentimiento 1' })
      if (await consentimientos(2)) return NextResponse.json({ ok: false, error: 'Este paciente ya tiene el Consentimiento 2 firmado' })
      const { data: pac, error } = await db.from('pacientes').select('nombre, apellidos').eq('cedula', cedula).maybeSingle()
      if (error) throw new Error(error.message)
      if (!pac) return NextResponse.json({ ok: false, error: 'Paciente no encontrado' })
      return NextResponse.json({ ok: true, paciente: pac })
    }

    return NextResponse.json({ ok: false, error: 'Tipo de consentimiento inválido' })
  } catch (e) {
    console.error('Error al verificar paciente:', e)
    return NextResponse.json({ ok: false, error: 'Error al verificar. Intente de nuevo' }, { status: 500 })
  }
}
