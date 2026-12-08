'use client'

// ============================================================
// FAROS — Login
// Paso intermedio entre la landing y los paneles: si ya hay
// sesión, salta directo al panel del rol; siempre ofrece
// retorno a la landing (logo + enlace explícito).
// Split layout: cinematic brand video (left) + form (right).
// ============================================================

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion } from 'motion/react'
import { useAuth } from '@/contexts/AuthContext'
import { Button, Input, FarosWordmark } from '@/components/ui'
import { WaterBackground } from '@/components/shared/WaterBackground'
import { MetaLevelWatermark } from '@/components/shared/MetaLevelWatermark'

const ROLE_HOME: Record<string, string> = {
  estudiante: '/dashboard', profesor: '/portal', admin: '/admin',
}

// Lee ?next= y sólo acepta rutas internas (evita open-redirect).
function getNext(): string | null {
  if (typeof window === 'undefined') return null
  const n = new URLSearchParams(window.location.search).get('next')
  return n && n.startsWith('/') && !n.startsWith('//') ? n : null
}

export default function LoginPage() {
  const router = useRouter()
  const { user, loading: authLoading, signIn, error, clearError, isMockMode } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mostrarPassword, setMostrarPassword] = useState(false)
  const [loading, setLoading] = useState(false)

  // Arranca en false (igual en servidor y cliente) y sólo pasa a true
  // en lg+, para no descargar el video en celular.
  const [esEscritorio, setEsEscritorio] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const sync = () => setEsEscritorio(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  // Con sesión activa el login no aporta nada: directo al destino/panel.
  useEffect(() => {
    if (!authLoading && user) {
      router.replace(getNext() ?? ROLE_HOME[user.rol] ?? '/dashboard')
    }
  }, [user, authLoading, router])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    clearError()
    setLoading(true)
    const res = await signIn(email, password)
    setLoading(false)
    if (res.ok && res.role) router.replace(getNext() ?? ROLE_HOME[res.role] ?? '/dashboard')
  }

  // Atajos de la demo. Con el literal de NODE_ENV el bundler elimina
  // este bloque en producción, así ni los correos ni la contraseña de
  // prueba llegan al navegador del usuario final.
  const DEMO_UI = (process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_DEMO === '1')
  // Los correos coinciden con MOCK_USERS del AuthContext: si se
  // desalinean, los atajos dejan de iniciar sesión.
  const demos = DEMO_UI ? [
    { label: 'Estudiante', email: 'estudiante@faros.com' },
    { label: 'Virtual', email: 'virtual@faros.com' },
    { label: 'Profesor', email: 'profesor@faros.com' },
    { label: 'Admin', email: 'admin@faros.com' },
  ] : []

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-2 relative">
      <WaterBackground />

      {/* ── LEFT: Cinematic brand video ── */}
      <div className="relative hidden lg:flex items-center justify-center overflow-hidden border-r border-[var(--color-surface-stroke)]">
        {/* El clip (4,2 MB) SÓLO se monta en lg+. Ocultarlo con CSS no
            basta: `autoPlay` anula `preload="none"` y el navegador lo
            descarga igual, aunque esté display:none. */}
        {esEscritorio ? (
          <video
            className="absolute inset-0 w-full h-full object-cover"
            autoPlay muted loop playsInline
            poster="/media/hero-poster.jpg"
          >
            <source src="/media/hero-horizontal.mp4" type="video/mp4" />
          </video>
        ) : (
          <Image src="/media/hero-poster.jpg" alt="" fill sizes="50vw" className="object-cover" />
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-[#050505] via-transparent to-[#050505]/40 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-[#050505]/60 pointer-events-none" />

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 self-end p-12 w-full"
        >
          <p className="label-caps text-[var(--color-primary-fixed)] mb-4 tracking-[0.25em]">
            Elite Swimming Platform
          </p>
          <h2 className="font-display text-5xl font-black text-white uppercase tracking-tighter leading-[0.95] mb-4">
            El agua no<br />recuerda tus<br />excusas.
          </h2>
          <p className="text-[var(--color-on-surface-variant)] text-sm max-w-sm">
            Solo tus tiempos. Entrena con datos, compite con propósito.
          </p>
        </motion.div>
      </div>

      {/* ── RIGHT: Login form ── */}
      <div className="flex flex-col items-center justify-center px-5 py-10 relative">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
          className="w-full max-w-[400px]"
        >
          {/* Mobile: cabecera con imagen, NO video.
              El clip pesa 4,2 MB y en datos móviles no se justifica:
              usamos el póster (30 KB) con el mismo encuadre. */}
          <div className="lg:hidden mb-8 rounded-3xl overflow-hidden relative aspect-video border border-[var(--color-surface-stroke)]">
            <Image
              src="/media/hero-poster.jpg"
              alt=""
              fill
              sizes="(max-width: 1024px) 100vw, 0px"
              priority
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050505] to-transparent" />
            <div className="absolute bottom-4 left-4">
              <Link href="/" aria-label="Volver a la página principal">
                <FarosWordmark size="sm" />
              </Link>
            </div>
          </div>

          <div className="hidden lg:flex items-center justify-between mb-8">
            <Link href="/" aria-label="Volver a la página principal">
              <FarosWordmark />
            </Link>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-2 label-caps text-[10px] text-[var(--color-on-surface-variant)] hover:text-[var(--color-primary-fixed)] transition-colors duration-200 mb-6 group"
          >
            <span className="material-symbols-outlined text-[16px] transition-transform duration-200 group-hover:-translate-x-0.5">
              arrow_back
            </span>
            Volver al inicio
          </Link>

          <p className="label-caps text-[10px] text-[var(--color-primary-fixed)] mb-3">
            Acceso de atletas
          </p>
          <h1 className="font-display text-3xl font-black text-white uppercase tracking-tighter mb-2">
            Bienvenido
          </h1>
          <p className="text-[var(--color-on-surface-variant)] text-sm mb-8">
            Inicia sesión para continuar entrenando.
          </p>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Input
              label="Correo" type="email" placeholder="tu@correo.com"
              value={email} onChange={(e) => setEmail(e.target.value)}
              required autoComplete="email"
            />
            <Input
              label="Contraseña"
              type={mostrarPassword ? 'text' : 'password'}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              endAdornment={
                <button
                  type="button"
                  onClick={() => setMostrarPassword((v) => !v)}
                  className="p-1 rounded-lg text-[var(--color-on-surface-variant)]/60 hover:text-white transition-colors flex items-center justify-center cursor-pointer"
                  aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  tabIndex={-1}
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {mostrarPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              }
            />

            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-[11px] text-[var(--color-danger-crimson)] bg-[rgba(239,68,68,0.1)] border border-[rgba(239,68,68,0.2)] rounded-xl px-4 py-2.5"
              >
                {error}
              </motion.p>
            )}

            <Button type="submit" size="lg" fullWidth loading={loading} className="mt-2">
              {loading ? 'Entrando…' : 'Iniciar sesión'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-[var(--color-on-surface-variant)]/60">
            ¿No tienes cuenta?{' '}
            <Link href="/registro" className="text-[var(--color-primary-fixed)] hover:underline font-bold">
              Regístrate aquí
            </Link>
          </p>

          {DEMO_UI && isMockMode && (
            <div className="mt-8">
              <div className="flex items-center gap-3 mb-4">
                <div className="flex-1 h-px bg-white/10" />
                <span className="label-caps text-[9px] text-[var(--color-on-surface-variant)]/50">Modo demo</span>
                <div className="flex-1 h-px bg-white/10" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {demos.map((d) => (
                  <Button
                    key={d.email} variant="ghost" size="sm"
                    onClick={() => { setEmail(d.email); setPassword('123456') }}
                  >
                    {d.label}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </motion.div>
        
        {/* ── MetaLevel Code Watermark ── */}
        <div className="mt-8 z-10">
          <MetaLevelWatermark />
        </div>
      </div>
    </div>
  )
}
