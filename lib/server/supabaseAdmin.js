import { createClient } from '@supabase/supabase-js'

// Cliente de Supabase con la clave service_role. SOLO se usa en el servidor
// (rutas de /app/api). Nunca debe importarse desde un componente de cliente.
let cliente = null

export function getSupabaseAdmin() {
  if (cliente) return cliente
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en las variables de entorno')
  }
  cliente = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  return cliente
}

export const BUCKET_FOTOS = 'exploracion-fotos'
export const BUCKET_FIRMAS_ACUDIENTES = 'firmas-acudientes'

// Fecha local de Colombia (YYYY-MM-DD), independiente de la zona horaria del servidor
export function fechaHoyColombia() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

export function cedulaValida(cedula) {
  return typeof cedula === 'string' && /^[0-9]{5,15}$/.test(cedula)
}
