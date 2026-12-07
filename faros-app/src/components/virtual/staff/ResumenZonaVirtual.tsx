'use client'

// ============================================================
// FAROS — Zona Virtual · resumen en el portal del profe
// Entrada a la Zona Virtual desde el portal: cuántos alumnos virtuales
// tiene, a quién le falta plan para la semana y lo último que le
// contaron. Sin alumnos virtuales no se muestra.
// ============================================================

import { useEffect, useState } from 'react'
import { Card } from '@/components/ui'
import { BotonLink, Icono, RELLENO } from '../ui'
import { etiquetaDia, hoyIso } from '@/lib/virtual/fechas'
import { porcentaje } from '@/lib/virtual/seguimiento'
import { cargarSeguimiento, sumarCumplimiento, type DatosSeguimiento } from '@/lib/virtual/seguimiento-carga'

export function ResumenZonaVirtual({ uid, rol }: { uid: string; rol: string }) {
  const [datos, setDatos] = useState<DatosSeguimiento | null>(null)

  useEffect(() => {
    let activo = true
    cargarSeguimiento({ uid, rol }, hoyIso())
      .then((d) => { if (activo) setDatos(d) })
      .catch(console.error) // es un resumen: si falla, la tarjeta simplemente no aparece
    return () => { activo = false }
  }, [uid, rol])

  if (!datos || datos.filas.length === 0) return null

  const sinPlan = datos.filas.filter((f) => f.s.proximos === 0).map((f) => f.alumno.nombre.split(' ')[0])
  const semana = porcentaje(sumarCumplimiento(datos.filas, 'semana'))
  const ultimo = datos.filas
    .flatMap((f) => (f.s.ultimoReporte?.comentario ? [{ nombre: f.alumno.nombre, r: f.s.ultimoReporte }] : []))
    .sort((a, b) => b.r.fecha.localeCompare(a.r.fecha))[0]

  return (
    <Card padding="lg" className={RELLENO}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="label-caps text-[10px] text-[var(--color-primary-fixed)] tracking-[0.25em] flex items-center gap-1.5">
            <Icono nombre="view_in_ar" className="text-[16px]" />Zona Virtual
          </p>
          <h3 className="font-display text-2xl font-black text-white uppercase tracking-tight mt-2">
            {datos.filas.length} {datos.filas.length === 1 ? 'alumno virtual' : 'alumnos virtuales'}
          </h3>
          <p className="text-[13px] text-[var(--color-on-surface-variant)] mt-1">
            {semana != null && <>Cumplieron el {semana}% de la última semana · </>}
            {sinPlan.length
              ? <span className="text-[var(--color-danger-crimson)]">Sin plan para la próxima semana: {sinPlan.join(', ')}</span>
              : 'Todos tienen plan para la próxima semana'}
          </p>
        </div>
        <BotonLink href="/portal/virtual/alumnos"><Icono nombre="groups" className="text-[18px]" />Ver alumnos</BotonLink>
      </div>
      {ultimo && (
        <blockquote className="mt-5 text-[13px] text-[var(--color-on-surface)] border-l-2 border-[var(--color-primary-fixed)] pl-3 break-words">
          <span className="italic">{ultimo.r.comentario}</span>
          <span className="block text-[11px] text-[var(--color-on-surface-variant)] mt-1 not-italic">{ultimo.nombre} · {etiquetaDia(ultimo.r.fecha)}</span>
        </blockquote>
      )}
    </Card>
  )
}
