// ============================================================
// FAROS — Zona Virtual · Repositorio Firestore
// Cliente web del SDK, gobernado por firestore.rules (secciones
// virtual_entrenamientos / virtual_tiempos / virtual_recursos).
// Firestore rechaza `undefined`: todo campo opcional viaja como null.
//
// Las consultas incluyen los mismos filtros que exigen las reglas
// (alumnoId, profesorId, publico): una regla no "filtra" resultados,
// niega la consulta entera si no puede garantizar que todos pasan.
// ============================================================

import { getFirebase } from '@/lib/firebase'
import { getRutinaAlumno, getRutinasProfesor, getTodasRutinasVirtuales } from '@/lib/firestore'
import { entrenamientoId, type RepoVirtual } from './repo'
import type { AlumnoVirtual, EntrenamientoVirtual, RecursoVirtual, TiempoVirtual } from './tipos'

const C_ENTRENAMIENTOS = 'virtual_entrenamientos'
const C_TIEMPOS = 'virtual_tiempos'
const C_RECURSOS = 'virtual_recursos'

async function fs() {
  const [{ db }, f] = await Promise.all([getFirebase(), import('firebase/firestore')])
  return { db, ...f }
}

// snap.id (el path real) siempre gana sobre cualquier `id` guardado dentro de los datos.
function conId<T>(snap: { id: string; data: () => unknown }): T {
  return { ...(snap.data() as object), id: snap.id } as T
}

// Los planes guardados antes de las tareas (ejercicios, avance, comentario) no traen esos campos.
function aEntrenamiento(snap: { id: string; data: () => unknown }): EntrenamientoVirtual {
  const e = conId<EntrenamientoVirtual>(snap)
  return { ...e, ejercicios: e.ejercicios ?? [], hechas: e.hechas ?? [], esfuerzo: e.esfuerzo ?? null, comentario: e.comentario ?? null }
}

// creadoEn de una marca llega como Timestamp (serverTimestamp, lo exigen las
// reglas), las marcas anteriores como número, y null si aún no confirma el servidor.
function aTiempo(snap: { id: string; data: () => unknown }): TiempoVirtual {
  const t = conId<Omit<TiempoVirtual, 'creadoEn'> & { creadoEn: unknown }>(snap)
  const creadoEn = typeof t.creadoEn === 'number'
    ? t.creadoEn
    : (t.creadoEn as { toMillis?: () => number } | null)?.toMillis?.() ?? Date.now()
  return { ...t, creadoEn }
}

export const repoFirestore: RepoVirtual = {
  // ── Entrenamientos ──────────────────────────────────────────

  async getEntrenamientosAlumno(alumnoId, desde, hasta) {
    const { db, collection, query, where, orderBy, getDocs } = await fs()
    const snap = await getDocs(query(
      collection(db, C_ENTRENAMIENTOS),
      where('alumnoId', '==', alumnoId),
      where('fecha', '>=', desde),
      where('fecha', '<=', hasta),
      orderBy('fecha', 'asc'),
    ))
    return snap.docs.map(aEntrenamiento)
  },

  async getEntrenamientosProfesor(profesorId, alumnoId, desde, hasta) {
    const { db, collection, query, where, orderBy, getDocs } = await fs()
    const snap = await getDocs(query(
      collection(db, C_ENTRENAMIENTOS),
      where('profesorId', '==', profesorId),
      where('alumnoId', '==', alumnoId),
      where('fecha', '>=', desde),
      where('fecha', '<=', hasta),
      orderBy('fecha', 'asc'),
    ))
    return snap.docs.map(aEntrenamiento)
  },

  async getEntrenamientosRango(desde, hasta) {
    const { db, collection, query, where, getDocs } = await fs()
    const snap = await getDocs(query(collection(db, C_ENTRENAMIENTOS), where('fecha', '>=', desde), where('fecha', '<=', hasta)))
    return snap.docs.map(aEntrenamiento)
  },

  async guardarEntrenamiento(datos) {
    const { db, doc, getDoc, setDoc, updateDoc } = await fs()
    const id = entrenamientoId(datos.alumnoId, datos.fecha)
    const ref = doc(db, C_ENTRENAMIENTOS, id)
    const ahora = Date.now()
    const contenido = {
      tipo: datos.tipo,
      titulo: datos.titulo,
      descripcion: datos.descripcion,
      carga: datos.carga,
      duracionMin: datos.duracionMin,
      distanciaM: datos.distanciaM,
      lugar: datos.lugar,
      enlace: datos.enlace,
      ejercicios: datos.ejercicios,
    }

    // Si ya existe se actualiza SOLO el contenido: las reglas no dejan al
    // profesor tocar el avance del alumno.
    const existente = await getDoc(ref)
    if (existente.exists()) {
      await updateDoc(ref, { ...contenido, actualizadoEn: ahora })
      return { ...aEntrenamiento(existente), ...contenido, actualizadoEn: ahora }
    }

    const nuevo = {
      alumnoId: datos.alumnoId,
      profesorId: datos.profesorId,
      fecha: datos.fecha,
      ...contenido,
      hechas: [],
      completado: false,
      completadoEn: null,
      esfuerzo: null,
      comentario: null,
      creadoEn: ahora,
      actualizadoEn: ahora,
    }
    await setDoc(ref, nuevo)
    return { ...nuevo, id }
  },

  async eliminarEntrenamiento(alumnoId, fecha) {
    const { db, doc, deleteDoc } = await fs()
    await deleteDoc(doc(db, C_ENTRENAMIENTOS, entrenamientoId(alumnoId, fecha)))
  },

  async actualizarProgreso(alumnoId, fecha, cambios) {
    const { db, doc, updateDoc } = await fs()
    await updateDoc(doc(db, C_ENTRENAMIENTOS, entrenamientoId(alumnoId, fecha)), cambios)
  },

  // ── Tiempos ─────────────────────────────────────────────────

  async getTiemposAlumno(alumnoId) {
    const { db, collection, query, where, getDocs } = await fs()
    const snap = await getDocs(query(collection(db, C_TIEMPOS), where('alumnoId', '==', alumnoId)))
    return snap.docs
      .map(aTiempo)
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creadoEn - a.creadoEn)
  },

  async getTiemposPublicos(prueba) {
    const { db, collection, query, where, limit, getDocs } = await fs()
    const snap = await getDocs(query(
      collection(db, C_TIEMPOS),
      where('publico', '==', true),
      where('prueba', '==', prueba),
      limit(1000),
    ))
    return snap.docs.map(aTiempo)
  },

  async agregarTiempo(datos) {
    const { db, collection, addDoc, serverTimestamp } = await fs()
    const ref = await addDoc(collection(db, C_TIEMPOS), { ...datos, creadoEn: serverTimestamp() })
    return { ...datos, creadoEn: Date.now(), id: ref.id }
  },

  async actualizarTiempo(id, cambios) {
    const { db, doc, updateDoc } = await fs()
    await updateDoc(doc(db, C_TIEMPOS, id), cambios)
  },

  async eliminarTiempo(id) {
    const { db, doc, deleteDoc } = await fs()
    await deleteDoc(doc(db, C_TIEMPOS, id))
  },

  // ── Biblioteca ──────────────────────────────────────────────

  async getRecursos() {
    const { db, collection, getDocs } = await fs()
    const snap = await getDocs(collection(db, C_RECURSOS))
    return snap.docs.map((d) => conId<RecursoVirtual>(d)).sort((a, b) => b.creadoEn - a.creadoEn)
  },

  async guardarRecurso(id, datos, creadoPor) {
    const { db, collection, doc, addDoc, updateDoc } = await fs()
    const ahora = Date.now()
    const contenido = {
      titulo: datos.titulo.trim(),
      descripcion: datos.descripcion.trim(),
      categoria: datos.categoria,
      nivel: datos.nivel,
      tipo: datos.tipo,
      url: datos.tipo === 'enlace' ? datos.url : null,
      animacionId: datos.tipo === 'animacion' ? datos.animacionId : null,
    }
    if (id) {
      await updateDoc(doc(db, C_RECURSOS, id), { ...contenido, actualizadoEn: ahora })
    } else {
      await addDoc(collection(db, C_RECURSOS), { ...contenido, creadoPor, creadoEn: ahora, actualizadoEn: ahora })
    }
  },

  async eliminarRecurso(id) {
    const { db, doc, deleteDoc } = await fs()
    await deleteDoc(doc(db, C_RECURSOS, id))
  },

  // ── Profesor ↔ alumno (sale de rutinas_virtuales, ya existente) ──

  async getCoachDeAlumno(alumnoId) {
    const rutina = await getRutinaAlumno(alumnoId)
    return rutina ? { profesorId: rutina.profesorId, nombre: rutina.nombre_profesor ?? 'Tu entrenador' } : null
  },

  async getAlumnosVirtuales(profesorId) {
    const rutinas = profesorId ? await getRutinasProfesor(profesorId) : await getTodasRutinasVirtuales()
    const porAlumno = new Map<string, AlumnoVirtual>()
    for (const r of rutinas) {
      if (r.estado !== 'activa') continue
      porAlumno.set(r.alumnoId, {
        uid: r.alumnoId, nombre: r.nombre_alumno ?? 'Alumno', profesorId: r.profesorId, nombreProfesor: r.nombre_profesor ?? 'Profesor',
      })
    }
    return [...porAlumno.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  },

  async getAccesosVirtuales() {
    const { db, collection, query, where, getDocs } = await fs()
    const snap = await getDocs(query(collection(db, 'usuarios'), where('accesoVirtual.hasta', '>', Date.now())))
    return snap.docs.flatMap((d) => {
      const u = d.data() as { rol?: string; nombres?: string; apellidos?: string; accesoVirtual: { hasta: number; nombre?: string } }
      if (u.rol !== 'estudiante') return []
      const nombre = [u.nombres, u.apellidos].filter(Boolean).join(' ') || u.accesoVirtual.nombre || 'Alumno'
      return [{ uid: d.id, nombre, hasta: u.accesoVirtual.hasta }]
    })
  },
}
