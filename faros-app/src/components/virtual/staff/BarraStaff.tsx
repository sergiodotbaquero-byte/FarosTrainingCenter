'use client'

// ============================================================
// FAROS — Zona Virtual · pestañas del staff
// Une las herramientas del profesor/admin para la Zona Virtual: alumnos
// (seguimiento), rutinas en video (el Plan Virtual de siempre),
// planificador por día, mensajes (Aula Virtual + chats privados) y
// biblioteca. "Rutinas en video" es
// solo del profesor: el admin las gestiona desde /admin/planes.
// ============================================================

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { Icono } from '../ui'

const PESTANAS = [
  { href: '/portal/virtual/alumnos', label: 'Alumnos', icono: 'groups', soloProfesor: false },
  { href: '/portal/virtual', label: 'Rutinas en video', icono: 'smart_display', soloProfesor: true },
  { href: '/portal/virtual/planificador', label: 'Planificador', icono: 'calendar_month', soloProfesor: false },
  { href: '/portal/virtual/mensajes', label: 'Mensajes', icono: 'forum', soloProfesor: false },
  { href: '/virtual/biblioteca', label: 'Biblioteca', icono: 'menu_book', soloProfesor: false },
]

export function BarraStaff() {
  const pathname = usePathname()
  const { user } = useAuth()

  return (
    <nav aria-label="Herramientas de la Zona Virtual" className="flex flex-wrap gap-2">
      {PESTANAS.filter((p) => !p.soloProfesor || user?.rol === 'profesor').map((p) => {
        const activa = pathname === p.href
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={activa ? 'page' : undefined}
            className={`label-caps text-[10px] px-4 py-2.5 rounded-full border flex items-center gap-2 select-none active:scale-[0.97] [@media(pointer:coarse)]:min-h-[44px] transition-[background-color,border-color,color,transform] duration-200 ${
              activa
                ? 'bg-[var(--color-primary-fixed)] text-black border-transparent'
                : 'bg-white/[0.04] text-[var(--color-on-surface-variant)] border-white/15 hover:text-white hover:border-white/30'
            }`}
          >
            <Icono nombre={p.icono} className="text-[16px]" />{p.label}
          </Link>
        )
      })}
    </nav>
  )
}
