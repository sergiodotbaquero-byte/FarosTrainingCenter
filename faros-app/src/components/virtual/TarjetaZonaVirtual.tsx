'use client'

// ============================================================
// FAROS — Zona Virtual · tarjeta en el dashboard del alumno
// Con Plan Virtual vigente: la entrada a su zona. Sin él: qué trae el
// plan, con una foto del modelo 3D de los ejercicios.
// ============================================================

import Link from 'next/link'
import { Icono } from './ui'

// Foto que genera scripts/miniaturas3d.mjs (no se importa animaciones/: traería todas las escenas a esta página).
const FOTO = '/media/cuerpo3d/miniaturas/brazada-crol.webp'

export function TarjetaZonaVirtual({ activa }: { activa: boolean }) {
  return (
    <Link
      href={activa ? '/virtual' : '/dashboard/planes'}
      className="group grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_260px] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] hover:border-[rgba(230,255,0,0.35)] transition-colors duration-200"
    >
      <div className="p-6 flex flex-col justify-center gap-2 order-2 sm:order-1">
        <span className="label-caps text-[10px] text-[var(--color-primary-fixed)] tracking-[0.25em] flex items-center gap-1.5">
          <Icono nombre="view_in_ar" className="text-[16px]" />Zona Virtual
        </span>
        <p className="font-display text-xl font-black text-white uppercase tracking-tight">
          {activa ? 'Tu plan de hoy te espera' : 'Entrena desde donde estés'}
        </p>
        <p className="text-[13px] text-[var(--color-on-surface-variant)] leading-relaxed">
          {activa
            ? 'El plan del día de tu profe, los ejercicios en 3D, tus tiempos y el ranking.'
            : 'Con el Plan Virtual tu profe te arma el entrenamiento de cada día y ves cada ejercicio en un modelo 3D que puedes girar.'}
        </p>
        <span className="label-caps text-[11px] text-[var(--color-primary-fixed)] mt-1 flex items-center gap-1">
          {activa ? 'Entrar' : 'Ver el Plan Virtual'}<Icono nombre="arrow_forward" className="text-[16px]" />
        </span>
      </div>
      <div className="relative aspect-video sm:aspect-auto bg-black order-1 sm:order-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={FOTO} alt="" loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity duration-200" />
      </div>
    </Link>
  )
}
