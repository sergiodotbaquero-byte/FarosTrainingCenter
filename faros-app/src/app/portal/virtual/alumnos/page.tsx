'use client'

// ============================================================
// FAROS — Zona Virtual · Alumnos (seguimiento del profesor / admin)
// Cada alumno con Plan Virtual: cuánto cumple lo planificado, si ya
// tiene la semana que viene, qué tan duro le está pareciendo y lo
// último que le contó al profe. Desde aquí se planifica o se le escribe.
// El profesor ve a los suyos; el admin a todos, además el resumen por
// profe y quién pagó el plan pero todavía no tiene profe.
// ============================================================

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { Card } from '@/components/ui'
import { useRoleGuard } from '@/hooks/useRoleGuard'
import { GuardedShell } from '@/components/layout/AppShell'
import { BarraStaff } from '@/components/virtual/staff/BarraStaff'
import { BotonLink, EncabezadoPagina, EstadoVacio, Icono, Reveal, RELLENO } from '@/components/virtual/ui'
import { etiquetaEsfuerzo } from '@/lib/virtual/carga'
import { etiquetaDia, hoyIso, sumarDias } from '@/lib/virtual/fechas'
import { cargarSeguimiento, sumarCumplimiento as sumar, type DatosSeguimiento, type FilaSeguimiento as Fila } from '@/lib/virtual/seguimiento-carga'
import { fechaIsoColombia } from '@/lib/recurrencia'
import { porcentaje, type Cumplimiento } from '@/lib/virtual/seguimiento'
import type { Usuario } from '@/lib/types'

export default function AlumnosVirtualesPage() {
  const { authorized, loading, user } = useRoleGuard(['profesor', 'admin'])
  return (
    <GuardedShell authorized={authorized} loading={loading} title="Zona Virtual">
      {user && <AlumnosVirtuales user={user} />}
    </GuardedShell>
  )
}

const texto = (c: Cumplimiento) => {
  const p = porcentaje(c)
  return p == null ? 'Sin días vencidos' : `${c.hechos} de ${c.planeados} · ${p}%`
}

/** Primero quien necesita algo: sin plan para la semana, luego quien menos cumple. */
const prioridad = (f: Fila) => (f.s.proximos === 0 ? 0 : 1) * 1000 + (porcentaje(f.s.semana) ?? 100)

function AlumnosVirtuales({ user }: { user: Usuario }) {
  const esAdmin = user.rol === 'admin'
  const hoy = hoyIso()
  const [datos, setDatos] = useState<DatosSeguimiento | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let activo = true
    cargarSeguimiento(user, hoy)
      .then((d) => { if (activo) setDatos(d) })
      .catch((e) => { console.error(e); if (activo) setError('No se pudo cargar el seguimiento. Revisa tu conexión y recarga la página.') })
    return () => { activo = false }
  }, [user, hoy])

  const filas = useMemo(() => [...(datos?.filas ?? [])].sort((a, b) => prioridad(a) - prioridad(b)), [datos])
  const porProfe = useMemo(() => {
    const m = new Map<string, { nombre: string; filas: Fila[] }>()
    for (const f of filas) {
      const g = m.get(f.alumno.profesorId) ?? { nombre: f.alumno.nombreProfesor, filas: [] }
      g.filas.push(f)
      m.set(f.alumno.profesorId, g)
    }
    return [...m.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  }, [filas])

  const semana = sumar(filas, 'semana')
  const sinPlan = filas.filter((f) => f.s.proximos === 0).length
  const esfuerzos = filas.flatMap((f) => (f.s.esfuerzoMedio == null ? [] : [f.s.esfuerzoMedio]))
  const esfuerzo = esfuerzos.length ? Math.round((esfuerzos.reduce((a, b) => a + b, 0) / esfuerzos.length) * 10) / 10 : null

  return (
    <div className="space-y-8">
      <Reveal><EncabezadoPagina eyebrow="Zona Virtual" titulo={esAdmin ? 'Seguimiento' : 'Mis alumnos'} /></Reveal>
      <Reveal delay={0.05}><BarraStaff /></Reveal>

      {error ? (
        <Card><EstadoVacio icono="cloud_off" titulo="No pudimos cargar el seguimiento" texto={error} /></Card>
      ) : !datos ? (
        <div className="flex justify-center py-16" role="status" aria-label="Cargando alumnos">
          <span className="inline-block w-8 h-8 rounded-full border-[3px] border-white/15 border-t-[var(--color-primary-fixed)] animate-spin" />
        </div>
      ) : filas.length === 0 && datos.sinProfe.length === 0 ? (
        <Card>
          <EstadoVacio
            icono="groups"
            titulo={esAdmin ? 'Todavía no hay alumnos con Plan Virtual' : 'Aún no tienes alumnos con Plan Virtual'}
            texto="Cuando se apruebe el pago de un Plan Virtual y el alumno elija entrenador, aparecerá aquí con su avance."
          />
        </Card>
      ) : (
        <>
          <Reveal delay={0.1}>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Kpi etiqueta="Alumnos virtuales" valor={String(filas.length)} nota={esAdmin && datos.sinProfe.length > 0 ? `+${datos.sinProfe.length} sin profe` : undefined} />
              <Kpi etiqueta="Cumplimiento 7 días" valor={porcentaje(semana) == null ? '—' : `${porcentaje(semana)}%`} nota={`${semana.hechos} de ${semana.planeados} días`} />
              <Kpi etiqueta="Sin plan próxima semana" valor={String(sinPlan)} nota={sinPlan ? 'Hay que planificarles' : 'Todos tienen plan'} alerta={sinPlan > 0} />
              <Kpi etiqueta="Esfuerzo que reportan" valor={esfuerzo == null ? '—' : `${esfuerzo}/10`} nota={esfuerzo == null ? 'Aún no reportan' : etiquetaEsfuerzo(Math.round(esfuerzo))} />
            </div>
          </Reveal>

          {esAdmin && datos.sinProfe.length > 0 && (
            <Reveal delay={0.12}>
              <Card padding="lg" className={`${RELLENO} border-[var(--color-danger-crimson)]/40`}>
                <p className="label-caps text-[10px] text-[var(--color-danger-crimson)] mb-2 flex items-center gap-1.5">
                  <Icono nombre="warning" className="text-[16px]" />Con Plan Virtual pero sin profe
                </p>
                <p className="text-[13px] text-[var(--color-on-surface-variant)] mb-4">
                  Pagaron y nadie les planifica: no verán entrenamientos hasta que tengan una rutina virtual activa con un profe.
                </p>
                <ul className="flex flex-wrap gap-2">
                  {datos.sinProfe.map((a) => (
                    <li key={a.uid} className="rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-2 text-[12px] text-white">
                      {a.nombre} <span className="text-[var(--color-on-surface-variant)]">· vence {etiquetaDia(fechaIsoColombia(a.hasta))}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4"><BotonLink href="/admin/usuarios" variante="ghost"><Icono nombre="manage_accounts" className="text-[18px]" />Ir a usuarios</BotonLink></div>
              </Card>
            </Reveal>
          )}

          {esAdmin && porProfe.length > 0 && (
            <Reveal delay={0.14}>
              <Card padding="lg" className={RELLENO}>
                <p className="label-caps text-[10px] text-[var(--color-on-surface-variant)] mb-4">Por profe</p>
                <div className="overflow-x-auto -mx-2">
                  <table className="w-full text-left text-[13px] min-w-[520px]">
                    <thead>
                      <tr className="label-caps text-[10px] text-[var(--color-on-surface-variant)]/70">
                        <th className="px-2 py-2 font-normal">Profe</th>
                        <th className="px-2 py-2 font-normal">Alumnos</th>
                        <th className="px-2 py-2 font-normal">Cumplimiento 7 días</th>
                        <th className="px-2 py-2 font-normal">Cumplimiento 28 días</th>
                        <th className="px-2 py-2 font-normal">Sin plan próxima semana</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {porProfe.map((g) => {
                        const faltan = g.filas.filter((f) => f.s.proximos === 0).length
                        return (
                          <tr key={g.nombre + g.filas[0].alumno.profesorId}>
                            <td className="px-2 py-3 text-white font-bold">{g.nombre}</td>
                            <td className="px-2 py-3">{g.filas.length}</td>
                            <td className="px-2 py-3">{texto(sumar(g.filas, 'semana'))}</td>
                            <td className="px-2 py-3">{texto(sumar(g.filas, 'mes'))}</td>
                            <td className={`px-2 py-3 ${faltan ? 'text-[var(--color-danger-crimson)] font-bold' : ''}`}>{faltan}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            </Reveal>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {filas.map((f, i) => (
              <Reveal key={f.alumno.uid} delay={0.16 + Math.min(i, 8) * 0.03}>
                <TarjetaAlumno fila={f} esAdmin={esAdmin} hoy={hoy} />
              </Reveal>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function Kpi({ etiqueta, valor, nota, alerta = false }: { etiqueta: string; valor: string; nota?: string; alerta?: boolean }) {
  return (
    <Card className="h-full">
      <p className="label-caps text-[10px] text-[var(--color-on-surface-variant)]/70">{etiqueta}</p>
      <p className={`font-display text-4xl font-black tracking-tight mt-2 ${alerta ? 'text-[var(--color-danger-crimson)]' : 'text-white'}`}>{valor}</p>
      {nota && <p className="text-[12px] text-[var(--color-on-surface-variant)] mt-1">{nota}</p>}
    </Card>
  )
}

function Barra({ etiqueta, c }: { etiqueta: string; c: Cumplimiento }) {
  const p = porcentaje(c)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="label-caps text-[10px] text-[var(--color-on-surface-variant)]">{etiqueta}</span>
        <span className="text-[12px] text-white">{texto(c)}</span>
      </div>
      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mt-1.5" aria-hidden="true">
        <div className="h-full rounded-full bg-[var(--color-primary-fixed)]" style={{ width: `${p ?? 0}%` }} />
      </div>
    </div>
  )
}

function TarjetaAlumno({ fila: { alumno, s, hasta }, esAdmin, hoy }: { fila: Fila; esAdmin: boolean; hoy: string }) {
  const r = s.ultimoReporte
  // Sin plan para la semana: abre mañana para planificar. Si no, el último día que reportó (se ve su reporte).
  const dia = s.proximos === 0 ? sumarDias(hoy, 1) : r?.fecha
  return (
    <div className="h-full">
      <Card padding="lg" className={`${RELLENO} h-full`}>
        <div className="h-full flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-xl font-black text-white uppercase tracking-tight break-words">{alumno.nombre}</h3>
              <p className="text-[12px] text-[var(--color-on-surface-variant)] mt-1">
                {esAdmin && <>Profe: {alumno.nombreProfesor} · </>}
                {esAdmin && (hasta ? <>Plan hasta el {etiquetaDia(fechaIsoColombia(hasta))} · </> : <span className="text-[var(--color-danger-crimson)]">Plan vencido · </span>)}
                {s.ultimaVez ? <>Último día hecho: {etiquetaDia(fechaIsoColombia(s.ultimaVez))}</> : 'Aún no marca días hechos'}
              </p>
            </div>
            {s.proximos === 0 ? (
              <span className="label-caps text-[10px] rounded-full px-3 py-1.5 bg-[var(--color-danger-crimson)]/15 text-[var(--color-danger-crimson)] flex items-center gap-1">
                <Icono nombre="event_busy" className="text-[14px]" />Sin plan próxima semana
              </span>
            ) : (
              <span className="label-caps text-[10px] rounded-full px-3 py-1.5 bg-white/[0.06] text-[var(--color-on-surface-variant)]">
                {s.proximos} {s.proximos === 1 ? 'día planificado' : 'días planificados'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Barra etiqueta="Últimos 7 días" c={s.semana} />
            <Barra etiqueta="Últimos 28 días" c={s.mes} />
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 flex-1">
            <p className="label-caps text-[10px] text-[var(--color-on-surface-variant)] mb-2">
              Lo que reporta{s.esfuerzoMedio != null && <> · esfuerzo medio {s.esfuerzoMedio}/10</>}
            </p>
            {r ? (
              <>
                <p className="text-[12px] text-[var(--color-on-surface-variant)]">
                  {etiquetaDia(r.fecha)} · {r.titulo}
                  {r.esfuerzo != null && <> · {r.esfuerzo}/10 ({etiquetaEsfuerzo(r.esfuerzo).toLowerCase()})</>}
                </p>
                {r.comentario && (
                  <blockquote className="text-[13px] text-[var(--color-on-surface)] border-l-2 border-[var(--color-primary-fixed)] pl-3 mt-2 italic break-words">
                    {r.comentario}
                  </blockquote>
                )}
              </>
            ) : (
              <p className="text-[13px] text-[var(--color-on-surface-variant)]/70">Todavía no ha contado cómo le va.</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <BotonLink href={`/portal/virtual/planificador?alumno=${encodeURIComponent(alumno.uid)}${dia ? `&fecha=${dia}` : ''}`}>
              <Icono nombre="calendar_month" className="text-[18px]" />Planificar
            </BotonLink>
            {!esAdmin && (
              <Link
                href={`/portal/virtual/mensajes?alumno=${encodeURIComponent(alumno.uid)}`}
                className="inline-flex items-center gap-2 label-caps text-[11px] text-[var(--color-primary-fixed)] hover:underline px-3 py-3 [@media(pointer:coarse)]:min-h-[44px]"
              >
                <Icono nombre="chat" className="text-[16px]" />Escribirle
              </Link>
            )}
          </div>
        </div>
      </Card>
    </div>
  )
}
