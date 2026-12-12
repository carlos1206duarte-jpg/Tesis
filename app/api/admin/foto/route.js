import { NextResponse } from 'next/server'
import { adminDesdeRequest } from '@/lib/server/auth'
import { getSupabaseAdmin, BUCKET_FOTOS, cedulaValida } from '@/lib/server/supabaseAdmin'

const MAX_BYTES = 5 * 1024 * 1024
const EXTENSIONES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'image/gif': 'gif' }

// Sube una foto de la exploración clínica y devuelve su URL pública
export async function POST(request) {
  const admin = await adminDesdeRequest(request).catch(() => null)
  if (!admin) {
    return NextResponse.json({ ok: false, error: 'Sesión no válida o vencida' }, { status: 401 })
  }

  try {
    const form = await request.formData()
    const cedula = String(form.get('cedula') || '').trim()
    const slot = String(form.get('slot') || '')
    const archivo = form.get('archivo')

    if (!cedulaValida(cedula)) return NextResponse.json({ ok: false, error: 'Cédula inválida' }, { status: 400 })
    if (slot !== '1' && slot !== '2') return NextResponse.json({ ok: false, error: 'Foto inválida' }, { status: 400 })
    if (!archivo || typeof archivo === 'string') return NextResponse.json({ ok: false, error: 'No se recibió la imagen' }, { status: 400 })
    const ext = EXTENSIONES[archivo.type]
    if (!ext) return NextResponse.json({ ok: false, error: 'Solo se permiten imágenes (JPG, PNG, WEBP, HEIC)' }, { status: 400 })
    if (archivo.size > MAX_BYTES) return NextResponse.json({ ok: false, error: 'La imagen no puede superar 5MB' }, { status: 400 })

    const ruta = `${cedula}/foto${slot}_${Date.now()}.${ext}`
    const supabase = getSupabaseAdmin()
    const { error } = await supabase.storage
      .from(BUCKET_FOTOS)
      .upload(ruta, Buffer.from(await archivo.arrayBuffer()), { contentType: archivo.type, upsert: false })
    if (error) throw new Error(error.message)

    const { data } = supabase.storage.from(BUCKET_FOTOS).getPublicUrl(ruta)
    return NextResponse.json({ ok: true, data: data.publicUrl })
  } catch (e) {
    console.error('Error al subir foto:', e)
    return NextResponse.json({ ok: false, error: e.message || 'Error al subir la foto' }, { status: 500 })
  }
}
