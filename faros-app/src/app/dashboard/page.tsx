'use client'

// ============================================================
// FAROS — Estudiante Dashboard
// Información derivada de usuario.suscripcionesActivas y estadísticas
// guardadas en Firestore.
// ============================================================

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion } from 'motion/react'
import { useRoleGuard } from '@/hooks/useRoleGuard'
import { GuardedShell } from '@/components/layout/AppShell'
import { Card, Badge, Button, Spinner } from '@/components/ui'
import { useAuth } from '@/contexts/AuthContext'
import { getFirebase } from '@/lib/firebase'
import { getTransaccionesUsuario } from '@/lib/firestore'
import { ScrollVideoPanel } from '@/components/shared/ScrollVideoPanel'
import { BrandImageStrip } from '@/components/shared/BrandImageStrip'
import type { Transaccion, Clase, SolicitudPersonalizada } from '@/lib/types'
import { Semanario } from '@/components/dashboard/Semanario'
import { MensajesPreview } from '@/components/dashboard/MensajesPreview'
import { RachaFaro } from '@/components/dashboard/RachaFaro'
import { faseDeSuscripcion, cuposDisponibles, parseVencimiento } from '@/lib/matricula'
import { calcularRacha } from '@/lib/racha'
import { dowColombia, fechaIsoColombia, inicioDiaColombia } from '@/lib/recurrencia'
import { listaSuscripciones } from '@/lib/types'
import { soloPlanVirtualVigente, suscripcionVirtualActiva } from '@/lib/virtual/acceso'
import { TarjetaZonaVirtual } from '@/components/virtual/TarjetaZonaVirtual'

const EASE = [0.22, 1, 0.36, 1] as const

// Cuántos días hacia atrás se conservan en el selector del plan de clase.
// El alumno pidió poder releer el plan de sesiones que ya pasaron (para
// repetirlas por su cuenta), pero sin que el selector crezca sin límite.
const VENTANA_PASADO_DIAS = 21
const DIA_MS = 24 * 60 * 60 * 1000

function Reveal({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  )
}

/** Últimas 6 semanas (lunes a domingo), la más reciente al final. */
function semanasRecientes(hoy = new Date()): { inicio: number; fin: number }[] {
  const lunesActual = new Date(hoy)
  lunesActual.setHours(0, 0, 0, 0)
  lunesActual.setDate(lunesActual.getDate() - ((lunesActual.getDay() + 6) % 7))
  return Array.from({ length: 6 }, (_, i) => {
    const inicio = new Date(lunesActual)
    inicio.setDate(inicio.getDate() - (5 - i) * 7)
    const fin = new Date(inicio)
    fin.setDate(fin.getDate() + 7)
    return { inicio: inicio.getTime(), fin: fin.getTime() }
  })
}

/** Cuenta asistencias reales (asistio=true) por semana, a partir del historial. */
function asistenciasPorSemana(registros: { asistio: boolean; fecha_registro: number }[]): { semana: string; count: number }[] {
  const semanas = semanasRecientes().map((s) => ({ ...s, count: 0 }))
  for (const r of registros) {
    if (!r.asistio) continue
    const semana = semanas.find((s) => r.fecha_registro >= s.inicio && r.fecha_registro < s.fin)
    if (semana) semana.count++
  }
  return semanas.map((s, i) => ({ semana: `S${i + 1}`, count: s.count }))
}

type Companero = { uid: string; nombre: string; tasa: number; pos: number; esYo: boolean }

export default function DashboardPage() {
  const { authorized, loading } = useRoleGuard(['estudiante'])
  const { user } = useAuth()
  const router = useRouter()
  const firstName = user?.nombres ?? 'Atleta'
  // Con SOLO el Plan Virtual vigente no hay nada que hacer en el dashboard
  // presencial: su casa es la Zona Virtual (ver lib/virtual/acceso).
  const soloVirtual = soloPlanVirtualVigente(user)
  useEffect(() => {
    if (soloVirtual) router.replace('/virtual')
  }, [soloVirtual, router])
  const [companeros, setCompaneros] = useState<Companero[]>([])
  const [txPendiente, setTxPendiente] = useState<Transaccion | null>(null)
  const [solicitudPersonal, setSolicitudPersonal] = useState<SolicitudPersonalizada | null>(null)
  const [txCargada, setTxCargada] = useState(false)
  // Agenda del alumno: últimas 3 semanas + todo lo que viene. Antes solo
  // se guardaba la clase de HOY, así que ni el plan que el profesor ya
  // había publicado para los días siguientes ni el de las sesiones ya
  // dictadas eran visibles para el alumno (reportado en QA).
  const [agenda, setAgenda] = useState<Clase[]>([])
  const [agendaCargada, setAgendaCargada] = useState(false)
  // Día elegido en el selector del plan de clase (yyyy-MM-dd, hora Colombia).
  const [diaSel, setDiaSel] = useState<string | null>(null)
  // Clase elegida dentro del día, cuando ese día tiene más de una.
  const [claseSelId, setClaseSelId] = useState<string | null>(null)
  // Cada día puede tener su propia hora (plan personal 2x/3x por semana con
  // franjas distintas por día) — antes se guardaba una sola hora global y se
  // mostraba igual bajo TODOS los días marcados, aunque las franjas reales
  // fueran a horas distintas.
  const [diasSemana, setDiasSemana] = useState<{ dow: number; hora: string }[]>([])
  const [asistenciaSemanal, setAsistenciaSemanal] = useState<{ semana: string; count: number }[]>([])
  const [racha, setRacha] = useState(0)

  // El alumno puede tener varios planes activos a la vez (ej. natación
  // personalizada + actividad física) — se titula con el que necesita
  // atención primero (vence más pronto) y el resto se lista compacto
  // debajo del hero, sin rediseñar cada widget que ya asumía "el" plan.
  const planes = listaSuscripciones(user)
  const susc = [...planes].sort((a, b) => a.fechaVencimiento - b.fechaVencimiento)[0] ?? user?.suscripcionActiva
  const otrosPlanes = planes.filter((p) => p.suscripcionId !== susc?.suscripcionId)
  // tasaAsistencia se guarda como fracción (0-1) — a porcentaje para mostrar.
  const tasa = Math.round((user?.estadisticas?.tasaAsistencia ?? 0) * 100)
  const asistidas = user?.estadisticas?.clasesAsistidas ?? 0

  // ── Plan de clase por día ──────────────────────────────────
  // La agenda se agrupa por día calendario (hora Colombia) para que el
  // alumno pueda moverse entre TODOS los días con clase —los que ya pasaron
  // y los que vienen— y leer el plan que su profesor publicó, no solo el de
  // hoy. Los pasados quedan a la izquierda del día activo.
  const diasConClase = useMemo(() => {
    const porDia = new Map<string, Clase[]>()
    for (const c of agenda) {
      const iso = fechaIsoColombia(c.fecha_hora_inicio)
      const previas = porDia.get(iso)
      if (previas) previas.push(c)
      else porDia.set(iso, [c])
    }
    const hoyIso = fechaIsoColombia(Date.now())
    return [...porDia.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([iso, clases]) => {
        const [anio, mes, dia] = iso.split('-').map(Number)
        const fecha = new Date(anio, mes - 1, dia)
        const sinPunto = (t: string) => t.replace('.', '')
        return {
          iso,
          clases,
          esHoy: iso === hoyIso,
          // Comparación de strings ISO (yyyy-MM-dd), no de Date: evita que
          // la zona horaria del navegador corra el día de un lado a otro.
          esPasado: iso < hoyIso,
          diaCorto: sinPunto(fecha.toLocaleDateString('es-CO', { weekday: 'short' })),
          numero: String(dia).padStart(2, '0'),
          mesCorto: sinPunto(fecha.toLocaleDateString('es-CO', { month: 'short' })),
          largo: fecha.toLocaleDateString('es-CO', { weekday: 'long', day: '2-digit', month: 'long' }),
        }
      })
  }, [agenda])

  // Fallback mientras el listener aún no fija `diaSel`: el primer día que
  // no es pasado (hoy o el próximo); si ya no quedan, el último dictado.
  const diaPorDefecto =
    diasConClase.find((d) => !d.esPasado)?.iso ?? diasConClase[diasConClase.length - 1]?.iso ?? null
  const diaActivo = diaSel ?? diaPorDefecto
  const infoDiaActivo = diasConClase.find((d) => d.iso === diaActivo) ?? null
  const clasesDelDia = infoDiaActivo?.clases ?? []
  const claseSel = clasesDelDia.find((c) => c.id === claseSelId) ?? clasesDelDia[0] ?? null

  // El selector abre con días pasados a la izquierda, así que el día activo
  // puede quedar fuera de la vista al cargar — se trae al centro.
  const tabsRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!diaActivo) return
    const tab = tabsRef.current?.querySelector<HTMLElement>(`[data-dia="${diaActivo}"]`)
    tab?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [diaActivo])

  // Fase del ciclo de matrícula, derivada de la suscripción + transacción pendiente.
  // Solo se calcula cuando la tx ya fue consultada (txCargada) para evitar
  // mostrar 'vencido' durante la carga y luego saltar a 'pendiente'.
  const fase = txCargada ? faseDeSuscripcion(susc, txPendiente) : null
  const vencimientoDate = parseVencimiento(susc?.fechaVencimiento)
  const vencimiento = vencimientoDate
    ? new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }).format(vencimientoDate)
    : undefined

  useEffect(() => {
    if (!user?.uid) return
    getTransaccionesUsuario(user.uid)
      .then((txs) => {
        const pendiente = txs.find((t) => t.estado === 'pendiente')
        if (pendiente) setTxPendiente(pendiente)
      })
      .catch(() => {})
      .finally(() => setTxCargada(true))
  }, [user?.uid])

  useEffect(() => {
    if (!user?.uid) return
    let unsub = () => {}
    ;(async () => {
      try {
        const [{ db }, { collection, query, where, orderBy, limit, onSnapshot }] = await Promise.all([
          getFirebase(), import('firebase/firestore'),
        ])
        unsub = onSnapshot(
          query(
            collection(db, 'solicitudes_personalizadas'),
            where('alumnoId', '==', user.uid),
            orderBy('creadoEn', 'desc'),
            limit(1),
          ),
          (snap) => {
            if (snap.empty) {
              setSolicitudPersonal(null)
              return
            }
            setSolicitudPersonal({ id: snap.docs[0].id, ...snap.docs[0].data() } as SolicitudPersonalizada)
          },
        )
      } catch {}
    })()
    return () => unsub()
  }, [user?.uid])

  // "Clase del Día" (protocolo de sesión, notas del coach) vivía 100%
  // hardcodeada, sin ninguna relación con las clases reales del alumno
  // (reportado en QA manual) — se buscan sus clases inscritas y se
  // muestra el plan real que subió el profesor (o el aviso de que aún
  // no lo sube), en vez de datos de ejemplo. Se incluyen las 'finalizada'
  // para que el plan de una sesión ya dictada siga siendo consultable.
  useEffect(() => {
    if (!user?.uid) return
    let unsub = () => {}
    let cancelado = false
    ;(async () => {
      try {
        const [{ db }, { collection, query, where, onSnapshot }] = await Promise.all([
          getFirebase(), import('firebase/firestore'),
        ])
        if (cancelado) return
        unsub = onSnapshot(
          query(
            collection(db, 'clases'),
            where('estudiantes_inscritos', 'array-contains', user.uid),
            where('estado', 'in', ['programada', 'en_curso', 'finalizada']),
          ),
          (snap) => {
            const todas = snap.docs
              .map((d) => ({ id: d.id, ...d.data() }) as Clase)
              .sort((a, b) => a.fecha_hora_inicio - b.fecha_hora_inicio)

            const inicioHoy = inicioDiaColombia(Date.now())
            const desde = inicioHoy - VENTANA_PASADO_DIAS * DIA_MS
            const enVentana = todas.filter((c) => c.fecha_hora_inicio >= desde)
            setAgenda(enVentana)
            // Día inicial: hoy si hay clase hoy; si no, la próxima; y si ya
            // no viene ninguna, la última que tuvo (así el alumno siempre cae
            // parado en algo, aunque su plan esté vencido).
            // `prev ?? ...` para no pisar el día que el alumno ya eligió
            // cuando el listener vuelve a emitir.
            const hoyIso = fechaIsoColombia(Date.now())
            const proxima = enVentana.find((c) => c.fecha_hora_inicio >= inicioHoy)
            const ultima = enVentana[enVentana.length - 1]
            const inicial = enVentana.some((c) => fechaIsoColombia(c.fecha_hora_inicio) === hoyIso)
              ? hoyIso
              : proxima
                ? fechaIsoColombia(proxima.fecha_hora_inicio)
                : ultima
                  ? fechaIsoColombia(ultima.fecha_hora_inicio)
                  : null
            if (inicial) setDiaSel((prev) => prev ?? inicial)

            // "Tu semana" (Semanario) se deriva de las clases reales en las
            // que el alumno ya está inscrito (el plan del wizard solo guarda
            // la FRECUENCIA — cuántos días/semana — no cuáles). Cada día
            // guarda SU PROPIA hora — antes se usaba una sola hora global
            // (la del próximo evento) para todos los días marcados, lo que
            // mostraba una hora incorrecta en planes con franjas a horas
            // distintas por día (reportado por el usuario 2026-08-26).
            const futuras = todas.filter((c) => c.fecha_hora_inicio > Date.now())
            // dowColombia (no Date.getDay() crudo) — el día de la semana se
            // calcula en hora de Colombia, no en la zona horaria del navegador.
            const porDia = new Map<number, string>()
            for (const c of futuras) {
              const dow = dowColombia(c.fecha_hora_inicio)
              if (!porDia.has(dow)) {
                porDia.set(dow, new Date(c.fecha_hora_inicio).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' }))
              }
            }
            setDiasSemana([...porDia.entries()].map(([dow, hora]) => ({ dow, hora })))
            setAgendaCargada(true)
          },
          (err) => {
            console.error(err)
            setAgendaCargada(true)
          }
        )
      } catch (err) {
        console.error(err)
        setAgendaCargada(true)
      }
    })()
    return () => {
      cancelado = true
      unsub()
    }
  }, [user?.uid])

  useEffect(() => {
    if (!user?.sede) return
    ;(async () => {
      try {
        const [{ db }, { collection, query, where, getDocs }] = await Promise.all([
          getFirebase(), import('firebase/firestore'),
        ])
        const snap = await getDocs(
          query(collection(db, 'usuarios'), where('rol', '==', 'estudiante'), where('sede', '==', user.sede)),
        )
        const lista: Companero[] = snap.docs
          .map((d) => {
            const u = d.data()
            return {
              uid: d.id,
              nombre: `${u.nombres} ${u.apellidos}`,
              // tasaAsistencia se guarda como fracción (0-1) — a porcentaje para mostrar.
              tasa: Math.round((u.estadisticas?.tasaAsistencia ?? 0) * 100),
              pos: 0,
              esYo: d.id === user.uid,
            }
          })
          .sort((a, b) => b.tasa - a.tasa)
          .map((c, i) => ({ ...c, pos: i + 1 }))
        setCompaneros(lista)
      } catch {}
    })()
  }, [user?.uid, user?.sede])

  // "Tendencia de velocidad" era un array 100% inventado (S1..S6 con
  // porcentajes fijos, ver PLAN_DE_CIERRE 6.13) — se reemplaza por un
  // gráfico de asistencia real: mismo patrón de query que ya usa
  // dashboard/asistencia (usuarioId + orderBy fecha_registro, sin filtro
  // extra por `asistio` para no necesitar un índice compuesto nuevo).
  // De paso, con esos mismos datos + clases históricas + cancelaciones a
  // tiempo, se calcula la Racha semanal (ver lib/racha.ts).
  useEffect(() => {
    if (!user?.uid) return
    ;(async () => {
      try {
        const [{ db }, { collection, query, where, orderBy, limit, getDocs }] = await Promise.all([
          getFirebase(), import('firebase/firestore'),
        ])

        const [asistSnap, clasesSnap, cancelSnap] = await Promise.all([
          getDocs(query(
            collection(db, 'asistencias'),
            where('usuarioId', '==', user.uid),
            orderBy('fecha_registro', 'desc'),
            limit(60),
          )),
          getDocs(query(
            collection(db, 'clases'),
            where('estudiantes_inscritos', 'array-contains', user.uid),
            where('estado', 'in', ['programada', 'en_curso', 'finalizada']),
          )),
          getDocs(query(
            collection(db, 'cancelaciones'),
            where('usuarioId', '==', user.uid),
            limit(60),
          )),
        ])

        const asistencias = asistSnap.docs.map((d) => d.data() as { asistio: boolean; fecha_registro: number })
        setAsistenciaSemanal(asistenciasPorSemana(asistencias))

        const clasesHistoricas = clasesSnap.docs.map((d) => d.data() as { fecha_hora_inicio: number })
        const cancelaciones = cancelSnap.docs.map((d) => d.data() as { fecha_hora_clase: number })
        setRacha(calcularRacha({ asistencias, clasesHistoricas, cancelaciones }))
      } catch (err) { console.error(err) }
    })()
  }, [user?.uid])

  if (soloVirtual) {
    return (
      <GuardedShell authorized={authorized} loading={loading} title="Dashboard">
        <div className="flex justify-center py-24"><Spinner size="lg" /></div>
      </GuardedShell>
    )
  }

  return (
    <GuardedShell authorized={authorized} loading={loading} title="Dashboard">
      <div className="space-y-8">

        {/* Hero */}
        <Reveal>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7">
              <p className="label-caps text-[var(--color-primary-fixed)] mb-4 tracking-[0.2em]">
                {susc ? susc.nombrePlan : 'Sin plan activo'}
              </p>
              <h2 className="font-display text-display-lg text-white mb-6 leading-none tracking-tighter uppercase">
                Hola,<br />{firstName}
              </h2>
              <div className="flex flex-wrap gap-8">
                <div className="flex flex-col">
                  <span className="label-caps text-[var(--color-on-surface-variant)]/60 mb-1">Plan</span>
                  <span className="font-display text-headline-md font-extrabold text-white uppercase">
                    {susc?.nombrePlan ?? '—'}
                  </span>
                </div>
                {susc && (
                  <>
                    <div className="w-px h-10 bg-white/10 hidden sm:block" />
                    <div className="flex flex-col">
                      <span className="label-caps text-[var(--color-on-surface-variant)]/60 mb-1">Sesiones restantes</span>
                      <span className="font-display text-headline-md font-extrabold text-white uppercase">
                        {susc.sesionesRestantes}
                      </span>
                    </div>
                    <div className="w-px h-10 bg-white/10 hidden sm:block" />
                    <div className="flex flex-col">
                      <span className="label-caps text-[var(--color-on-surface-variant)]/60 mb-1">Estado</span>
                      <span className={`flex items-center gap-2 font-display font-extrabold ${
                        susc.estado === 'activa' ? 'text-[var(--color-success-emerald)]' : 'text-[var(--color-danger-crimson)]'
                      }`}>
                        <span className={`w-2.5 h-2.5 rounded-full shadow-[0_0_10px_currentColor] ${
                          susc.estado === 'activa' ? 'bg-[var(--color-success-emerald)]' : 'bg-[var(--color-danger-crimson)]'
                        }`} />
                        {susc.estado === 'activa' ? 'Activo' : 'Vencido'}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 flex lg:justify-end">
              <RachaFaro racha={racha} />
            </div>
          </section>
        </Reveal>

        {/* Otros planes activos — el hero solo titula el que vence más
            pronto; si hay más (ej. natación personalizada + actividad
            física a la vez), se listan compactos acá. */}
        {otrosPlanes.length > 0 && (
          <Reveal delay={0.02}>
            <div className="flex flex-wrap gap-3">
              {otrosPlanes.map((p) => (
                <Link
                  key={p.suscripcionId}
                  href="/dashboard/planes"
                  className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 hover:border-white/25 transition-colors duration-200"
                >
                  <span className={`w-2 h-2 rounded-full shadow-[0_0_8px_currentColor] ${
                    p.estado === 'activa' ? 'bg-[var(--color-success-emerald)] text-[var(--color-success-emerald)]' : 'bg-[var(--color-danger-crimson)] text-[var(--color-danger-crimson)]'
                  }`} />
                  <span className="text-sm font-bold text-white">{p.nombrePlan}</span>
                  <span className="text-xs text-[var(--color-on-surface-variant)]/50">{p.sesionesRestantes} sesiones</span>
                </Link>
              ))}
            </div>
          </Reveal>
        )}

        <Reveal delay={0.03}>
          <TarjetaZonaVirtual activa={!!suscripcionVirtualActiva(user)} />
        </Reveal>

        {/* Banner de solicitud personalizada en revisión */}
        {solicitudPersonal?.estado === 'pendiente' && (
          <Reveal delay={0.04}>
            <Link
              href="/dashboard/planes"
              className="block rounded-2xl border border-[rgba(230,255,0,0.3)] bg-[rgba(230,255,0,0.05)] hover:bg-[rgba(230,255,0,0.08)] p-5 transition-colors duration-200"
            >
              <div className="flex items-center gap-4">
                <span className="material-symbols-outlined text-[24px] text-[var(--color-primary-fixed)]">
                  hourglass_top
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-display font-black text-white text-sm">
                    Solicitud de horario en revisión
                  </p>
                  <p className="label-caps text-[10px] text-[var(--color-on-surface-variant)]/60 mt-0.5 truncate">
                    {solicitudPersonal.nombrePlan || 'Plan Personalizado'} · Esperando confirmación de tu profesor para habilitar el pago.
                  </p>
                </div>
                <span className="material-symbols-outlined text-[var(--color-on-surface-variant)]/40 text-[20px] shrink-0">
                  chevron_right
                </span>
              </div>
            </Link>
          </Reveal>
        )}

        {/* Banner de horario aceptado pendiente de pago */}
        {solicitudPersonal?.estado === 'horario_aceptado' && !txPendiente?.comprobante_url && (
          <Reveal delay={0.04}>
            <Link
              href="/dashboard/planes"
              className="block rounded-2xl border border-[rgba(16,185,129,0.35)] bg-[rgba(16,185,129,0.08)] hover:bg-[rgba(16,185,129,0.12)] p-5 transition-colors duration-200 shadow-[0_0_20px_rgba(16,185,129,0.15)]"
            >
              <div className="flex items-center gap-4">
                <span className="material-symbols-outlined text-[26px] text-[var(--color-success-emerald)]">
                  check_circle
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-display font-black text-white text-sm">
                    ¡Tu profesor aceptó tu horario!
                  </p>
                  <p className="label-caps text-[10px] text-[var(--color-on-surface-variant)]/80 mt-0.5 truncate">
                    {solicitudPersonal.nombrePlan || 'Plan Personalizado'} · Sube tu comprobante de pago para activar tus clases.
                  </p>
                </div>
                <span className="material-symbols-outlined text-[var(--color-on-surface-variant)]/60 text-[20px] shrink-0">
                  chevron_right
                </span>
              </div>
            </Link>
          </Reveal>
        )}

        {/* Banner de transacción pendiente */}
        {txPendiente && (!solicitudPersonal || solicitudPersonal.estado !== 'horario_aceptado' || !!txPendiente.comprobante_url) && (
          <Reveal delay={0.05}>
            <Link
              href="/dashboard/planes"
              className={`block rounded-2xl border p-5 transition-colors duration-200 ${
                txPendiente.comprobante_url
                  ? 'border-white/15 bg-white/[0.03] hover:border-white/25'
                  : 'border-[rgba(230,255,0,0.3)] bg-[rgba(230,255,0,0.05)] hover:bg-[rgba(230,255,0,0.08)]'
              }`}
            >
              <div className="flex items-center gap-4">
                <span className={`material-symbols-outlined text-[24px] ${
                  txPendiente.comprobante_url
                    ? 'text-[var(--color-on-surface-variant)]/50'
                    : 'text-[var(--color-primary-fixed)]'
                }`}>
                  {txPendiente.comprobante_url ? 'pending_actions' : 'upload_file'}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-display font-black text-white text-sm">
                    {txPendiente.comprobante_url ? 'Pago en revisión' : 'Falta el comprobante de pago'}
                  </p>
                  <p className="label-caps text-[10px] text-[var(--color-on-surface-variant)]/60 mt-0.5 truncate">
                    {txPendiente.nombre_plan ?? 'Plan solicitado'} ·{' '}
                    {txPendiente.comprobante_url
                      ? 'Administración lo está revisando.'
                      : 'Súbelo para que activen tu plan.'}
                  </p>
                </div>
                <span className="material-symbols-outlined text-[var(--color-on-surface-variant)]/40 text-[20px] shrink-0">
                  chevron_right
                </span>
              </div>
            </Link>
          </Reveal>
        )}

        {/* ── Semanario: la acción principal del estudiante ── */}
        {fase && (
          <Reveal delay={txPendiente ? 0.1 : 0.05}>
            <Semanario
              fase={fase}
              cupos={cuposDisponibles(susc)}
              nombrePlan={susc?.nombrePlan}
              proximoPago={vencimiento}
              diasSemana={diasSemana}
            />
          </Reveal>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Plan de clase — con selector de día */}
          <div className="lg:col-span-8 space-y-6">
            <Reveal delay={0.1}>
              <Card padding="lg">
                <div className="flex flex-wrap items-center gap-3 mb-8">
                  {susc ? (
                    <Badge variant="primary">{susc.nombrePlan}</Badge>
                  ) : (
                    <Badge variant="default">Sin plan</Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 mb-8">
                  <h3 className="font-display text-headline-lg text-white uppercase tracking-tighter">
                    Plan de clase
                  </h3>
                  {infoDiaActivo && (
                    <span className="label-caps text-[11px] text-[var(--color-on-surface-variant)]/60 capitalize">
                      {infoDiaActivo.esHoy
                        ? `Hoy · ${infoDiaActivo.largo}`
                        : infoDiaActivo.esPasado
                          ? `Sesión pasada · ${infoDiaActivo.largo}`
                          : infoDiaActivo.largo}
                    </span>
                  )}
                </div>

                {!agendaCargada ? (
                  <div className="flex justify-center py-8"><Spinner size="md" /></div>
                ) : diasConClase.length === 0 ? (
                  <p className="text-[var(--color-on-surface-variant)]/60">
                    No tienes clases programadas.{' '}
                    <Link href="/dashboard/asistencia" className="text-[var(--color-primary-fixed)] hover:underline">
                      Inscríbete en una clase
                    </Link>{' '}
                    para ver su plan acá.
                  </p>
                ) : (
                  <>
                    {/* Selector de día — cada día con clase: las ya dictadas
                        (últimas 3 semanas) a la izquierda y las que vienen a la
                        derecha. Sin esto el alumno solo veía el plan del día en
                        curso, aunque su profesor ya hubiera publicado los
                        siguientes y aunque quisiera releer el de ayer. */}
                    <div
                      ref={tabsRef}
                      role="tablist"
                      aria-label="Días con clase"
                      className="-mx-2 mb-8 flex gap-2 overflow-x-auto px-2 pb-2"
                    >
                      {diasConClase.map((d) => {
                        const activo = d.iso === diaActivo
                        return (
                          <button
                            key={d.iso}
                            type="button"
                            role="tab"
                            data-dia={d.iso}
                            aria-selected={activo}
                            onClick={() => { setDiaSel(d.iso); setClaseSelId(null) }}
                            className={`shrink-0 rounded-2xl border px-4 py-3 text-center transition-colors duration-200 ${
                              activo
                                ? 'border-[var(--color-primary-fixed)] bg-[rgba(230,255,0,0.1)]'
                                : d.esPasado
                                  ? 'border-white/5 bg-transparent opacity-50 hover:opacity-100 hover:border-white/20'
                                  : 'border-white/5 bg-white/[0.02] hover:border-white/20'
                            }`}
                          >
                            <span className={`block label-caps text-[9px] capitalize ${activo ? 'text-[var(--color-primary-fixed)]' : 'text-[var(--color-on-surface-variant)]/50'}`}>
                              {d.diaCorto}
                            </span>
                            <span className="mt-1 block font-display text-[15px] font-black text-white">{d.numero}</span>
                            <span className="mt-0.5 block label-caps text-[8px] capitalize text-[var(--color-on-surface-variant)]/40">
                              {d.esHoy ? 'Hoy' : d.mesCorto}
                            </span>
                          </button>
                        )
                      })}
                    </div>

                    {/* Un mismo día puede tener más de una clase (ej. natación
                        + funcional) — se elige cuál se está mirando. */}
                    {clasesDelDia.length > 1 && (
                      <div className="mb-6 flex flex-wrap gap-2">
                        {clasesDelDia.map((c) => {
                          const activa = c.id === claseSel?.id
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setClaseSelId(c.id)}
                              className={`rounded-full border px-3 py-1.5 label-caps text-[9px] transition-colors duration-200 ${
                                activa
                                  ? 'border-[var(--color-primary-fixed)] text-[var(--color-primary-fixed)]'
                                  : 'border-white/10 text-[var(--color-on-surface-variant)]/50 hover:border-white/25'
                              }`}
                            >
                              {new Date(c.fecha_hora_inicio).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
                              {' · '}{c.nombre_clase}
                            </button>
                          )
                        })}
                      </div>
                    )}

                    {claseSel && (
                      <>
                        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mb-8">
                          <span className="font-display text-headline-md font-extrabold text-white uppercase tracking-tight">
                            {claseSel.nombre_clase}
                          </span>
                          <span className="label-caps text-[var(--color-on-surface-variant)]/60 text-[11px]">
                            {new Date(claseSel.fecha_hora_inicio).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
                            {' · '}{claseSel.direccion || claseSel.sede}
                          </span>
                        </div>
                        <div className="space-y-6">
                          <p className="label-caps text-[var(--color-primary-fixed)] border-b border-[rgba(230,255,0,0.2)] pb-2 inline-block">
                            Protocolo de sesión
                          </p>
                          {claseSel.plan && claseSel.plan.length > 0 ? (
                            <ul className="space-y-4">
                              {claseSel.plan.map((item, i) => (
                                <li key={i} className="flex items-baseline gap-4 group">
                                  <span className="text-[12px] font-black text-[rgba(230,255,0,0.5)] group-hover:text-[var(--color-primary-fixed)] transition-colors">
                                    {String(i + 1).padStart(2, '0')}
                                  </span>
                                  <span className="text-[var(--color-on-surface)]/70 group-hover:text-white transition-colors">
                                    {item}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-sm text-[var(--color-on-surface-variant)]/50">
                              {infoDiaActivo?.esPasado
                                ? 'Tu profesor no subió el plan de esta sesión.'
                                : 'Tu profesor todavía no subió el plan de esta sesión.'}
                            </p>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-8 mt-12 pt-8 border-t border-white/5">
                          <div>
                            <span className="block label-caps text-[var(--color-on-surface-variant)]/50 mb-2">Cupo</span>
                            <span className="block font-display text-headline-md font-extrabold text-[var(--color-primary-fixed)] uppercase tracking-tighter">
                              {claseSel.estudiantes_inscritos?.length ?? 0}<span className="text-sm opacity-50">/{claseSel.cupo_maximo}</span>
                            </span>
                          </div>
                          <div>
                            <span className="block label-caps text-[var(--color-on-surface-variant)]/50 mb-2">Estado</span>
                            <span className="block font-display text-headline-md font-extrabold text-[var(--color-primary-fixed)] uppercase tracking-tighter">
                              {claseSel.estado === 'en_curso'
                                ? 'En curso'
                                : claseSel.estado === 'finalizada'
                                  ? 'Finalizada'
                                  : 'Programada'}
                            </span>
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}
              </Card>
            </Reveal>

            <Reveal delay={0.18}>
              <Card padding="lg">
                <div className="flex justify-between items-center mb-10">
                  <h3 className="label-caps text-[var(--color-on-surface-variant)]/60">Asistencia semanal</h3>
                  <span className="label-caps text-[10px] text-[var(--color-primary-fixed)]/80">Últimas 6 semanas</span>
                </div>
                {asistenciaSemanal.every((s) => s.count === 0) ? (
                  <p className="text-sm text-[var(--color-on-surface-variant)]/50 py-14 text-center">
                    Aún no hay asistencias registradas en las últimas 6 semanas.
                  </p>
                ) : (
                  <div className="h-44 flex items-end justify-between gap-3 md:gap-4">
                    {(() => {
                      const max = Math.max(1, ...asistenciaSemanal.map((s) => s.count))
                      return asistenciaSemanal.map((s, i) => {
                        const actual = i === asistenciaSemanal.length - 1
                        const pct = Math.round((s.count / max) * 100)
                        return (
                          <div key={s.semana} className="flex-1 flex flex-col items-center gap-3 h-full justify-end">
                            <span className="label-caps text-[9px] text-[var(--color-on-surface-variant)]/40">{s.count}</span>
                            <motion.div
                              initial={{ height: 0 }}
                              animate={{ height: s.count === 0 ? '2px' : `${pct}%` }}
                              transition={{ duration: 0.7, delay: 0.05 * i, ease: EASE }}
                              className={`w-full rounded-t-lg ${
                                actual
                                  ? 'bg-[var(--color-primary-fixed)] shadow-[0_0_30px_rgba(230,255,0,0.3)]'
                                  : 'bg-white/5 hover:bg-[rgba(230,255,0,0.2)] transition-colors duration-200'
                              }`}
                            />
                            <span className={`label-caps text-[9px] ${actual ? 'text-[var(--color-primary-fixed)]' : 'text-[var(--color-on-surface-variant)]/60'}`}>
                              {s.semana}
                            </span>
                          </div>
                        )
                      })
                    })()}
                  </div>
                )}
              </Card>
            </Reveal>
          </div>

          {/* Right column */}
          <div className="lg:col-span-4 space-y-6">
            <Reveal delay={0.2}>
              <Card>
                <div className="flex justify-between items-start mb-6">
                  <h3 className="label-caps text-[var(--color-on-surface-variant)]/60">Asistencia del ciclo</h3>
                  <span className="material-symbols-outlined text-[var(--color-success-emerald)] text-[24px]">check_circle</span>
                </div>
                <div className="flex items-baseline gap-3 mb-6">
                  <span className="font-display text-display-lg font-black text-white leading-none">{asistidas}</span>
                  <span className="label-caps text-[var(--color-on-surface-variant)]/60">sesiones asistidas</span>
                </div>
                <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden mb-4">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${tasa}%` }}
                    transition={{ duration: 0.8, ease: EASE }}
                    className="h-full bg-[var(--color-primary-fixed)] shadow-[0_0_15px_rgba(230,255,0,0.4)] rounded-full"
                  />
                </div>
                <p className="label-caps text-[11px] text-[var(--color-on-surface-variant)]/60">
                  {susc
                    ? `${susc.sesionesRestantes} sesiones restantes en tu plan`
                    : 'Sin plan activo — contacta al administrador'}
                </p>
              </Card>
            </Reveal>

            {companeros.length > 0 && (
              <Reveal delay={0.3}>
                <Card>
                  <div className="flex justify-between items-center mb-2">
                    <h3 className="label-caps text-[var(--color-on-surface-variant)]/60">Tu sede</h3>
                    <span className="material-symbols-outlined text-[var(--color-primary-fixed)]">military_tech</span>
                  </div>
                  <p className="label-caps text-[9px] text-[var(--color-on-surface-variant)]/50 mb-6">
                    {user?.sede} · tasa de asistencia
                  </p>
                  <div className="space-y-3">
                    {companeros.slice(0, 5).map((r) => (
                      <div
                        key={r.uid}
                        className={`flex items-center gap-4 p-3 rounded-2xl transition-colors ${
                          r.esYo
                            ? 'bg-[rgba(230,255,0,0.1)] border border-[rgba(230,255,0,0.2)]'
                            : 'hover:bg-white/5'
                        }`}
                      >
                        <span className={`font-black text-[12px] w-4 ${r.esYo ? 'text-[var(--color-primary-fixed)]' : 'text-[var(--color-on-surface-variant)]/30'}`}>
                          {String(r.pos).padStart(2, '0')}
                        </span>
                        <div className={`w-9 h-9 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 ${
                          r.esYo ? 'bg-[var(--color-primary-fixed)] text-black' : 'bg-white/10 border border-white/10 text-white'
                        }`}>
                          {r.nombre.charAt(0)}{r.nombre.split(' ')[1]?.charAt(0) ?? ''}
                        </div>
                        <span className={`flex-1 label-caps truncate ${r.esYo ? 'text-white font-black' : 'text-[var(--color-on-surface-variant)]/70'}`}>
                          {r.esYo ? `${firstName} (Tú)` : r.nombre}
                        </span>
                        <span className={`font-black ${r.esYo ? 'text-[var(--color-primary-fixed)]' : 'text-[var(--color-on-surface-variant)]/60'}`}>
                          {r.tasa}%
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              </Reveal>
            )}

            <Reveal delay={0.35}>
              <Card>
                <div className="flex justify-between items-center mb-6">
                  <h3 className="label-caps text-[var(--color-on-surface-variant)]/60">Mi plan</h3>
                  <span className="material-symbols-outlined text-[var(--color-primary-fixed)]">workspace_premium</span>
                </div>
                {susc ? (
                  <>
                    <p className="font-display text-2xl font-black text-white uppercase tracking-tight leading-tight">
                      {susc.nombrePlan}
                    </p>
                    <p className="label-caps text-[10px] text-[var(--color-on-surface-variant)]/60 mt-2 mb-5">
                      {susc.sesionesRestantes} sesiones restantes
                    </p>
                    <div className="flex items-center justify-between py-4 border-y border-white/5 mb-5">
                      <span className="label-caps text-[10px] text-[var(--color-on-surface-variant)]/50">Vencimiento</span>
                      <span className="font-display font-black text-white text-sm">
                        {vencimientoDate ? vencimientoDate.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' }) : '—'}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-[var(--color-on-surface-variant)]/60 mb-5">
                    No tienes un plan activo. Solicita uno al administrador.
                  </p>
                )}
                <Link href="/dashboard/planes">
                  <Button variant="outline" size="md" fullWidth>{susc ? 'Ver mis planes' : 'Solicitar plan'}</Button>
                </Link>
              </Card>
            </Reveal>

            <Reveal delay={0.4}>
              <MensajesPreview alumnoId={user?.uid ?? ''} />
            </Reveal>
          </div>
        </div>

        <Reveal delay={0.1}>
          <ScrollVideoPanel />
        </Reveal>

        <Reveal delay={0.15}>
          <div>
            <p className="label-caps text-[var(--color-on-surface-variant)]/50 mb-4">Identidad Faros</p>
            <BrandImageStrip />
          </div>
        </Reveal>
      </div>
    </GuardedShell>
  )
}
