import { NextResponse } from 'next/server'
import { adminDesdeRequest } from '@/lib/server/auth'
import { acciones } from '@/lib/server/acciones'

export async function POST(request) {
  const admin = await adminDesdeRequest(request).catch(() => null)
  if (!admin) {
    return NextResponse.json({ ok: false, error: 'Sesión no válida o vencida' }, { status: 401 })
  }

  let cuerpo
  try {
    cuerpo = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: 'Solicitud inválida' }, { status: 400 })
  }

  const { accion, params } = cuerpo || {}
  if (typeof accion !== 'string' || !Object.hasOwn(acciones, accion)) {
    return NextResponse.json({ ok: false, error: 'Acción no permitida' }, { status: 400 })
  }

  try {
    const data = await acciones[accion](params || {})
    return NextResponse.json({ ok: true, data: data ?? null })
  } catch (e) {
    console.error(`Error en la acción ${accion}:`, e)
    return NextResponse.json({ ok: false, error: e.message || 'Error en el servidor' }, { status: 500 })
  }
}
