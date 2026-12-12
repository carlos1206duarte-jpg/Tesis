import { NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin'
import { verificarPassword, hashPassword, crearToken } from '@/lib/server/auth'

const esperar = (ms) => new Promise(r => setTimeout(r, ms))

export async function POST(request) {
  try {
    const { password } = await request.json()
    if (typeof password !== 'string' || !password || password.length > 200) {
      return NextResponse.json({ valido: false, error: 'Contraseña requerida' })
    }

    const supabase = getSupabaseAdmin()
    const { data: admins, error } = await supabase.from('administradores').select('id, nombre, password_hash')
    if (error) throw new Error(error.message)

    for (const admin of admins || []) {
      const { valido, requiereActualizar } = verificarPassword(password, admin.password_hash)
      if (!valido) continue

      let hashActual = admin.password_hash
      if (requiereActualizar) {
        // Migra la contraseña del formato antiguo (sha256) al nuevo (scrypt con sal)
        const nuevo = hashPassword(password)
        const { error: errUpd } = await supabase.from('administradores').update({ password_hash: nuevo }).eq('id', admin.id)
        if (!errUpd) hashActual = nuevo
      }

      return NextResponse.json({
        valido: true,
        admin: { id: admin.id, nombre: admin.nombre, token: crearToken(admin.id, hashActual) }
      })
    }

    // Pausa ante contraseña incorrecta: hace más lentos los intentos de adivinarla
    await esperar(800)
    return NextResponse.json({ valido: false, error: 'Contraseña incorrecta' })
  } catch (e) {
    console.error('Error en login:', e)
    return NextResponse.json({ valido: false, error: 'Error al verificar credenciales' }, { status: 500 })
  }
}
