'use client'

// ============================================================
// FAROS — Zona Virtual · hooks de datos
// Cada hook carga una porción del módulo y expone las acciones que la
// modifican. Los cambios del alumno son optimistas (se ven al instante
// y se revierten si Firestore los rechaza). Mientras se recarga se
// conservan los datos anteriores: la pantalla no salta ni parpadea.
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react'
import { getFirebase, MOCK_MODE } from '@/lib/firebase'
import * as datos from '@/lib/virtual/datos'
import { indexarPorFecha, type MapaEntrenamientos } from '@/lib/virtual/carga'
import { RECURSOS_INCLUIDOS } from '@/lib/virtual/recursos-incluidos'
import type {
  CoachVirtual, ProgresoEntrenamiento, RecursoEditable, RecursoVirtual, TiempoNuevo, TiempoVirtual,
} from '@/lib/virtual/tipos'

// ── Entrenamientos del alumno ───────────────────────────────

/**
 * Le avisa al profe en su campana (POST /api/virtual/reporte): las reglas no dejan
 * que el alumno escriba avisos para otro. Si falla, el profe igual lo ve en su panel.
 */
async function avisarAlProfe(fecha: string): Promise<void> {
  if (MOCK_MODE) return // en demo no hay servidor que escriba el aviso
  try {
    const { auth } = await getFirebase()
    const token = await auth.currentUser?.getIdToken()
    if (!token) return
    const res = await fetch('/api/virtual/reporte', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fecha }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
  } catch (err) {
    console.error('[useEntrenamientos] no se pudo avisar al profe', err)
  }
}

export function useEntrenamientos(alumnoId: string | undefined, desde: string, hasta: string) {
  const [mapa, setMapa] = useState<MapaEntrenamientos>(() => new Map())
  const [cargando, setCargando] = useState(true)       // solo la primera carga
  const [refrescando, setRefrescando] = useState(false) // recargas con datos ya a la vista
  const [error, setError] = useState<string | null>(null)
  const mapaRef = useRef(mapa)
  mapaRef.current = mapa

  useEffect(() => {
    if (!alumnoId) return
    let activo = true
    setRefrescando(true)
    datos.getEntrenamientosAlumno(alumnoId, desde, hasta)
      .then((lista) => { if (activo) { setMapa(indexarPorFecha(lista)); setError(null) } })
      .catch((e) => { console.error(e); if (activo) setError('No se pudo cargar tu plan de entrenamiento.') })
      .finally(() => { if (activo) { setCargando(false); setRefrescando(false) } })
    return () => { activo = false }
  }, [alumnoId, desde, hasta])

  /**
   * Guarda el avance del alumno en un día (lo marcado, terminado, esfuerzo, comentario).
   * La hora de terminado la pone esto, solo cuando cambia. Lanza si falla (ya revertido) para que la UI avise.
   */
  const actualizar = useCallback(async (fecha: string, cambios: Partial<Omit<ProgresoEntrenamiento, 'completadoEn'>>) => {
    if (!alumnoId) return
    const previo = mapaRef.current.get(fecha)
    if (!previo) return
    const aplicar = (e: typeof previo) => setMapa((m) => new Map(m).set(fecha, e))
    const final = cambios.completado !== undefined && cambios.completado !== previo.completado
      ? { ...cambios, completadoEn: cambios.completado ? Date.now() : null }
      : cambios

    aplicar({ ...previo, ...final })
    try {
      await datos.actualizarProgreso(alumnoId, fecha, final)
    } catch (e) {
      console.error(e)
      aplicar(previo)
      throw e
    }
    // Terminar el día o mandar el reporte le llega al profe; marcar una casilla suelta, no.
    if ((final.completado === true && !previo.completado) || 'esfuerzo' in final || 'comentario' in final) {
      void avisarAlProfe(fecha)
    }
  }, [alumnoId])

  return { mapa, cargando, refrescando, error, actualizar }
}

// ── Tiempos del alumno ──────────────────────────────────────

const masReciente = (a: TiempoVirtual, b: TiempoVirtual) => b.fecha.localeCompare(a.fecha) || b.creadoEn - a.creadoEn

export function useTiempos(alumnoId: string | undefined) {
  const [tiempos, setTiempos] = useState<TiempoVirtual[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!alumnoId) return
    let activo = true
    datos.getTiemposAlumno(alumnoId)
      .then((lista) => { if (activo) { setTiempos(lista); setError(null) } })
      .catch((e) => { console.error(e); if (activo) setError('No se pudieron cargar tus tiempos.') })
      .finally(() => { if (activo) setCargando(false) })
    return () => { activo = false }
  }, [alumnoId])

  /** Lanza si falla: el formulario muestra el error y conserva lo escrito. */
  const agregar = useCallback(async (nuevo: TiempoNuevo) => {
    const creado = await datos.agregarTiempo(nuevo)
    setTiempos((prev) => [creado, ...prev].sort(masReciente))
    return creado
  }, [])

  const cambiarPublico = useCallback(async (id: string, publico: boolean) => {
    const poner = (valor: boolean) => setTiempos((prev) => prev.map((t) => (t.id === id ? { ...t, publico: valor } : t)))
    poner(publico)
    try {
      await datos.actualizarTiempo(id, { publico })
    } catch (e) {
      console.error(e)
      poner(!publico)
      throw e
    }
  }, [])

  const eliminar = useCallback(async (id: string) => {
    await datos.eliminarTiempo(id)
    setTiempos((prev) => prev.filter((t) => t.id !== id))
  }, [])

  return { tiempos, cargando, error, agregar, cambiarPublico, eliminar }
}

// ── Marcas públicas de una prueba (ranking) ─────────────────

export function useTiemposPublicos(prueba: string) {
  // Los datos llevan la prueba a la que pertenecen: mientras llega la siguiente
  // se sigue mostrando la anterior (atenuada) en vez de parpadear a "vacío".
  const [datosCargados, setDatosCargados] = useState<{ prueba: string; tiempos: TiempoVirtual[] } | null>(null)
  const [cargando, setCargando] = useState(true)
  const [refrescando, setRefrescando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let activo = true
    setRefrescando(true)
    datos.getTiemposPublicos(prueba)
      .then((lista) => { if (activo) { setDatosCargados({ prueba, tiempos: lista }); setError(null) } })
      .catch((e) => { console.error(e); if (activo) setError('No se pudo cargar el ranking.') })
      .finally(() => { if (activo) { setCargando(false); setRefrescando(false) } })
    return () => { activo = false }
  }, [prueba])

  return {
    tiempos: datosCargados?.tiempos ?? [],
    /** Prueba a la que corresponden `tiempos` (puede ir un paso atrás de la elegida mientras recarga). */
    pruebaCargada: datosCargados?.prueba ?? null,
    cargando,
    refrescando,
    error,
  }
}

// ── Biblioteca ──────────────────────────────────────────────

export function useRecursos() {
  const [remotos, setRemotos] = useState<RecursoVirtual[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const recargar = useCallback(async () => {
    try {
      setRemotos(await datos.getRecursos())
      setError(null)
    } catch (e) {
      // Las animaciones incluidas siguen disponibles aunque falle la lectura.
      console.error(e)
      setError('No se pudieron cargar los recursos del equipo; ves solo los incluidos.')
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => { recargar() }, [recargar])

  const guardar = useCallback(async (id: string | null, datosRecurso: RecursoEditable, creadoPor: string) => {
    await datos.guardarRecurso(id, datosRecurso, creadoPor)
    await recargar()
  }, [recargar])

  const eliminar = useCallback(async (id: string) => {
    await datos.eliminarRecurso(id)
    setRemotos((prev) => prev.filter((r) => r.id !== id))
  }, [])

  return { recursos: [...RECURSOS_INCLUIDOS, ...remotos], cargando, error, guardar, eliminar }
}

// ── Entrenador asignado ─────────────────────────────────────

export function useCoach(alumnoId: string | undefined) {
  const [coach, setCoach] = useState<CoachVirtual | null>(null)
  const [cargando, setCargando] = useState(true)
  // Que falle la consulta no es lo mismo que no tener entrenador: la pantalla lo dice distinto.
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!alumnoId) return
    let activo = true
    datos.getCoachDeAlumno(alumnoId)
      .then((c) => { if (activo) { setCoach(c); setError(false) } })
      .catch((e) => { console.error(e); if (activo) setError(true) })
      .finally(() => { if (activo) setCargando(false) })
    return () => { activo = false }
  }, [alumnoId])

  return { coach, cargando, error }
}
