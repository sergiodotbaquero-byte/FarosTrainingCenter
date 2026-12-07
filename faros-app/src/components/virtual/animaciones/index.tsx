'use client'

// ============================================================
// FAROS — Zona Virtual · animaciones nativas
// Registro de las animaciones incluidas en la app (se enlazan desde la
// biblioteca por `animacionId`) y su reproductor: pausa, cámara lenta
// (0.5×), arrastrar para ir a cualquier punto del ciclo y rótulo de la
// fase actual. Con "reducir movimiento" activado en el sistema arranca
// en pausa. Cada una se ve en 3D (modelo anatómico, Escena3D); el dibujo
// 2D queda de emergencia, para el equipo que no puede con el 3D. Para
// agregar una: movimiento en cuerpo3d/movimientos.ts, escena en
// escenas.tsx (a mano o con escenaSilueta, después de correr
// scripts/cuerpo3d.mjs), entrada aquí, su foto 3D (scripts/miniaturas3d.mjs),
// id en AnimacionId (tipos.ts), en la lista de firestore.rules y en la de
// tests/firestore-rules/virtual-recursos.test.mjs.
// ============================================================

import { useEffect, useState, type ReactElement } from 'react'
import { Icono } from '../ui'
import {
  EscenaBrazadaCrol, EscenaPatada, EscenaRespiracion, escenaSilueta,
  FASES_BRAZADA, FASES_PATADA, FASES_RESPIRACION, FASES_BRAZADA_ESPALDA, FASES_PATADA_ESPALDA,
  FASES_BRAZADA_PECHO, FASES_PATADA_PECHO, FASES_BRAZADA_MARIPOSA, FASES_PATADA_MARIPOSA,
  FASES_SALIDA_POYETE, FASES_SALIDA_ESPALDA, FASES_VIRAJE_VOLTERETA, FASES_VIRAJE_ABIERTO, type FaseAnimacion,
} from './escenas'
import { CREDITO_MODELO, Escena3D, LeyendaMusculos } from './Escena3D'
import { MOVIMIENTOS } from './cuerpo3d/movimientos'
import type { AnimacionId } from '@/lib/virtual/tipos'

interface DefAnimacion {
  nombre: string
  duracionMs: number              // un ciclo completo a velocidad 1×
  fases: FaseAnimacion[]
  Escena: (props: { t: number }) => ReactElement
  /** Cuadro representativo para la miniatura de la biblioteca. */
  tMiniatura: number
}

export const ANIMACIONES: Record<AnimacionId, DefAnimacion> = {
  'brazada-crol':          { nombre: 'Ciclo de brazada de crol', duracionMs: 4200, fases: FASES_BRAZADA, Escena: EscenaBrazadaCrol, tMiniatura: 0.4 },
  'patada-aleteo':         { nombre: 'Patada de aleteo', duracionMs: 1400, fases: FASES_PATADA, Escena: EscenaPatada, tMiniatura: 0.12 },
  'respiracion-bilateral': { nombre: 'Respiración bilateral cada 3 brazadas', duracionMs: 9000, fases: FASES_RESPIRACION, Escena: EscenaRespiracion, tMiniatura: 0.07 },
  'brazada-espalda': {
    nombre: 'Ciclo de brazada de espalda', duracionMs: 4400, fases: FASES_BRAZADA_ESPALDA, tMiniatura: 0.75,
    Escena: escenaSilueta('brazada-espalda', FASES_BRAZADA_ESPALDA, 'Vista lateral · boca arriba, el nadador avanza →'),
  },
  'patada-espalda': {
    nombre: 'Patada de espalda', duracionMs: 1400, fases: FASES_PATADA_ESPALDA, tMiniatura: 0.25,
    Escena: escenaSilueta('patada-espalda', FASES_PATADA_ESPALDA, 'Vista lateral · boca arriba, brazos estirados atrás'),
  },
  'brazada-pecho': {
    nombre: 'Ciclo de brazada de pecho', duracionMs: 3200, fases: FASES_BRAZADA_PECHO, tMiniatura: 0.3,
    Escena: escenaSilueta('brazada-pecho', FASES_BRAZADA_PECHO, 'Vista lateral · brazada, respiración, patada y deslizamiento →'),
  },
  'patada-pecho': {
    nombre: 'Patada de pecho', duracionMs: 2400, fases: FASES_PATADA_PECHO, tMiniatura: 0.25,
    Escena: escenaSilueta('patada-pecho', FASES_PATADA_PECHO, 'Vista lateral · patada con brazos al frente'),
  },
  'brazada-mariposa': {
    nombre: 'Ciclo de brazada de mariposa', duracionMs: 3200, fases: FASES_BRAZADA_MARIPOSA, tMiniatura: 0.9,
    Escena: escenaSilueta('brazada-mariposa', FASES_BRAZADA_MARIPOSA, 'Vista lateral · dos patadas por brazada, el nadador avanza →'),
  },
  'patada-mariposa': {
    nombre: 'Patada de delfín', duracionMs: 1300, fases: FASES_PATADA_MARIPOSA, tMiniatura: 0.1,
    Escena: escenaSilueta('patada-mariposa', FASES_PATADA_MARIPOSA, 'Vista lateral · patada con brazos al frente'),
  },
  // Salidas y virajes: a 1× van a la mitad de su velocidad real (3.2 s y 3.0 s), para que se vea cada fase.
  'salida-poyete': {
    nombre: 'Salida de poyete', duracionMs: 6400, fases: FASES_SALIDA_POYETE, tMiniatura: 0.36,
    Escena: escenaSilueta('salida-poyete', FASES_SALIDA_POYETE, 'Vista lateral · a media velocidad, el nadador sale →'),
  },
  'salida-espalda': {
    nombre: 'Salida de espalda', duracionMs: 6000, fases: FASES_SALIDA_ESPALDA, tMiniatura: 0.38,
    Escena: escenaSilueta('salida-espalda', FASES_SALIDA_ESPALDA, 'Vista lateral · a media velocidad, el nadador sale →'),
  },
  'viraje-voltereta': {
    nombre: 'Viraje de voltereta', duracionMs: 6400, fases: FASES_VIRAJE_VOLTERETA, tMiniatura: 0.3,
    Escena: escenaSilueta('viraje-voltereta', FASES_VIRAJE_VOLTERETA, 'Vista lateral · a media velocidad, llega ← y sale →'),
  },
  'viraje-abierto': {
    nombre: 'Viraje abierto', duracionMs: 6400, fases: FASES_VIRAJE_ABIERTO, tMiniatura: 0.3,
    Escena: escenaSilueta('viraje-abierto', FASES_VIRAJE_ABIERTO, 'Vista lateral · a media velocidad, llega ← y sale →'),
  },
}

export const LISTA_ANIMACIONES = (Object.keys(ANIMACIONES) as AnimacionId[]).map((id) => ({ id, nombre: ANIMACIONES[id].nombre }))

function useMovimientoReducido() {
  const [reducido, setReducido] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReducido(mq.matches)
    const alCambiar = () => setReducido(mq.matches)
    mq.addEventListener('change', alCambiar)
    return () => mq.removeEventListener('change', alCambiar)
  }, [])
  return reducido
}

/** Foto del modelo 3D de cada animación (scripts/miniaturas3d.mjs): miniatura de la biblioteca y portada del reproductor. */
export const fotoAnimacion = (id: AnimacionId) => `/media/cuerpo3d/miniaturas/${id}.webp`

/** Miniatura de tarjeta: la foto del modelo 3D. Si no está (animación nueva sin foto todavía), el cuadro 2D. */
export function MiniaturaAnimacion({ id }: { id: AnimacionId }) {
  const [sinFoto, setSinFoto] = useState(false)
  const { Escena, tMiniatura } = ANIMACIONES[id]
  if (sinFoto) return <Escena t={tMiniatura} />
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={fotoAnimacion(id)}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setSinFoto(true)}
      className="absolute inset-0 w-full h-full object-cover"
    />
  )
}

/** Por qué se ve el dibujo 2D en vez del modelo 3D. */
type Motivo2D = 'sin-webgl' | 'lento' | 'contexto' | 'elegido'

const AVISO_2D: Record<Motivo2D, string> = {
  'sin-webgl': 'Este equipo no pudo abrir el modelo 3D, así que ves la versión simple.',
  lento: 'El modelo 3D iba muy lento en este equipo, así que pasamos a la versión simple.',
  contexto: 'El modelo 3D se detuvo en este equipo, así que pasamos a la versión simple.',
  elegido: 'Estás viendo la versión simple de la animación.',
}

// Si el equipo no dio la talla (o la persona eligió la versión simple), las demás animaciones de la visita abren
// directo en 2D; al recargar la página se vuelve a intentar el 3D.
let preferencia2d: Motivo2D | null = null

export function ReproductorAnimacion({ id }: { id: AnimacionId }) {
  const def = ANIMACIONES[id]
  const reducido = useMovimientoReducido()
  const [t, setT] = useState(def.tMiniatura)
  const [reproduciendo, setReproduciendo] = useState(false)
  const [lenta, setLenta] = useState(false)
  const [motivo2d, setMotivo2d] = useState<Motivo2D | null>(preferencia2d)
  const [intento, setIntento] = useState(0)

  // Arranca solo si el sistema no pidió reducir el movimiento.
  useEffect(() => { setReproduciendo(!reducido) }, [reducido])

  const velocidad = lenta ? 0.5 : 1
  useEffect(() => {
    if (!reproduciendo) return
    let raf = 0
    let ultimo = performance.now()
    const paso = (ahora: number) => {
      const dt = ahora - ultimo
      ultimo = ahora
      setT((prev) => (prev + (dt * velocidad) / def.duracionMs) % 1)
      raf = requestAnimationFrame(paso)
    }
    raf = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(raf)
  }, [reproduciendo, velocidad, def.duracionMs])

  function pasarA2d(motivo: Motivo2D) {
    if (motivo !== 'sin-webgl') preferencia2d = motivo
    setMotivo2d(motivo)
  }

  function volverA3d() {
    preferencia2d = null
    setMotivo2d(null)
    setIntento((n) => n + 1)
  }

  const iFase = Math.max(0, def.fases.findIndex((f) => t <= f.hasta))
  const fase = def.fases[iFase] ?? def.fases[def.fases.length - 1]
  const en3d = motivo2d === null

  return (
    <div className="space-y-4">
      <div className="rounded-2xl overflow-hidden border border-white/10 bg-[#0c0c0c]">
        {en3d
          ? (
            <Escena3D
              key={`${id}-${intento}`}
              id={id}
              nombre={def.nombre}
              foto={fotoAnimacion(id)}
              t={t}
              fase={iFase}
              reproduciendo={reproduciendo}
              onFallo={pasarA2d}
            />
          )
          : <def.Escena t={t} />}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setReproduciendo((v) => !v)}
          aria-label={reproduciendo ? 'Pausar' : 'Reproducir'}
          className="w-11 h-11 rounded-full bg-[var(--color-primary-fixed)] text-black flex items-center justify-center shrink-0 active:scale-[0.94] transition-transform"
        >
          <Icono nombre={reproduciendo ? 'pause' : 'play_arrow'} className="text-[26px]" />
        </button>

        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(t * 1000)}
          onChange={(e) => { setReproduciendo(false); setT(Number(e.target.value) / 1000) }}
          aria-label="Posición dentro del ciclo"
          className="flex-1 min-w-[140px] accent-[var(--color-primary-fixed)]"
        />

        <button
          type="button"
          onClick={() => setLenta((v) => !v)}
          aria-pressed={lenta}
          className={`label-caps text-[10px] px-3.5 py-2.5 rounded-full border select-none transition-colors ${
            lenta ? 'bg-[var(--color-primary-fixed)] text-black border-transparent' : 'bg-white/[0.04] text-[var(--color-on-surface-variant)] border-white/15 hover:text-white'
          }`}
        >
          Cámara lenta
        </button>
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
        <p className="label-caps text-[10px] text-[var(--color-primary-fixed)]">{fase.nombre}</p>
        <p className="text-[13px] text-[var(--color-on-surface)] mt-1 leading-relaxed">{fase.texto}</p>
        {en3d && <LeyendaMusculos roles={MOVIMIENTOS[id].musculos[iFase] ?? {}} />}
      </div>

      {en3d ? (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-[10px] leading-relaxed text-white/40 min-w-0 flex-1">
            Arrastra para girar la figura. Modelo 3D: {CREDITO_MODELO}
          </p>
          <button
            type="button"
            onClick={() => pasarA2d('elegido')}
            className="text-[11px] text-[var(--color-on-surface-variant)] underline underline-offset-2 hover:text-white py-2 [@media(pointer:coarse)]:min-h-[44px]"
          >
            ¿Se traba? Ver la versión simple
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] px-4 py-3">
          <p className="text-[12px] text-[var(--color-on-surface-variant)]">{AVISO_2D[motivo2d]}</p>
          <button
            type="button"
            onClick={volverA3d}
            className="label-caps text-[10px] px-3.5 py-2.5 rounded-full border border-white/15 bg-white/[0.04] text-white hover:border-white/30 flex items-center gap-1.5 [@media(pointer:coarse)]:min-h-[44px]"
          >
            <Icono nombre="view_in_ar" className="text-[16px]" />Volver al modelo 3D
          </button>
        </div>
      )}
    </div>
  )
}
