// ============================================================
// FAROS — Zona Virtual · carga del seguimiento
// Lo que necesitan el panel de alumnos del profe/admin y el resumen del
// portal: cada alumno con su seguimiento() y, para el admin, quién pagó
// el Plan Virtual y no tiene profe.
// ============================================================

import { getAccesosVirtuales, getAlumnosVirtuales, getEntrenamientosProfesor, getEntrenamientosRango } from './datos'
import { sumarDias } from './fechas'
import { VENTANA_SEGUIMIENTO, seguimiento, type Cumplimiento, type Seguimiento } from './seguimiento'
import type { AccesoVirtual, AlumnoVirtual, EntrenamientoVirtual } from './tipos'

export interface FilaSeguimiento {
  alumno: AlumnoVirtual
  s: Seguimiento
  /** Vencimiento del Plan Virtual (solo lo carga el admin). Null si ya venció. */
  hasta: number | null
}

export interface DatosSeguimiento {
  filas: FilaSeguimiento[]
  /** Admin: pagaron el Plan Virtual y no tienen profe. */
  sinProfe: AccesoVirtual[]
}

export async function cargarSeguimiento(user: { uid: string; rol: string }, hoy: string): Promise<DatosSeguimiento> {
  const desde = sumarDias(hoy, -VENTANA_SEGUIMIENTO.atras)
  const hasta = sumarDias(hoy, VENTANA_SEGUIMIENTO.adelante)

  if (user.rol !== 'admin') {
    const alumnos = await getAlumnosVirtuales(user.uid)
    // shortcut: una consulta por alumno (las reglas exigen que el profesor filtre por su uid). Si un profe llega a
    // decenas de alumnos, pasar a una sola por profesorId + rango de fecha (pide un índice compuesto nuevo).
    const listas = await Promise.all(alumnos.map((a) => getEntrenamientosProfesor(user.uid, a.uid, desde, hasta)))
    return { filas: alumnos.map((a, i) => ({ alumno: a, s: seguimiento(listas[i], hoy), hasta: null })), sinProfe: [] }
  }

  const [alumnos, todos, accesos] = await Promise.all([
    getAlumnosVirtuales(null),
    getEntrenamientosRango(desde, hasta),
    getAccesosVirtuales(),
  ])
  const porAlumno = new Map<string, EntrenamientoVirtual[]>()
  for (const e of todos) porAlumno.set(e.alumnoId, [...(porAlumno.get(e.alumnoId) ?? []), e])
  const vence = new Map(accesos.map((a) => [a.uid, a.hasta]))
  const conProfe = new Set(alumnos.map((a) => a.uid))
  return {
    filas: alumnos.map((a) => ({ alumno: a, s: seguimiento(porAlumno.get(a.uid) ?? [], hoy), hasta: vence.get(a.uid) ?? null })),
    sinProfe: accesos.filter((a) => !conProfe.has(a.uid)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  }
}

/** Cumplimiento de un grupo de alumnos sumado (días hechos / días vencidos). */
export const sumarCumplimiento = (filas: FilaSeguimiento[], que: 'semana' | 'mes'): Cumplimiento =>
  filas.reduce((t, f) => ({ hechos: t.hechos + f.s[que].hechos, planeados: t.planeados + f.s[que].planeados }), { hechos: 0, planeados: 0 })
