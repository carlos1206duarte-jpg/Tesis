import { getSupabaseAdmin, BUCKET_FOTOS, BUCKET_FIRMAS_ACUDIENTES } from './supabaseAdmin'

// Operaciones del panel de administración. Se ejecutan SOLO en el servidor,
// después de verificar el token del administrador (ver app/api/admin/accion/route.js).

const db = () => getSupabaseAdmin()

function revisar({ data, error }) {
  if (error) throw new Error(error.message)
  return data
}

const RESET_EXPLORACION = {
  presenta_lesiones: null,
  mordedura_labios: 'No',
  mordedura_mejillas: 'No',
  mordedura_lengua: 'No',
  ulcera_traumatica: 'No',
  queratosis_friccional: 'No',
  fibroma_traumatico: 'No',
  morsicatio_buccarum: 'No',
  morsicatio_labiarum: 'No',
  morsicatio_linguarum: 'No',
  queilitis_exfoliativa: 'No',
  descripcion_lesion: null,
  foto1_url: null,
  foto2_url: null
}

function rutaFotoDesdeUrl(url) {
  if (!url) return null
  const prefijo = `/storage/v1/object/public/${BUCKET_FOTOS}/`
  const idx = url.indexOf(prefijo)
  if (idx === -1) return null
  return decodeURIComponent(url.substring(idx + prefijo.length))
}

async function borrarFoto(url) {
  const ruta = rutaFotoDesdeUrl(url)
  if (!ruta) return
  const { error } = await db().storage.from(BUCKET_FOTOS).remove([ruta])
  if (error) throw new Error(error.message)
}

async function upsertPorCedula(tabla, cedula, datos, extraInsert = {}) {
  const existente = revisar(await db().from(tabla).select('id').eq('cedula', cedula).limit(1))
  if (existente.length > 0) {
    revisar(await db().from(tabla).update(datos).eq('id', existente[0].id))
    return
  }
  revisar(await db().from(tabla).insert({ cedula, ...extraInsert, ...datos }))
}

export const acciones = {
  async getDashboardData() {
    const consultas = await Promise.all([
      db().from('pacientes').select('*').order('id', { ascending: true }),
      db().from('analisis_dass21').select('*').order('id', { ascending: true }),
      db().from('historias_clinicas').select('*').order('id', { ascending: true }),
      db().from('consentimientos').select('*').order('id', { ascending: true }),
      db().from('exploracion_clinica').select('*').order('id', { ascending: true }),
      db().from('eps').select('*').order('nombre'),
      db().from('respuestas_dass21').select('*').order('id', { ascending: true })
    ])
    const [pacientes, analisis, historias, consentimientos, exploraciones, epsBD, respuestas] = consultas.map(revisar)
    return { pacientes, analisis, historias, consentimientos, exploraciones, epsBD, respuestas }
  },

  async getValidationData({ cedula }) {
    const [c1, c2, historia, encuesta, exploracion, paciente] = await Promise.all([
      db().from('consentimientos').select('id').eq('cedula', cedula).eq('tipo', 1),
      db().from('consentimientos').select('id').eq('cedula', cedula).eq('tipo', 2),
      db().from('historias_clinicas').select('fecha_nacimiento, ortodoncia').eq('cedula', cedula),
      db().from('respuestas_dass21').select('p1').eq('cedula', cedula),
      db().from('exploracion_clinica').select('presenta_lesiones').eq('cedula', cedula),
      db().from('pacientes').select('*').eq('cedula', cedula).maybeSingle()
    ])
    return {
      c1: revisar(c1) || [],
      c2: revisar(c2) || [],
      historia: revisar(historia) || [],
      encuesta: revisar(encuesta) || [],
      exploracion: revisar(exploracion) || [],
      paciente: revisar(paciente) || null
    }
  },

  async insertHistoriaClinica({ data }) {
    const { cedula, ...resto } = data
    await upsertPorCedula('historias_clinicas', cedula, resto)
  },

  async insertDassData({ pacienteId, cedula, respuestas, analisis, datosDass }) {
    const existente = revisar(await db().from('respuestas_dass21').select('id').eq('cedula', cedula).not('p1', 'is', null).limit(1))
    if (existente.length > 0) {
      revisar(await db().from('respuestas_dass21').update({ ...respuestas }).eq('cedula', cedula).not('p1', 'is', null))
      revisar(await db().from('analisis_dass21').update({ ...analisis }).eq('cedula', cedula))
    } else {
      revisar(await db().from('respuestas_dass21').insert({ paciente_id: pacienteId, cedula, ...respuestas }))
      revisar(await db().from('analisis_dass21').insert({ paciente_id: pacienteId, cedula, ...analisis }))
    }
    await upsertPorCedula('exploracion_clinica', cedula, datosDass, { paciente_id: pacienteId })
  },

  async updateExploracionClinica({ cedula, data }) {
    const paciente = revisar(await db().from('pacientes').select('id').eq('cedula', cedula).limit(1))
    await upsertPorCedula('exploracion_clinica', cedula, data, { paciente_id: paciente[0]?.id ?? null })
  },

  async deleteConsentimiento({ id }) {
    revisar(await db().from('consentimientos').delete().eq('id', id))
  },

  async deleteConsentimientosDePaciente({ cedula }) {
    revisar(await db().from('consentimientos').delete().eq('cedula', cedula))
  },

  async updatePacienteDatos({ pacienteId, cedulaAnterior, datos }) {
    const nombre = String(datos?.nombre || '').trim()
    const apellidos = String(datos?.apellidos || '').trim()
    const cedula = String(datos?.cedula || '').trim()
    if (!nombre || !apellidos || !/^[0-9]{5,15}$/.test(cedula)) {
      throw new Error('Datos inválidos: revise nombre, apellidos y cédula (solo números)')
    }
    if (cedula !== cedulaAnterior) {
      const duplicado = revisar(await db().from('pacientes').select('id').eq('cedula', cedula).neq('id', pacienteId))
      if (duplicado.length > 0) throw new Error('Ya existe otro paciente con esa cédula')
    }
    revisar(await db().from('pacientes').update({ nombre, apellidos, cedula }).eq('id', pacienteId))
    if (cedula !== cedulaAnterior) {
      for (const t of ['consentimientos', 'historias_clinicas', 'respuestas_dass21', 'analisis_dass21', 'exploracion_clinica']) {
        revisar(await db().from(t).update({ cedula }).eq('cedula', cedulaAnterior))
      }
    }
  },

  async deleteHistoriaClinica({ id }) {
    revisar(await db().from('historias_clinicas').delete().eq('id', id))
  },

  async deleteEncuestaDass21({ analisisId, cedula }) {
    revisar(await db().from('respuestas_dass21').delete().eq('cedula', cedula))
    revisar(await db().from('analisis_dass21').delete().eq('id', analisisId))
    revisar(await db().from('exploracion_clinica').update({ tiene_depresion: 'No', tiene_ansiedad: 'No', tiene_estres: 'No' }).eq('cedula', cedula))
  },

  async resetExploracionClinica({ id }) {
    const expl = revisar(await db().from('exploracion_clinica').select('foto1_url, foto2_url').eq('id', id).maybeSingle())
    if (expl) {
      for (const url of [expl.foto1_url, expl.foto2_url]) {
        try { await borrarFoto(url) } catch (e) { console.warn('No se pudo borrar la foto:', e.message) }
      }
    }
    revisar(await db().from('exploracion_clinica').update(RESET_EXPLORACION).eq('id', id))
  },

  async insertEps({ nombre }) {
    const limpio = String(nombre || '').trim()
    if (!limpio) throw new Error('El nombre de la EPS es obligatorio')
    revisar(await db().from('eps').insert({ nombre: limpio }))
  },

  async deleteEps({ id }) {
    revisar(await db().from('eps').delete().eq('id', id))
  },

  async updateEps({ id, nombre }) {
    const limpio = String(nombre || '').trim()
    if (!limpio) throw new Error('El nombre de la EPS es obligatorio')
    revisar(await db().from('eps').update({ nombre: limpio }).eq('id', id))
  },

  async deleteFotoFromStorage({ url }) {
    await borrarFoto(url)
  },

  // Datos de los acudientes de pacientes menores de edad (archivo JSON en bucket privado)
  async acudientes() {
    const { data, error } = await db().storage.from(BUCKET_FIRMAS_ACUDIENTES).download('acudientes.json')
    if (error || !data) return {}
    try { return JSON.parse(await data.text()) } catch { return {} }
  },

  // Firma del acudiente de un menor (bucket privado). Se devuelve como data URL.
  async firmaAcudiente({ cedula }) {
    if (!/^[0-9]{5,15}$/.test(String(cedula))) return null
    const { data, error } = await db().storage.from(BUCKET_FIRMAS_ACUDIENTES).download(`${cedula}.png`)
    if (error || !data) return null
    const base64 = Buffer.from(await data.arrayBuffer()).toString('base64')
    return `data:image/png;base64,${base64}`
  }
}
