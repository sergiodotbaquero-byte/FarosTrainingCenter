'use client'

// ============================================================
// FAROS — Zona Virtual · animaciones nativas
// Registro de las animaciones incluidas en la app (se enlazan desde la
// biblioteca por `animacionId`) y su reproductor: pausa, cámara lenta
// (0.5×), arrastrar para ir a cualquier punto del ciclo y rótulo de la
// fase actual. Con "reducir movimiento" activado en el sistema arranca
// en pausa. Cada una se ve en 3D (modelo anatómico, Escena3D) con el
// dibujo 2D como respaldo y como alternativa. Para agregar una:
// movimiento en cuerpo3d/movimientos.ts, escena en escenas.tsx (a mano o
// con escenaSilueta, después de correr scripts/cuerpo3d.mjs), entrada
// aquí, id en AnimacionId (tipos.ts), en la lista de firestore.rules y en
// la de tests/firestore-rules/virtual-recursos.test.mjs.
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

/** Cuadro fijo de una animación — miniatura de tarjeta, sin animar. */
export function MiniaturaAnimacion({ id }: { id: AnimacionId }) {
  const { Escena, tMiniatura } = ANIMACIONES[id]
  return <Escena t={tMiniatura} />
}

export function ReproductorAnimacion({ id }: { id: AnimacionId }) {
  const def = ANIMACIONES[id]
  const reducido = useMovimientoReducido()
  const [t, setT] = useState(def.tMiniatura)
  const [reproduciendo, setReproduciendo] = useState(false)
  const [lenta, setLenta] = useState(false)
  const [modo, setModo] = useState<'3d' | '2d'>('3d')
  const [sin3d, setSin3d] = useState(false)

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

  const iFase = Math.max(0, def.fases.findIndex((f) => t <= f.hasta))
  const fase = def.fases[iFase] ?? def.fases[def.fases.length - 1]
  const en3d = modo === '3d' && !sin3d

  return (
    <div className="space-y-4">
      <div className="rounded-2xl overflow-hidden border border-white/10 bg-[#0c0c0c]">
        {en3d
          ? <Escena3D key={id} id={id} nombre={def.nombre} t={t} fase={iFase} onFallo={() => setSin3d(true)} />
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

        {!sin3d && (
          <div className="flex rounded-full border border-white/15 overflow-hidden" role="group" aria-label="Tipo de vista">
            {(['3d', '2d'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModo(m)}
                aria-pressed={modo === m}
                className={`label-caps text-[10px] px-3.5 py-2.5 select-none transition-colors ${
                  modo === m ? 'bg-white text-black' : 'bg-white/[0.04] text-[var(--color-on-surface-variant)] hover:text-white'
                }`}
              >
                {m.toUpperCase()}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3">
        <p className="label-caps text-[10px] text-[var(--color-primary-fixed)]">{fase.nombre}</p>
        <p className="text-[13px] text-[var(--color-on-surface)] mt-1 leading-relaxed">{fase.texto}</p>
        {en3d && <LeyendaMusculos roles={MOVIMIENTOS[id].musculos[iFase] ?? {}} />}
      </div>

      {sin3d && (
        <p className="text-[12px] text-[var(--color-on-surface-variant)]">
          Este equipo no pudo mostrar el modelo 3D, así que ves el dibujo 2D.
        </p>
      )}
      {en3d && (
        <p className="text-[10px] leading-relaxed text-white/40">
          Arrastra para girar la figura. Modelo 3D: {CREDITO_MODELO}
        </p>
      )}
    </div>
  )
}
