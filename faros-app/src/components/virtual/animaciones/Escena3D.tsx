'use client'

// ============================================================
// FAROS — Zona Virtual · escena 3D de una animación
// Lienzo del modelo anatómico human-muscle-rig. El motor (three.js) se
// descarga recién aquí, al abrir la animación. El reproductor sigue
// mandando: le pasa el instante del ciclo (`t`) y la fase. Si el equipo
// no tiene WebGL o el modelo no carga, avisa con `onFallo` y el
// reproductor vuelve al dibujo 2D.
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

export function Escena3D({ id, nombre, t, fase, onFallo }: {
  id: AnimacionId
  nombre: string
  t: number
  fase: number
  onFallo: () => void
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
      .then(({ crearMotor }) => crearMotor(caja.current!, MOVIMIENTOS[id]))
      .then((m) => {
        if (!vivo) return m.dispose()
        creado = m
        setMotor(m)
      })
      .catch((e) => {
        console.error('[Zona Virtual 3D]', e)
        if (vivo) fallo.current()
      })
    return () => {
      vivo = false
      creado?.dispose()
      setMotor(null)
    }
  }, [id])

  useEffect(() => { motor?.pose(t) }, [motor, t])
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
        <div className="absolute inset-0 flex items-center justify-center text-[13px] text-white/60" aria-live="polite">
          Cargando el modelo 3D…
        </div>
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
