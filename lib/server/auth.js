import crypto from 'crypto'
import { getSupabaseAdmin } from './supabaseAdmin'

const DURACION_SESION_MS = 8 * 60 * 60 * 1000 // 8 horas

function getSecret() {
  const secret = process.env.ADMIN_SECRET
  if (!secret) throw new Error('Falta ADMIN_SECRET en las variables de entorno')
  return secret
}

// ── Contraseñas ──────────────────────────────────────────────
// Formato nuevo: "scrypt$<salt hex>$<hash hex>"
// Formato antiguo (se sigue aceptando y se actualiza al iniciar sesión): sha256(password + ADMIN_SECRET)

export function hashPassword(password) {
  const salt = crypto.randomBytes(16)
  const hash = crypto.scryptSync(password, salt, 64)
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`
}

function igualSeguro(a, b) {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb)
}

export function verificarPassword(password, almacenado) {
  if (!almacenado) return { valido: false }
  if (almacenado.startsWith('scrypt$')) {
    const [, saltHex, hashHex] = almacenado.split('$')
    const calculado = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64).toString('hex')
    return { valido: igualSeguro(calculado, hashHex), requiereActualizar: false }
  }
  const legado = crypto.createHash('sha256').update(password + getSecret()).digest('hex')
  return { valido: igualSeguro(legado, almacenado), requiereActualizar: true }
}

// ── Tokens de sesión ─────────────────────────────────────────
// token = base64url({id, exp}) + "." + HMAC(secret, payload + ":" + password_hash)
// Incluir el password_hash hace que al cambiar la contraseña se invaliden las sesiones abiertas.

function firmar(payload, passwordHash) {
  return crypto.createHmac('sha256', getSecret()).update(`${payload}:${passwordHash}`).digest('base64url')
}

export function crearToken(adminId, passwordHash) {
  const payload = Buffer.from(JSON.stringify({ id: adminId, exp: Date.now() + DURACION_SESION_MS })).toString('base64url')
  return `${payload}.${firmar(payload, passwordHash)}`
}

export async function verificarToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null
  const [payload, firma] = token.split('.')
  let datos
  try {
    datos = JSON.parse(Buffer.from(payload, 'base64url').toString())
  } catch {
    return null
  }
  if (!datos?.id || typeof datos.exp !== 'number' || datos.exp < Date.now()) return null

  const { data: admin } = await getSupabaseAdmin()
    .from('administradores')
    .select('id, nombre, password_hash')
    .eq('id', datos.id)
    .maybeSingle()
  if (!admin) return null
  if (!igualSeguro(firmar(payload, admin.password_hash), firma)) return null
  return { id: admin.id, nombre: admin.nombre }
}

export async function adminDesdeRequest(request) {
  const auth = request.headers.get('authorization') || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null
  return verificarToken(token)
}
