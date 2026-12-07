'use client'

// ============================================================
// FAROS — Zona Virtual · Panel de control del alumno
// Resumen del estado del alumno virtual: plan de clase del día, progreso
// del ciclo, vencimiento del plan, cronograma de carga a 3 meses (mapa de
// calor) y gráficas de rendimiento. Las otras secciones del módulo
// (tiempos, ranking, biblioteca, mensajes) cuelgan de aquí.
// ============================================================

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Card } from '@/components/ui'
import { useAuth } from '@/contexts/AuthContext'
import { VirtualPage } from '@/components/virtual/VirtualPage'
import { Chip, EncabezadoPagina, EstadoVacio, Icono, Reveal, TituloSeccion, RELLENO } from '@/components/virtual/ui'
import { DetalleEntrenamiento, PlanDelDia } from '@/components/virtual/dashboard/PlanDelDia'
import { TarjetaProgreso, TarjetaSuscripcion } from '@/components/virtual/dashboard/TarjetasResumen'
import { CalendarioCarga, LeyendaCarga, TablaCarga } from '@/components/virtual/dashboard/CalendarioCarga'
import { GraficaCargaMes } from '@/components/virtual/dashboard/GraficaCargaMes'
import { GraficaEvolucion } from '@/components/virtual/dashboard/GraficaEvolucion'
import { BotonVistaTabla } from '@/components/virtual/charts/Tooltip'
import { useCoach, useEntrenamientos, useRecursos, useTiempos } from '@/hooks/useVirtual'
import { suscripcionVirtualActiva, vencimientoMs } from '@/lib/virtual/acceso'
import { cargaDiariaDelMes, cicloDeSuscripcion, progresoEnRango } from '@/lib/virtual/carga'
import { MESES, etiquetaDia, hoyIso, mesDe, rangoDeMeses, sumarMeses, ventanaMeses, type MesRef } from '@/lib/virtual/fechas'
import { evolucionPorEstilo } from '@/lib/virtual/tiempos'

const ATAJOS = [
  { href: '/virtual/tiempos', icono: 'timer', titulo: 'Mis tiempos', texto: 'Registra tus marcas por prueba' },
  { href: '/virtual/ranking', icono: 'leaderboard', titulo: 'Ranking', texto: 'Podio por prueba y distancia' },
  { href: '/virtual/biblioteca', icono: 'menu_book', titulo: 'Biblioteca', texto: 'Ejercicios y animaciones' },
  { href: '/virtual/mensajes', icono: 'forum', titulo: 'Mensajes', texto: 'Tu entrenador y el Aula Virtual' },
]

const mismoMes = (a: MesRef, b: MesRef) => a.anio === b.anio && a.mes === b.mes

function etiquetaVentana(meses: MesRef[]) {
  const a = meses[0]
  const b = meses[meses.length - 1]
  return a.anio === b.anio
    ? `${MESES[a.mes - 1]} – ${MESES[b.mes - 1]} ${b.anio}`
    : `${MESES[a.mes - 1]} ${a.anio} – ${MESES[b.mes - 1]} ${b.anio}`
}

export default function PanelVirtualPage() {
  return (
    <VirtualPage title="Zona Virtual">
      <Panel />
    </VirtualPage>
  )
}

function Panel() {
  const { user } = useAuth()
  const uid = user?.uid
  const hoy = hoyIso()
  const suscripcion = suscripcionVirtualActiva(user)

  const [inicio, setInicio] = useState<MesRef>(() => mesDe(hoyIso()))
  const [seleccion, setSeleccion] = useState<string | null>(null)
  const [mesGrafica, setMesGrafica] = useState<MesRef | null>(null)
  const [tablaCalendario, setTablaCalendario] = useState(false)

  // Una sola lectura cubre las dos cosas que el panel necesita: los 3 meses
  // del calendario y el ciclo de 30 días de la suscripción (para el progreso).
  const meses = ventanaMeses(inicio, 3)
  const ventana = rangoDeMeses(meses)
  const ciclo = suscripcion ? cicloDeSuscripcion(vencimientoMs(suscripcion)) : { desde: hoy, hasta: hoy }
  const desde = ventana.desde < ciclo.desde ? ventana.desde : ciclo.desde
  const hasta = ventana.hasta > ciclo.hasta ? ventana.hasta : ciclo.hasta

  const { mapa, cargando, refrescando, error, actualizar } = useEntrenamientos(uid, desde, hasta)
  const { recursos } = useRecursos()
  const { coach } = useCoach(uid)
  const { tiempos, cargando: cargandoTiempos } = useTiempos(uid)

  const evolucion = useMemo(() => evolucionPorEstilo(tiempos, hoy), [tiempos, hoy])
  const lista = useMemo(() => [...mapa.values()], [mapa])
  const progreso = useMemo(
    () => progresoEnRango(lista, { desde: ciclo.desde, hasta: ciclo.hasta }),
    [lista, ciclo.desde, ciclo.hasta],
  )
  const proximo = useMemo(
    () => lista
      .filter((e) => e.fecha > hoy && e.tipo !== 'descanso')
      .sort((a, b) => a.fecha.localeCompare(b.fecha))[0] ?? null,
    [lista, hoy],
  )

  // La gráfica del mes sigue la ventana: si el mes elegido sale de ella, vuelve al actual (o al primero).
  const mesHoy = mesDe(hoy)
  const mesElegido = (mesGrafica && meses.find((m) => mismoMes(m, mesGrafica)))
    ?? meses.find((m) => mismoMes(m, mesHoy))
    ?? meses[0]
  const puntos = useMemo(() => cargaDiariaDelMes(mesElegido, mapa), [mesElegido.anio, mesElegido.mes, mapa]) // eslint-disable-line react-hooks/exhaustive-deps

  const primerNombre = user?.nombres?.split(' ')[0] ?? 'Atleta'
  const detalleSeleccion = seleccion ? mapa.get(seleccion) : undefined

  return (
    <div className="space-y-12">
      <Reveal>
        <EncabezadoPagina eyebrow="Panel de control" titulo={`Hola, ${primerNombre}`} />
      </Reveal>

      {/* ── Hoy: plan del día + progreso + suscripción ── */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Reveal delay={0.05} className="lg:col-span-7">
          <PlanDelDia
            hoy={hoy}
            entrenamiento={mapa.get(hoy) ?? null}
            proximo={proximo}
            cargando={cargando}
            error={error}
            recursos={recursos}
            onActualizar={actualizar}
          />
        </Reveal>
        <div className="lg:col-span-5 grid gap-6 content-start">
          <Reveal delay={0.1}><TarjetaProgreso progreso={progreso} ciclo={ciclo} cargando={cargando} /></Reveal>
          {suscripcion && (
            <Reveal delay={0.15}><TarjetaSuscripcion suscripcion={suscripcion} coach={coach} hoy={hoy} /></Reveal>
          )}
        </div>
      </section>

      {/* ── Cronograma de carga: 3 meses ── */}
      <section>
        <Reveal delay={0.1}>
          <TituloSeccion sub="Cada día tiene el color de su nivel de exigencia. Toca un día para ver el entrenamiento.">
            Cronograma de carga
          </TituloSeccion>

          {/* Filtros en una sola fila, encima de lo que filtran */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <button
              type="button"
              onClick={() => setInicio(sumarMeses(inicio, -1))}
              aria-label="Mes anterior"
              className="w-10 h-10 rounded-full border border-white/15 bg-white/[0.04] flex items-center justify-center text-white/70 hover:text-white hover:border-white/30 active:scale-[0.94] transition-[color,border-color,transform]"
            >
              <Icono nombre="chevron_left" className="text-[22px]" />
            </button>
            <span className="label-caps text-[11px] text-white min-w-[200px] text-center" aria-live="polite">{etiquetaVentana(meses)}</span>
            <button
              type="button"
              onClick={() => setInicio(sumarMeses(inicio, 1))}
              aria-label="Mes siguiente"
              className="w-10 h-10 rounded-full border border-white/15 bg-white/[0.04] flex items-center justify-center text-white/70 hover:text-white hover:border-white/30 active:scale-[0.94] transition-[color,border-color,transform]"
            >
              <Icono nombre="chevron_right" className="text-[22px]" />
            </button>
            <Chip activo={false} onClick={() => { setInicio(mesDe(hoy)); setSeleccion(null) }}>Hoy</Chip>
            <span className="flex-1" />
            <BotonVistaTabla tabla={tablaCalendario} onClick={() => setTablaCalendario((v) => !v)} />
          </div>

          <Card padding="lg" className={RELLENO}>
            {tablaCalendario ? (
              <TablaCarga meses={meses} mapa={mapa} />
            ) : (
              <>
                <CalendarioCarga
                  meses={meses}
                  mapa={mapa}
                  hoy={hoy}
                  seleccion={seleccion}
                  onSeleccionar={setSeleccion}
                  refrescando={refrescando && !cargando}
                />
                <LeyendaCarga />
              </>
            )}
          </Card>

          {seleccion && !tablaCalendario && (
            <Card padding="lg" className={`${RELLENO} mt-6`}>
              <p className="label-caps text-[var(--color-primary-fixed)] mb-5 tracking-[0.25em]">Detalle del día</p>
              {detalleSeleccion ? (
                <DetalleEntrenamiento fecha={seleccion} hoy={hoy} entrenamiento={detalleSeleccion} recursos={recursos} onActualizar={actualizar} />
              ) : (
                <EstadoVacio
                  icono="event_busy"
                  titulo="Sin entrenamiento asignado"
                  texto={`Para el ${etiquetaDia(seleccion)} tu entrenador todavía no publicó un plan.`}
                />
              )}
            </Card>
          )}
        </Reveal>
      </section>

      {/* ── Rendimiento ── */}
      <section>
        <Reveal delay={0.1}>
          <TituloSeccion sub="Cómo fluctúa tu carga y cómo mejoran tus marcas.">Rendimiento</TituloSeccion>

          <div className="flex flex-wrap items-center gap-2 mb-4" role="group" aria-label="Mes de la gráfica de carga">
            <span className="label-caps text-[10px] text-[var(--color-on-surface-variant)]/60 mr-1">Carga del mes</span>
            {meses.map((m) => (
              <Chip key={`${m.anio}-${m.mes}`} activo={mismoMes(m, mesElegido)} onClick={() => setMesGrafica(m)}>
                {MESES[m.mes - 1]}
              </Chip>
            ))}
          </div>

          <div className="space-y-6">
            <GraficaCargaMes mes={mesElegido} puntos={puntos} hoy={hoy} refrescando={refrescando && !cargando} />
            <GraficaEvolucion evolucion={evolucion} cargando={cargandoTiempos} />
          </div>
        </Reveal>
      </section>

      {/* ── Atajos al resto del módulo ── */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {ATAJOS.map((a, i) => (
          <Reveal key={a.href} delay={0.05 * i}>
            <Link
              href={a.href}
              className="liquid-glass rounded-2xl p-5 flex items-center gap-4 min-h-[88px] active:scale-[0.98] transition-transform"
            >
              <span className="w-11 h-11 rounded-full bg-[rgba(230,255,0,0.1)] border border-[rgba(230,255,0,0.25)] flex items-center justify-center shrink-0">
                <Icono nombre={a.icono} className="text-[22px] text-[var(--color-primary-fixed)]" />
              </span>
              <span className="relative z-10 min-w-0">
                <span className="block font-display font-black text-white uppercase tracking-tight">{a.titulo}</span>
                <span className="block text-[12px] text-[var(--color-on-surface-variant)]/70 mt-0.5">{a.texto}</span>
              </span>
            </Link>
          </Reveal>
        ))}
      </section>
    </div>
  )
}
