// Funciones que usa el panel de administración desde el navegador.
// Ninguna habla directamente con Supabase: todas pasan por las rutas /api/admin/*,
// que verifican la sesión del administrador y usan la clave de servidor.

const SESION_KEY = 'adminSession'

function tokenSesion() {
  try {
    return JSON.parse(localStorage.getItem(SESION_KEY) || 'null')?.token || null
  } catch {
    return null
  }
}

function sesionVencida() {
  localStorage.removeItem(SESION_KEY)
  window.location.href = '/admin/login'
}

async function leerRespuesta(res) {
  let cuerpo = null
  try { cuerpo = await res.json() } catch { /* respuesta sin JSON */ }
  if (res.status === 401) {
    sesionVencida()
    throw new Error('La sesión venció. Inicie sesión de nuevo')
  }
  if (!res.ok || !cuerpo?.ok) throw new Error(cuerpo?.error || `Error del servidor (${res.status})`)
  return cuerpo.data
}

async function llamar(accion, params = {}) {
  const res = await fetch('/api/admin/accion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSesion()}` },
    body: JSON.stringify({ accion, params })
  })
  return leerRespuesta(res)
}

/** Carga todos los datos iniciales necesarios para el panel de administración */
export async function getDashboardData() {
  const d = await llamar('getDashboardData')
  return {
    pacientes: d.pacientes || [],
    analisis: d.analisis || [],
    historias: d.historias || [],
    consentimientos: d.consentimientos || [],
    exploraciones: d.exploraciones || [],
    epsBD: d.epsBD || [],
    respuestas: d.respuestas || []
  }
}

/** Valida el estado del paciente por su cédula para los diferentes flujos */
export const getValidationData = (cedula) => llamar('getValidationData', { cedula: String(cedula).trim() })

/** Guarda la historia clínica (si ya existe para esa cédula, la actualiza) */
export const insertHistoriaClinica = (data) => llamar('insertHistoriaClinica', { data })

/** Guarda las respuestas DASS-21, su análisis y las banderas en la exploración */
export const insertDassData = (params) => llamar('insertDassData', params)

/** Guarda los resultados de la exploración clínica (crea la fila si no existe) */
export const updateExploracionClinica = (cedula, data) => llamar('updateExploracionClinica', { cedula, data })

export const deleteConsentimiento = (id) => llamar('deleteConsentimiento', { id })

export const deleteConsentimientosDePaciente = (cedula) => llamar('deleteConsentimientosDePaciente', { cedula })

/** Actualiza nombre, apellidos y/o cédula de un paciente en todas sus tablas */
export const updatePacienteDatos = (pacienteId, cedulaAnterior, datos) =>
  llamar('updatePacienteDatos', { pacienteId, cedulaAnterior, datos })

export const deleteHistoriaClinica = (id) => llamar('deleteHistoriaClinica', { id })

/** Elimina respuestas DASS-21 y análisis, y restablece las banderas de exploración */
export const deleteEncuestaDass21 = (analisisId, cedula) => llamar('deleteEncuestaDass21', { analisisId, cedula })

/** Restablece la exploración clínica de un paciente (lesiones y fotos) */
export const resetExploracionClinica = (id) => llamar('resetExploracionClinica', { id })

export const insertEps = (nombre) => llamar('insertEps', { nombre })
export const deleteEps = (id) => llamar('deleteEps', { id })
export const updateEps = (id, nombre) => llamar('updateEps', { id, nombre })

/** Elimina una foto del Storage a partir de su URL pública */
export async function deleteFotoFromStorage(url) {
  if (!url) return
  await llamar('deleteFotoFromStorage', { url })
}

/** Firma del acudiente de un menor (data URL) o null si no existe */
export const getFirmaAcudiente = (cedula) => llamar('firmaAcudiente', { cedula })

/** Datos de acudientes de menores: { [cedulaMenor]: { nombre, cedula, calidad, menor, fecha } } */
export const getAcudientes = () => llamar('acudientes')

/** Sube una foto de exploración y devuelve su URL pública */
export async function uploadFotoExploracion(cedula, slot, archivo) {
  const form = new FormData()
  form.append('cedula', String(cedula))
  form.append('slot', String(slot))
  form.append('archivo', archivo)
  const res = await fetch('/api/admin/foto', {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenSesion()}` },
    body: form
  })
  return leerRespuesta(res)
}
