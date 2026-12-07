'use client'

// ============================================================
// FAROS — UI Components (Stitch "Kinetic Performance" aesthetic)
// ============================================================

import { motion, HTMLMotionProps } from 'motion/react'
import { forwardRef, ReactNode, useId } from 'react'

// ── BUTTON ──
type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'danger'
type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  fullWidth?: boolean
  children?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, fullWidth, children, className = '', disabled, ...props },
  ref,
) {
  // En pantallas táctiles (pointer: coarse) todo botón llega al mínimo
  // de 44px sin engordar la UI en escritorio.
  const sizes: Record<ButtonSize, string> = {
    sm: 'px-4 py-2 text-[11px] [@media(pointer:coarse)]:min-h-[44px]',
    md: 'px-7 py-3.5 text-[12px] [@media(pointer:coarse)]:min-h-[44px]',
    lg: 'px-10 py-5 text-[13px]',
  }
  const variants: Record<ButtonVariant, string> = {
    primary: 'bg-[var(--color-primary-fixed)] text-[var(--color-on-primary)] hover:shadow-[0_0_35px_rgba(230,255,0,0.5)]',
    outline: 'bg-transparent text-[var(--color-primary-fixed)] border-2 border-[var(--color-primary-fixed)] hover:bg-[rgba(230,255,0,0.08)]',
    ghost: 'bg-[rgba(255,255,255,0.04)] text-[var(--color-on-surface-variant)] border border-white/20 hover:text-[var(--color-primary-fixed)] hover:border-[rgba(230,255,0,0.4)] hover:bg-[rgba(255,255,255,0.08)]',
    danger: 'bg-[var(--color-danger-crimson)] text-white hover:opacity-90',
  }

  return (
    <motion.button
      ref={ref}
      disabled={disabled || loading}
      whileTap={{ scale: disabled || loading ? 1 : 0.96 }}
      transition={{ duration: 0.12, ease: [0.23, 1, 0.32, 1] }}
      className={`
        inline-flex items-center justify-center gap-2
        font-body font-extrabold uppercase tracking-widest
        rounded-2xl cursor-pointer select-none
        transition-[background,box-shadow,border-color,color] duration-300
        disabled:opacity-40 disabled:cursor-not-allowed
        ${sizes[size]} ${variants[variant]} ${fullWidth ? 'w-full' : ''} ${className}
      `}
      {...props}
    >
      {loading ? <Spinner size="sm" /> : children}
    </motion.button>
  )
})

// ── CARD (liquid glass) ──
interface CardProps {
  children: ReactNode
  className?: string
  hover?: boolean
  padding?: 'none' | 'sm' | 'md' | 'lg'
}

export function Card({ children, className = '', hover = false, padding = 'md' }: CardProps) {
  const paddings = { none: '', sm: 'p-4', md: 'p-6', lg: 'p-10' }
  return (
    <div className={`liquid-glass rounded-2xl ${paddings[padding]} ${hover ? 'cursor-pointer' : ''} ${className}`}>
      {/* El flex/gap del className no llega a los hijos (están aquí dentro): para repartir el alto, un hijo con h-full flex. */}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  )
}

// ── BADGE / DATA CHIP ──
type BadgeVariant = 'default' | 'primary' | 'success' | 'danger'

export function Badge({ children, variant = 'default', className = '' }: {
  children: ReactNode; variant?: BadgeVariant; className?: string
}) {
  const variants: Record<BadgeVariant, string> = {
    default: 'bg-white/10 text-[var(--color-on-surface-variant)]',
    primary: 'bg-[var(--color-primary-fixed)] text-black',
    success: 'bg-[rgba(16,185,129,0.15)] text-[var(--color-success-emerald)]',
    danger: 'bg-[rgba(239,68,68,0.15)] text-[var(--color-danger-crimson)]',
  }
  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full label-caps text-[10px] ${variants[variant]} ${className}`}>
      {children}
    </span>
  )
}

// ── INPUT ──
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  endAdornment?: ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, endAdornment, id: idProp, className = '', ...props }, ref,
) {
  const autoId = useId()
  const id = idProp ?? autoId
  return (
    <div className="flex flex-col gap-2">
      {label && (
        <label htmlFor={id} className="label-caps text-[10px] text-[var(--color-on-surface-variant)]">{label}</label>
      )}
      <div className="relative w-full">
        <input
          ref={ref}
          id={id}
          className={`
            w-full bg-[rgba(255,255,255,0.04)] border border-white/20 rounded-2xl px-6 py-4
            text-[var(--color-on-surface)] placeholder:text-[var(--color-on-surface-variant)]/40
            focus:border-[rgba(230,255,0,0.6)] focus:bg-[rgba(255,255,255,0.08)] focus:outline-none
            transition-colors duration-300
            ${endAdornment ? 'pr-14' : ''}
            ${error ? 'border-[var(--color-danger-crimson)]' : ''} ${className}
          `}
          {...props}
        />
        {endAdornment && (
          <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center justify-center text-[var(--color-on-surface-variant)]">
            {endAdornment}
          </div>
        )}
      </div>
      {error && <p className="text-[11px] text-[var(--color-danger-crimson)]">{error}</p>}
    </div>
  )
})

// ── SPINNER ──
export function Spinner({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizes = { sm: 'w-4 h-4 border-2', md: 'w-6 h-6 border-2', lg: 'w-8 h-8 border-[3px]' }
  return (
    <span
      className={`inline-block rounded-full border-white/15 border-t-[var(--color-primary-fixed)] animate-spin ${sizes[size]}`}
      style={{ animationDuration: '0.6s' }}
      role="status"
      aria-label="Cargando"
    />
  )
}

// ── FAROS LOGO (marca real, ver public/farosWordmark) ──
export function FarosLogo({ size = 32 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/farosWordmark/logo-amarillo.png"
      alt="Faros"
      style={{ width: size, height: 'auto' }}
    />
  )
}

// ── WORDMARK ──
export function FarosWordmark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const iconSize = size === 'sm' ? 24 : 30
  const wordmarkHeight = size === 'sm' ? 18 : 24
  return (
    <div className="flex items-center gap-2.5">
      <FarosLogo size={iconSize} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/farosWordmark/letras-blancas.png"
        alt="Faros Training"
        style={{ height: wordmarkHeight, width: 'auto' }}
      />
    </div>
  )
}
