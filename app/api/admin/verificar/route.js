import { NextResponse } from 'next/server'
import { verificarToken } from '@/lib/server/auth'

export async function POST(request) {
  try {
    const { token } = await request.json()
    const admin = await verificarToken(token)
    return NextResponse.json(admin ? { valido: true, admin } : { valido: false })
  } catch {
    return NextResponse.json({ valido: false })
  }
}
