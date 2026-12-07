// ============================================================
// FAROS — Zona Virtual · seguimiento de un alumno
// Cuánto cumple lo que le planifica su profe, qué tan duro le está
// pareciendo y qué contó por última vez. Lo usan el panel del profe
// (/portal/virtual/alumnos) y el del admin (/admin/virtual).
// Solo importa tipos: se puede probar con node (tests/seguimiento.test.mjs).
// ============================================================

import type { EntrenamientoVirtual } from './tipos'

/** Días a revisar hacia atrás (hoy incluido) y hacia adelante: lo que hay que cargar para `seguimiento()`. */
export const VENTANA_SEGUIMIENTO = { atras: 27, adelante: 7 }

export interface Cumplimiento {
  hechos: number
  /** Días de entrenamiento o clase ya vencidos (o hechos antes de tiempo). Los descansos no cuentan. */
  planeados: number
}

export interface Seguimiento {
  semana: Cumplimiento      // últimos 7 días
  mes: Cumplimiento         // últimos 28 días
  /** Días con plan de mañana a 7 días: 0 = el profe todavía no le planificó la semana. */
  proximos: number
  /** Promedio del esfuerzo que reportó en los últimos 28 días (1–10). */
  esfuerzoMedio: number | null
  /** El día más reciente en que contó algo (esfuerzo o comentario). */
  ultimoReporte: Pick<EntrenamientoVirtual, 'fecha' | 'titulo' | 'esfuerzo' | 'comentario'> | null
  /** Última vez que terminó un día (ms). */
  ultimaVez: number | null
}

const masDias = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** `lista`: lo de UN alumno, al menos de hoy − 27 a hoy + 7 días. */
export function seguimiento(lista: EntrenamientoVirtual[], hoy: string): Seguimiento {
  const hace7 = masDias(hoy, -6)
  const hace28 = masDias(hoy, -VENTANA_SEGUIMIENTO.atras)
  const en7 = masDias(hoy, VENTANA_SEGUIMIENTO.adelante)
  const s: Seguimiento = {
    semana: { hechos: 0, planeados: 0 },
    mes: { hechos: 0, planeados: 0 },
    proximos: 0,
    esfuerzoMedio: null,
    ultimoReporte: null,
    ultimaVez: null,
  }
  let suma = 0
  let reportes = 0

  for (const e of lista) {
    if (e.fecha > hoy) {
      if (e.fecha <= en7) s.proximos++
      if (!e.completado) continue
    }
    if (e.fecha < hace28) continue
    // Lo de hoy sin hacer todavía no cuenta en contra: el día no ha terminado.
    if (e.tipo !== 'descanso' && (e.fecha < hoy || e.completado)) {
      s.mes.planeados++
      if (e.completado) s.mes.hechos++
      if (e.fecha >= hace7) {
        s.semana.planeados++
        if (e.completado) s.semana.hechos++
      }
    }
    if (e.esfuerzo != null) { suma += e.esfuerzo; reportes++ }
    if ((e.esfuerzo != null || e.comentario) && (!s.ultimoReporte || e.fecha > s.ultimoReporte.fecha)) {
      s.ultimoReporte = { fecha: e.fecha, titulo: e.titulo, esfuerzo: e.esfuerzo, comentario: e.comentario }
    }
    if (e.completadoEn != null && (s.ultimaVez == null || e.completadoEn > s.ultimaVez)) s.ultimaVez = e.completadoEn
  }

  s.esfuerzoMedio = reportes ? Math.round((suma / reportes) * 10) / 10 : null
  return s
}

/** 0–100, o null si no había nada que cumplir. */
export const porcentaje = (c: Cumplimiento) => (c.planeados ? Math.round((c.hechos / c.planeados) * 100) : null)

/**
 * Aviso al profe cuando su alumno termina el día o le cuenta cómo le fue
 * (POST /api/virtual/reporte). null = todavía no hay nada que contar.
 * `dia` llega ya escrito ("lunes 7 de diciembre"): este archivo no importa fechas.ts.
 */
export function avisoReporte(
  e: Pick<EntrenamientoVirtual, 'titulo' | 'completado' | 'esfuerzo' | 'comentario'>,
  alumno: string,
  dia: string,
): { titulo: string; mensaje: string } | null {
  if (!e.completado && e.esfuerzo == null && !e.comentario) return null
  // El comentario entero (hasta 500) está en el panel: la campana no lo recorta.
  const comentario = e.comentario && e.comentario.length > 140 ? `${e.comentario.slice(0, 139)}…` : e.comentario
  return {
    titulo: e.completado ? `${alumno} terminó su entrenamiento` : `${alumno} te contó cómo le fue`,
    mensaje: [
      `${e.titulo} · ${dia}`,
      e.esfuerzo != null ? `Esfuerzo ${e.esfuerzo}/10` : null,
      comentario ? `“${comentario}”` : null,
    ].filter(Boolean).join('\n'),
  }
}
