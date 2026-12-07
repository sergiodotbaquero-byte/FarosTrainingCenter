'use client'

// ============================================================
// FAROS — Zona Virtual · Plan de clase del día
// El entrenamiento asignado para hoy (o para el día elegido en el
// calendario): tipo, carga, duración, lugar, las series y los ejercicios
// de la biblioteca que asignó el profe. El alumno va marcando lo que hace
// y le cuenta al profe qué tan duro fue.
// ============================================================

import { useState } from 'react'
import { Badge, Button, Card } from '@/components/ui'
import { CampoTexto, EstadoVacio, Icono, RELLENO } from '../ui'
import { MiniaturaAnimacion } from '../animaciones'
import { VisorRecurso, abrirRecurso, type Visor } from '../biblioteca/VisorRecurso'
import { NIVELES_CARGA, TIPOS_DIA, etiquetaEsfuerzo, infoCarga, lineasDeDescripcion, tareasDelDia } from '@/lib/virtual/carga'
import { etiquetaDia } from '@/lib/virtual/fechas'
import { urlSegura } from '@/lib/virtual/enlaces'
import { etiquetaCategoria } from '@/lib/virtual/recursos-incluidos'
import type { EntrenamientoVirtual, RecursoVirtual } from '@/lib/virtual/tipos'

const METROS = new Intl.NumberFormat('es-CO')

/** Cinco muescas con los colores de la rampa de carga; las encendidas son las del nivel. */
export function MedidorCarga({ nivel, className = '' }: { nivel: number; className?: string }) {
  const info = infoCarga(nivel)
  return (
    <div
      role="img"
      aria-label={nivel === 0 ? 'Carga: descanso' : `Carga ${nivel} de 5: ${info.nombre}`}
      className={`flex items-center gap-1 ${className}`}
    >
      {NIVELES_CARGA.slice(1).map((n) => (
        <span
          key={n.nivel}
          className="h-2 w-6 rounded-full"
          style={{ background: n.nivel <= nivel ? n.fondo : 'rgba(255,255,255,0.1)' }}
        />
      ))}
    </div>
  )
}

type CambiosProgreso = Partial<Pick<EntrenamientoVirtual, 'hechas' | 'completado' | 'esfuerzo' | 'comentario'>>

const ERROR_GUARDAR = 'No se pudo guardar. Revisa tu conexión e intenta de nuevo.'

export function DetalleEntrenamiento({ fecha, hoy, entrenamiento, recursos, onActualizar }: {
  fecha: string
  hoy: string
  entrenamiento: EntrenamientoVirtual
  /** Biblioteca (incluidos + del staff): para mostrar los ejercicios asignados. */
  recursos: RecursoVirtual[]
  onActualizar: (fecha: string, cambios: CambiosProgreso) => Promise<void>
}) {
  const [guardandoTodo, setGuardandoTodo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [visor, setVisor] = useState<Visor | null>(null)

  const e = entrenamiento
  const tipo = TIPOS_DIA[e.tipo]
  const info = infoCarga(e.tipo === 'descanso' ? 0 : e.carga)
  const lineas = lineasDeDescripcion(e.descripcion)
  const esDescanso = e.tipo === 'descanso'
  // Se puede marcar lo de hoy y lo atrasado; adelantarse a un día futuro no.
  const puedeMarcar = !esDescanso && fecha <= hoy
  const enlace = urlSegura(e.enlace)
  const tareas = tareasDelDia(e)
  // Un día marcado "realizado" antes de existir la lista cuenta con todo hecho.
  const hechas = new Set(e.completado ? tareas : e.hechas)
  const nHechas = tareas.filter((t) => hechas.has(t)).length
  const porId = new Map(recursos.map((r) => [r.id, r]))

  async function guardar(cambios: CambiosProgreso) {
    setError(null)
    try {
      await onActualizar(fecha, cambios)
    } catch {
      setError(ERROR_GUARDAR)
    }
  }

  function alternar(tarea: string) {
    const lista = tareas.filter((t) => (t === tarea ? !hechas.has(t) : hechas.has(t)))
    void guardar({ hechas: lista, completado: lista.length === tareas.length })
  }

  async function marcarTodo() {
    setGuardandoTodo(true)
    await guardar(e.completado ? { hechas: [], completado: false } : { hechas: tareas, completado: true })
    setGuardandoTodo(false)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="primary"><Icono nombre={tipo.icon} className="text-[14px]" />{tipo.label}</Badge>
        {e.completado && <Badge variant="success"><Icono nombre="check_circle" className="text-[14px]" />Realizado</Badge>}
        <span className="label-caps text-[10px] text-[var(--color-on-surface-variant)]/60">
          {fecha === hoy ? 'Hoy · ' : ''}{etiquetaDia(fecha)}
        </span>
      </div>

      <div>
        <h3 className="font-display text-3xl md:text-4xl font-black text-white uppercase tracking-tight leading-none break-words">
          {e.titulo}
        </h3>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4">
          <div className="flex items-center gap-3">
            <MedidorCarga nivel={e.tipo === 'descanso' ? 0 : e.carga} />
            <span className="label-caps text-[10px] text-white">{info.nombre}</span>
          </div>
          {e.duracionMin != null && (
            <span className="flex items-center gap-1.5 text-[13px] text-[var(--color-on-surface-variant)]">
              <Icono nombre="schedule" className="text-[16px]" />{e.duracionMin} min
            </span>
          )}
          {e.distanciaM != null && e.distanciaM > 0 && (
            <span className="flex items-center gap-1.5 text-[13px] text-[var(--color-on-surface-variant)]">
              <Icono nombre="straighten" className="text-[16px]" />{METROS.format(e.distanciaM)} m
            </span>
          )}
          {e.lugar && (
            <span className="flex items-center gap-1.5 text-[13px] text-[var(--color-on-surface-variant)]">
              <Icono nombre="location_on" className="text-[16px]" />{e.lugar}
            </span>
          )}
        </div>
      </div>

      {puedeMarcar && tareas.length > 0 && (
        <div className="flex items-center gap-3" aria-live="polite">
          <div className="h-1.5 flex-1 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--color-primary-fixed)] transition-[width] duration-300"
              style={{ width: `${(nHechas / tareas.length) * 100}%` }}
            />
          </div>
          <span className="label-caps text-[10px] text-[var(--color-on-surface-variant)] shrink-0">{nHechas} de {tareas.length} hechas</span>
        </div>
      )}

      {lineas.length > 0 && (
        <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.06] bg-white/[0.02]">
          {lineas.map((l, i) => {
            const hecha = hechas.has(`s${i}`)
            const contenido = (
              <>
                {l.titulo && (
                  <span className="label-caps text-[10px] text-[var(--color-primary-fixed)] w-28 shrink-0 pt-0.5">{l.titulo}</span>
                )}
                <span className={`text-[14px] min-w-0 break-words ${hecha && puedeMarcar ? 'text-white/45 line-through decoration-white/30' : 'text-[var(--color-on-surface)]'}`}>
                  {l.detalle}
                </span>
              </>
            )
            return (
              <li key={i}>
                {puedeMarcar ? (
                  <label className="flex gap-4 px-4 py-3 cursor-pointer hover:bg-white/[0.02]">
                    <input
                      type="checkbox"
                      checked={hecha}
                      onChange={() => alternar(`s${i}`)}
                      aria-label={`Hecho: ${l.titulo ? `${l.titulo}, ` : ''}${l.detalle}`}
                      className="mt-0.5 w-5 h-5 shrink-0 accent-[var(--color-primary-fixed)] cursor-pointer"
                    />
                    {contenido}
                  </label>
                ) : (
                  <div className="flex gap-4 px-4 py-3">{contenido}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {e.ejercicios.length > 0 && (
        <div>
          <p className="label-caps text-[10px] text-[var(--color-on-surface-variant)] mb-3 flex items-center gap-1.5">
            <Icono nombre="view_in_ar" className="text-[16px] text-[var(--color-primary-fixed)]" />
            Ejercicios de tu profe · tócalos para verlos en 3D
          </p>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
            {e.ejercicios.map((id) => {
              const r = porId.get(id)
              const tarea = `e:${id}`
              return (
                <li key={id} className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-2 pr-3">
                  <button
                    type="button"
                    disabled={!r}
                    onClick={() => r && setVisor(abrirRecurso(r))}
                    aria-label={r ? `Ver ${r.titulo}` : 'Ejercicio no disponible'}
                    className="relative w-28 aspect-video rounded-lg overflow-hidden bg-black shrink-0 group disabled:opacity-40"
                  >
                    {r?.tipo === 'animacion' && r.animacionId
                      ? <MiniaturaAnimacion id={r.animacionId} />
                      : <span className="absolute inset-0 flex items-center justify-center"><Icono nombre="link" className="text-[26px] text-[var(--color-primary-fixed)]" /></span>}
                    {r && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/45 transition-colors">
                        <Icono nombre="play_arrow" className="text-[24px] text-white" />
                      </span>
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={`text-[13px] font-bold leading-snug break-words ${hechas.has(tarea) && puedeMarcar ? 'text-white/45 line-through decoration-white/30' : 'text-white'}`}>
                      {r?.titulo ?? 'Ejercicio que ya no está en la biblioteca'}
                    </p>
                    {r && <p className="text-[11px] text-[var(--color-on-surface-variant)] mt-0.5">{etiquetaCategoria(r.categoria)}</p>}
                  </div>
                  {puedeMarcar && (
                    <input
                      type="checkbox"
                      checked={hechas.has(tarea)}
                      onChange={() => alternar(tarea)}
                      aria-label={`Hecho: ${r?.titulo ?? 'ejercicio'}`}
                      className="w-5 h-5 shrink-0 accent-[var(--color-primary-fixed)] cursor-pointer"
                    />
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {puedeMarcar && (
          <Button
            onClick={marcarTodo}
            loading={guardandoTodo}
            variant={e.completado ? 'ghost' : 'primary'}
            aria-pressed={e.completado}
          >
            <Icono nombre={e.completado ? 'undo' : 'done_all'} className="text-[18px]" />
            {e.completado ? 'Deshacer' : tareas.length > 1 ? 'Marcar todo como realizado' : 'Marcar como realizado'}
          </Button>
        )}
        {enlace && (
          <a
            href={enlace}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 label-caps text-[11px] text-[var(--color-primary-fixed)] hover:underline px-2 py-3 [@media(pointer:coarse)]:min-h-[44px]"
          >
            <Icono nombre="open_in_new" className="text-[16px]" />
            {e.tipo === 'clase_en_vivo' ? 'Abrir la sala' : 'Abrir enlace'}
          </a>
        )}
        {fecha > hoy && !esDescanso && (
          <span className="text-[12px] text-[var(--color-on-surface-variant)]/60">Podrás marcarlo cuando llegue el día.</span>
        )}
      </div>
      {error && <p className="text-[12px] text-[var(--color-danger-crimson)]" role="alert">{error}</p>}

      {puedeMarcar && (
        <ReporteDia
          key={fecha}
          esfuerzo={e.esfuerzo}
          comentario={e.comentario}
          onGuardar={(esfuerzo, comentario) => onActualizar(fecha, { esfuerzo, comentario })}
        />
      )}

      <VisorRecurso visor={visor} onCerrar={() => setVisor(null)} />
    </div>
  )
}

/** "¿Cómo te fue?": esfuerzo percibido (1–10) y un comentario. Es lo que el profe ve en su panel. */
function ReporteDia({ esfuerzo, comentario, onGuardar }: {
  esfuerzo: number | null
  comentario: string | null
  onGuardar: (esfuerzo: number | null, comentario: string | null) => Promise<void>
}) {
  const [valor, setValor] = useState(esfuerzo)
  const [texto, setTexto] = useState(comentario ?? '')
  const [estado, setEstado] = useState<'quieto' | 'guardando' | 'listo' | 'error'>('quieto')
  const limpio = texto.trim()
  const cambio = valor !== esfuerzo || limpio !== (comentario ?? '')

  async function enviar() {
    setEstado('guardando')
    try {
      await onGuardar(valor, limpio || null)
      setEstado('listo')
    } catch {
      setEstado('error')
    }
  }

  return (
    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 sm:p-5 space-y-4">
      <fieldset>
        <legend className="label-caps text-[10px] text-[var(--color-on-surface-variant)] mb-3">
          ¿Qué tan duro fue? <span className="normal-case tracking-normal text-white/40">1 = muy fácil · 10 = al máximo</span>
        </legend>
        <div className="grid grid-cols-5 gap-1.5 max-w-[260px]">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
            const activo = valor === n
            const color = infoCarga(Math.ceil(n / 2))
            return (
              <button
                key={n}
                type="button"
                aria-pressed={activo}
                aria-label={`${n}: ${etiquetaEsfuerzo(n)}`}
                onClick={() => { setValor(activo ? null : n); setEstado('quieto') }}
                className="h-11 rounded-full border text-[13px] font-bold transition-[background-color,border-color,color] duration-150"
                style={activo
                  ? { background: color.fondo, color: color.texto, borderColor: 'transparent' }
                  : { background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.7)', borderColor: 'rgba(255,255,255,0.15)' }}
              >
                {n}
              </button>
            )
          })}
        </div>
        {valor != null && <p className="text-[12px] text-white/70 mt-2">{etiquetaEsfuerzo(valor)}</p>}
      </fieldset>

      <CampoTexto
        label="Comentario para tu profe (opcional)"
        value={texto}
        onChange={(v) => { setTexto(v); setEstado('quieto') }}
        rows={2}
        maxLength={500}
        placeholder="Cómo te sentiste, qué te costó, si te dolió algo…"
      />

      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={enviar} loading={estado === 'guardando'} disabled={!cambio}>
          <Icono nombre="send" className="text-[16px]" />Enviar a mi profe
        </Button>
        {estado === 'listo' && <span className="text-[12px] text-[var(--color-on-surface-variant)]" role="status">Listo: tu profe lo verá en su panel.</span>}
        {estado === 'error' && <span className="text-[12px] text-[var(--color-danger-crimson)]" role="alert">{ERROR_GUARDAR}</span>}
      </div>
    </div>
  )
}

/** Tarjeta principal del dashboard: lo de HOY. Sin plan, muestra qué viene después. */
export function PlanDelDia({ hoy, entrenamiento, proximo, cargando, error, recursos, onActualizar }: {
  hoy: string
  entrenamiento: EntrenamientoVirtual | null
  proximo: EntrenamientoVirtual | null
  cargando: boolean
  error: string | null
  recursos: RecursoVirtual[]
  onActualizar: (fecha: string, cambios: CambiosProgreso) => Promise<void>
}) {
  return (
    <Card padding="lg" className={`${RELLENO} h-full`}>
      <p className="label-caps text-[var(--color-primary-fixed)] mb-5 tracking-[0.25em]">Plan de clase de hoy</p>

      {cargando ? (
        <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Cargando tu plan">
          <div className="h-6 w-40 rounded-full bg-white/10" />
          <div className="h-10 w-3/4 rounded-lg bg-white/10" />
          <div className="h-24 rounded-xl bg-white/5" />
        </div>
      ) : error ? (
        <EstadoVacio icono="cloud_off" titulo="No pudimos cargar tu plan" texto={error} />
      ) : entrenamiento ? (
        <DetalleEntrenamiento fecha={hoy} hoy={hoy} entrenamiento={entrenamiento} recursos={recursos} onActualizar={onActualizar} />
      ) : (
        <EstadoVacio
          icono="event_available"
          titulo="Hoy no tienes entrenamiento asignado"
          texto={proximo
            ? `Lo próximo: ${etiquetaDia(proximo.fecha)} · ${proximo.titulo}.`
            : 'Cuando tu entrenador publique tu próximo entrenamiento lo verás aquí.'}
        />
      )}
    </Card>
  )
}
