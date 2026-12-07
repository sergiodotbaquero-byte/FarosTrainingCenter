'use client'

// ============================================================
// FAROS — Zona Virtual · escena 3D de una animación
// Lienzo del modelo anatómico human-muscle-rig. El motor (three.js) se
// descarga recién aquí, al abrir la animación. El reproductor sigue
// mandando: le pasa el instante del ciclo (`t`) y la fase. Mientras
// carga muestra la foto del modelo. Si el equipo no tiene WebGL, el modelo
// no carga, se cae el contexto gráfico o va muy lento aun bajando la
// resolución, avisa con `onFallo` y el reproductor pasa al dibujo 2D.
// ============================================================

import { useEffect, useRef, useState } from 'react'
import type { AnimacionId } from '@/lib/virtual/tipos'
import { MOVIMIENTOS, etiquetaMusculo, type Rol, type RolesFase, type Vista } from './cuerpo3d/movimientos'
import type { Motor } from './cuerpo3d/motor'

const VISTAS: { id: Vista; label: string }[] = [
  { id: 'lateral', label: 'Lateral' },
  { id: 'superior', label: 'Arriba' },
  { id: 'frontal', label: 'Frente' },
  { id: 'bajo-agua', label: 'Bajo el agua' },
]

// Mismos colores que pinta el motor (COLOR_ROL); aquí para no importar three.js con la leyenda.
const ROLES: { rol: Rol; label: string; color: string }[] = [
  { rol: 'impulsa', label: 'Impulsan', color: '#e6ff00' },
  { rol: 'ayuda', label: 'Ayudan', color: '#ff9640' },
  { rol: 'estabiliza', label: 'Estabilizan', color: '#4aa8ff' },
]

export const CREDITO_MODELO =
  'human-muscle-rig © 2026 Robin Neubauer, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). ' +
  'Adapted from BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International ' +
  '(https://dbarchive.biosciencedbc.jp/en/bodyparts3d/).'

/** Cuadros más lentos que esto (mediana, ~18 por segundo) son un equipo que no da la talla. */
const CUADRO_LENTO_MS = 55
/** Se juzga cada tanto tiempo de animación a la vista: así un equipo a 1 cuadro por segundo también cae en 2D pronto. */
const TANDA_MS = 5000

export function Escena3D({ id, nombre, foto, t, fase, reproduciendo, onFallo }: {
  id: AnimacionId
  nombre: string
  /** Foto del modelo en ese instante: se ve mientras carga el 3D. */
  foto: string
  t: number
  fase: number
  reproduciendo: boolean
  onFallo: (motivo: 'sin-webgl' | 'lento' | 'contexto') => void
}) {
  const caja = useRef<HTMLDivElement>(null)
  const [motor, setMotor] = useState<Motor | null>(null)
  const [vista, setVista] = useState<Vista>(MOVIMIENTOS[id].vista)
  const fallo = useRef(onFallo)
  useEffect(() => { fallo.current = onFallo })

  useEffect(() => {
    let vivo = true
    let creado: Motor | null = null
    import('./cuerpo3d/motor')
      .then(({ crearMotor }) => crearMotor(caja.current!, MOVIMIENTOS[id], () => { if (vivo) fallo.current('contexto') }))
      .then((m) => {
        if (!vivo) return m.dispose()
        creado = m
        setMotor(m)
      })
      .catch((e) => {
        console.error('[Zona Virtual 3D]', e)
        if (vivo) fallo.current('sin-webgl')
      })
    return () => {
      vivo = false
      creado?.dispose()
      setMotor(null)
    }
  }, [id])

  useEffect(() => { motor?.pose(t) }, [motor, t])

  // Con la animación andando se miden los cuadros, por tandas (también si el equipo se pone lento después, por
  // calor). Una tanda lenta baja la resolución; otra lenta con la resolución ya al mínimo pasa a 2D.
  useEffect(() => {
    if (!motor || !reproduciendo) return
    let raf = 0
    let ultimo = 0
    let tanda: number[] = []
    let ms = 0
    // Con la pestaña oculta no hay cuadros: el primero al volver mide ese rato, no al equipo.
    const alCambiarVisibilidad = () => { ultimo = 0 }
    document.addEventListener('visibilitychange', alCambiarVisibilidad)
    const medir = (ahora: number) => {
      if (ultimo && document.visibilityState === 'visible') {
        const dt = Math.min(ahora - ultimo, 1000) // una pausa del sistema cuenta como un cuadro lento, no como diez
        tanda.push(dt)
        ms += dt
        if (ms >= TANDA_MS) {
          const mediana = tanda.sort((a, b) => a - b)[tanda.length >> 1]
          tanda = []
          ms = 0
          if (mediana > CUADRO_LENTO_MS && !motor.bajarResolucion()) return fallo.current('lento')
        }
      }
      ultimo = ahora
      raf = requestAnimationFrame(medir)
    }
    raf = requestAnimationFrame(medir)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', alCambiarVisibilidad)
    }
  }, [motor, reproduciendo])
  useEffect(() => { motor?.resaltar(MOVIMIENTOS[id].musculos[fase] ?? {}) }, [motor, id, fase])

  return (
    <div className="relative aspect-video">
      {/* El motor pone aquí su propio <canvas>. */}
      <div
        ref={caja}
        className="absolute inset-0"
        role="img"
        aria-label={`Modelo 3D: ${nombre}. Arrastra para girar la figura.`}
      />
      {!motor && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={foto} alt="" className="absolute inset-0 w-full h-full object-cover opacity-60" />
          <div className="absolute inset-0 flex items-center justify-center" aria-live="polite">
            <span className="flex items-center gap-2.5 rounded-full bg-black/60 backdrop-blur-sm border border-white/10 px-4 py-2 text-[12px] text-white/80">
              <span className="inline-block w-4 h-4 rounded-full border-2 border-white/20 border-t-[var(--color-primary-fixed)] animate-spin" aria-hidden="true" />
              Cargando el modelo 3D…
            </span>
          </div>
        </>
      )}
      {motor && (
        <div className="absolute top-2 right-2 flex flex-wrap justify-end gap-1" role="group" aria-label="Vista de cámara">
          {VISTAS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={vista === v.id}
              onClick={() => { setVista(v.id); motor.vista(v.id) }}
              className={`text-[11px] px-2.5 py-1.5 rounded-full border backdrop-blur-sm transition-colors ${
                vista === v.id ? 'bg-white text-black border-transparent' : 'bg-black/50 text-white/75 border-white/15 hover:text-white'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Músculos de la fase actual, por rol, con el color con que se ven en el modelo. */
export function LeyendaMusculos({ roles }: { roles: RolesFase }) {
  const filas = ROLES.filter((r) => roles[r.rol]?.length)
  if (!filas.length) return null
  return (
    <ul className="mt-2.5 space-y-1">
      {filas.map((r) => (
        <li key={r.rol} className="flex gap-2 text-[12px] leading-snug text-[var(--color-on-surface-variant)]">
          <span className="mt-[5px] w-2 h-2 rounded-full shrink-0" style={{ background: r.color }} aria-hidden="true" />
          <span>
            <span className="text-white/85">{r.label}:</span> {roles[r.rol]!.map(etiquetaMusculo).join(', ')}
          </span>
        </li>
      ))}
    </ul>
  )
}
