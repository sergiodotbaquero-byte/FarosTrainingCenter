// ============================================================
// FAROS — Zona Virtual · Nivel de carga y progreso
// Qué tan exigente es cada día de entrenamiento, el color que lo
// representa en el mapa de calor, y las cuentas del dashboard
// (progreso del ciclo, serie diaria del mes). Lógica pura.
//
// Rampa de color: un solo tono (el amarillo de marca), de oscuro a
// brillante sobre la superficie oscura de las cards (#141414). Validada
// con el validador de la skill dataviz (modo ordinal, dark): luminosidad
// monótona, saltos ≥ 0.06, el paso más oscuro a 3.16:1 de la superficie
// y texto con ≥ 5.8:1 sobre cada paso. El color nunca va solo: cada celda
// lleva además número de día, tooltip con el nombre del nivel y leyenda.
// ============================================================

import { fechaIsoColombia } from '@/lib/recurrencia'
import { aIso, diasEnMes, sumarDias, type MesRef } from './fechas'
import type { EntrenamientoVirtual, NivelCarga } from './tipos'

export interface InfoCarga {
  nivel: NivelCarga
  nombre: string
  descripcion: string
  fondo: string   // color de la celda en el mapa de calor
  texto: string   // color del número de día sobre ese fondo
}

export const NIVELES_CARGA: InfoCarga[] = [
  { nivel: 0, nombre: 'Descanso',     descripcion: 'Recuperación total',           fondo: 'rgba(255,255,255,0.07)', texto: '#a1a1a1' },
  { nivel: 1, nombre: 'Recuperación', descripcion: 'Movilidad y técnica muy suave', fondo: '#5c6c00', texto: '#ffffff' },
  { nivel: 2, nombre: 'Suave',        descripcion: 'Volumen bajo, ritmo cómodo',    fondo: '#7d9100', texto: '#000000' },
  { nivel: 3, nombre: 'Moderada',     descripcion: 'Sesión de trabajo estándar',    fondo: '#a0b913', texto: '#000000' },
  { nivel: 4, nombre: 'Alta',         descripcion: 'Series exigentes',              fondo: '#c2dd4b', texto: '#000000' },
  { nivel: 5, nombre: 'Máxima',       descripcion: 'El día más duro del bloque',    fondo: '#e6ff00', texto: '#000000' },
]

export const infoCarga = (nivel: number): InfoCarga =>
  NIVELES_CARGA[Math.max(0, Math.min(5, Math.round(nivel)))]

export const TIPOS_DIA = {
  entrenamiento: { label: 'Entrenamiento', icon: 'pool' },
  clase_en_vivo: { label: 'Clase en vivo', icon: 'videocam' },
  descanso:      { label: 'Descanso',      icon: 'bedtime' },
} as const

// ── Índice por fecha ────────────────────────────────────────

export type MapaEntrenamientos = Map<string, EntrenamientoVirtual>

export const indexarPorFecha = (lista: EntrenamientoVirtual[]): MapaEntrenamientos =>
  new Map(lista.map((e) => [e.fecha, e]))

/** Cada línea de la descripción es una serie; "Calentamiento: 400 m" → { titulo, detalle }. */
/** Esfuerzo que reporta el alumno (1–10, escala de esfuerzo percibido) en palabras. */
export const etiquetaEsfuerzo = (n: number) =>
  ['Muy fácil', 'Muy fácil', 'Fácil', 'Fácil', 'Moderado', 'Moderado', 'Duro', 'Duro', 'Muy duro', 'Máximo'][Math.max(1, Math.min(10, n)) - 1]

/** Lo que el alumno marca en un día: cada línea de las series (`s<n>`) y cada ejercicio asignado (`e:<id>`). */
export function tareasDelDia(e: { descripcion: string; ejercicios: string[] }): string[] {
  return [...lineasDeDescripcion(e.descripcion).map((_, i) => `s${i}`), ...e.ejercicios.map((id) => `e:${id}`)]
}

export function lineasDeDescripcion(descripcion: string): { titulo: string | null; detalle: string }[] {
  return descripcion
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((linea) => {
      const i = linea.indexOf(':')
      // Solo es un título si está al inicio y es corto ("Pull: 4x100"); una hora como "6:30" no lo es.
      if (i > 0 && i <= 28 && !/^\d/.test(linea)) {
        return { titulo: linea.slice(0, i).trim(), detalle: linea.slice(i + 1).trim() }
      }
      return { titulo: null, detalle: linea }
    })
}

// ── Progreso del ciclo ──────────────────────────────────────

/** Duración de un ciclo del Plan Virtual: el plan se vende por mes. */
export const DIAS_CICLO = 30

export interface Ciclo { desde: string; hasta: string }

/** Los 30 días que terminan el día del vencimiento (inclusive). */
export function cicloDeSuscripcion(vencimientoMs: number): Ciclo {
  const hasta = fechaIsoColombia(vencimientoMs)
  return { desde: sumarDias(hasta, -(DIAS_CICLO - 1)), hasta }
}

export interface Progreso {
  realizados: number
  planificados: number
  porcentaje: number   // 0-100, entero
}

/** Entrenamientos completados / asignados dentro de [desde, hasta]. Los días de descanso no cuentan. */
export function progresoEnRango(lista: EntrenamientoVirtual[], { desde, hasta }: Ciclo): Progreso {
  const enRango = lista.filter((e) => e.tipo !== 'descanso' && e.fecha >= desde && e.fecha <= hasta)
  const realizados = enRango.filter((e) => e.completado).length
  const planificados = enRango.length
  return {
    realizados,
    planificados,
    porcentaje: planificados > 0 ? Math.round((realizados / planificados) * 100) : 0,
  }
}

// ── Serie diaria del mes ────────────────────────────────────

export interface PuntoCarga {
  iso: string
  dia: number
  entrenamiento: EntrenamientoVirtual | null
  /** null = sin nada asignado ese día (el gráfico no lo dibuja como 0 para no mentir). */
  carga: NivelCarga | null
}

export function cargaDiariaDelMes(mes: MesRef, mapa: MapaEntrenamientos): PuntoCarga[] {
  return Array.from({ length: diasEnMes(mes) }, (_, i) => {
    const iso = aIso(mes.anio, mes.mes, i + 1)
    const entrenamiento = mapa.get(iso) ?? null
    return { iso, dia: i + 1, entrenamiento, carga: entrenamiento ? entrenamiento.carga : null }
  })
}

/** Carga media de los días con entrenamiento asignado (excluye descansos y días vacíos). */
export function cargaMedia(puntos: PuntoCarga[]): number | null {
  const activos = puntos.filter((p) => p.entrenamiento && p.entrenamiento.tipo !== 'descanso')
  if (activos.length === 0) return null
  return Math.round((activos.reduce((a, p) => a + (p.carga ?? 0), 0) / activos.length) * 10) / 10
}
