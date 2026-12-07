'use client'

// ============================================================
// FAROS — Campanita de notificaciones
// Vive en AppShell, page-independiente (igual que PendienteSync):
// escucha en vivo lo que afecta a este usuario — plan aprobado/
// rechazado, comprobante subido (solo admins), clase personalizada
// solicitada/aceptada/rechazada/cancelada, y al profe el reporte de
// sus alumnos virtuales. Ver firestore.rules y
// lib/notificaciones.ts para el resto del flujo.
// ============================================================

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'motion/react'
import { useAuth } from '@/contexts/AuthContext'
import { getFirebase, MOCK_MODE } from '@/lib/firebase'
import { cuando } from '@/lib/mensajes'
import type { Notificacion, TipoNotificacion } from '@/lib/types'

const EASE = [0.23, 1, 0.32, 1] as const

function getNotifConfig(tipo: TipoNotificacion) {
  switch (tipo) {
    case 'plan_aprobado':
    case 'clase_aceptada':
      return {
        icon: 'check_circle',
        iconColor: 'text-[var(--color-primary-fixed)]',
        iconBg: 'bg-[rgba(230,255,0,0.12)] border-[rgba(230,255,0,0.25)]',
      }
    case 'plan_rechazado':
    case 'clase_rechazada':
    case 'clase_cancelada':
      return {
        icon: 'cancel',
        iconColor: 'text-[var(--color-danger-crimson)]',
        iconBg: 'bg-red-500/10 border-red-500/25',
      }
    case 'comprobante_subido':
      return {
        icon: 'receipt_long',
        iconColor: 'text-amber-400',
        iconBg: 'bg-amber-500/10 border-amber-500/25',
      }
    case 'clase_solicitada':
      return {
        icon: 'calendar_clock',
        iconColor: 'text-cyan-400',
        iconBg: 'bg-cyan-500/10 border-cyan-500/25',
      }
    case 'reporte_virtual':
      return {
        icon: 'pool',
        iconColor: 'text-cyan-400',
        iconBg: 'bg-cyan-500/10 border-cyan-500/25',
      }
    default:
      return {
        icon: 'notifications',
        iconColor: 'text-white/80',
        iconBg: 'bg-white/5 border-white/10',
      }
  }
}

export function NotificationBell() {
  const { user } = useAuth()
  const router = useRouter()
  const [items, setItems] = useState<Notificacion[]>([])
  const [abierto, setAbierto] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setMounted(true)
    const checkMobile = () => setIsMobile(window.innerWidth < 768)
    checkMobile()
    window.addEventListener('resize', checkMobile, { passive: true })
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  useEffect(() => {
    // En el modo demo (sin credenciales) no hay Firestore al que escuchar.
    if (!user?.uid || MOCK_MODE) return
    let unsub = () => {}
    let cancelado = false
    ;(async () => {
      try {
        const [{ db }, { collection, query, where, orderBy, limit, onSnapshot }] = await Promise.all([
          getFirebase(), import('firebase/firestore'),
        ])
        if (cancelado) return
        const q = user.rol === 'admin'
          ? query(collection(db, 'notificaciones'), where('paraRol', '==', 'admin'), orderBy('creadoEn', 'desc'), limit(30))
          : query(collection(db, 'notificaciones'), where('destinatarioId', '==', user.uid), orderBy('creadoEn', 'desc'), limit(30))
        unsub = onSnapshot(q, (snap) => {
          setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Notificacion)))
        }, (err) => console.error(err))
      } catch (err) {
        console.error(err)
      }
    })()
    return () => { cancelado = true; unsub() }
  }, [user?.uid, user?.rol])

  // Cerrar al tocar fuera o presionar Escape (para vista escritorio)
  useEffect(() => {
    if (!abierto || isMobile) return
    function onPointerDown(e: PointerEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setAbierto(false)
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setAbierto(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [abierto, isMobile])

  // Bloquear scroll de la página mientras el bottom sheet móvil está abierto
  useEffect(() => {
    if (!abierto || !isMobile) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [abierto, isMobile])

  async function marcarLeida(id: string) {
    try {
      const [{ db }, { doc, updateDoc }] = await Promise.all([
        getFirebase(), import('firebase/firestore'),
      ])
      await updateDoc(doc(db, 'notificaciones', id), { leida: true })
    } catch (err) {
      console.error(err)
    }
  }

  async function marcarTodasLeidas() {
    const noLeidasIds = items.filter((n) => !n.leida && n.id).map((n) => n.id!)
    if (noLeidasIds.length === 0) return
    try {
      const [{ db }, { doc, writeBatch }] = await Promise.all([
        getFirebase(), import('firebase/firestore'),
      ])
      const batch = writeBatch(db)
      for (const id of noLeidasIds) {
        batch.update(doc(db, 'notificaciones', id), { leida: true })
      }
      await batch.commit()
    } catch (err) {
      console.error(err)
    }
  }

  function abrir(n: Notificacion) {
    setAbierto(false)
    if (!n.leida && n.id) marcarLeida(n.id)
    if (n.enlace) router.push(n.enlace)
  }

  const noLeidas = items.filter((n) => !n.leida).length

  if (!user) return null

  // Renderizador de cada tarjeta de notificación
  const renderNotificacionItem = (n: Notificacion) => {
    const visual = getNotifConfig(n.tipo)
    return (
      <button
        key={n.id}
        onClick={() => abrir(n)}
        className={`w-full text-left p-3.5 rounded-2xl flex items-start gap-3 transition-colors ${
          !n.leida
            ? 'bg-[rgba(230,255,0,0.04)] border border-[rgba(230,255,0,0.12)]'
            : 'hover:bg-white/5 border border-transparent'
        }`}
      >
        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border ${visual.iconBg}`}>
          <span className={`material-symbols-outlined text-[18px] ${visual.iconColor}`}>
            {visual.icon}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-white leading-snug break-words">
              {n.titulo}
            </p>
            {!n.leida && (
              <span className="w-2 h-2 rounded-full bg-[var(--color-primary-fixed)] shrink-0 shadow-[0_0_8px_var(--color-primary-fixed)]" />
            )}
          </div>
          <p className="text-[12px] text-white/70 mt-1 leading-relaxed break-words whitespace-pre-line">
            {n.mensaje}
          </p>
          <div className="flex items-center justify-between mt-2 pt-1 border-t border-white/5">
            <span className="text-[10px] text-white/40 flex items-center gap-1 font-mono">
              <span className="material-symbols-outlined text-[12px]">schedule</span>
              {cuando(n.creadoEn)}
            </span>
            {n.enlace && (
              <span className="text-[10px] text-[var(--color-primary-fixed)]/90 flex items-center gap-0.5 font-medium">
                Ver detalle
                <span className="material-symbols-outlined text-[13px]">arrow_forward</span>
              </span>
            )}
          </div>
        </div>
      </button>
    )
  }

  // Lista de notificaciones vacía o con contenido
  const renderContenido = () => {
    if (items.length === 0) {
      return (
        <div className="py-12 px-4 text-center flex flex-col items-center justify-center">
          <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-white/30 mb-3">
            <span className="material-symbols-outlined text-[24px]">notifications_off</span>
          </div>
          <p className="text-xs font-semibold text-white/80">Sin notificaciones</p>
          <p className="text-[11px] text-[var(--color-on-surface-variant)] mt-1 max-w-[220px]">
            Te avisaremos cuando haya novedades sobre tus planes o solicitudes.
          </p>
        </div>
      )
    }

    return (
      <div className="p-2 space-y-1.5">
        {items.map(renderNotificacionItem)}
      </div>
    )
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => setAbierto((v) => !v)}
        className="relative label-caps text-[10px] min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[var(--color-on-surface-variant)] hover:text-white hover:bg-white/5 active:scale-[0.96] transition-[color,background-color,transform] duration-200"
        aria-label="Notificaciones"
        aria-expanded={abierto}
      >
        <span className="material-symbols-outlined text-[22px]">notifications</span>
        {noLeidas > 0 && (
          <span className="absolute top-1.5 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--color-primary-fixed)] text-black text-[9px] font-bold flex items-center justify-center">
            {noLeidas > 9 ? '9+' : noLeidas}
          </span>
        )}
      </button>

      {/* Vista de escritorio (popover flotante anclado a la campana) */}
      <AnimatePresence>
        {abierto && !isMobile && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.18, ease: EASE }}
            className="absolute right-0 top-[calc(100%+8px)] w-[380px] max-w-[calc(100vw-32px)] max-h-[72vh] flex flex-col rounded-2xl backdrop-blur-2xl bg-[#0c0c0c]/95 border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.7)] z-[110]"
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="label-caps text-[10px] text-white">Notificaciones</h2>
                {noLeidas > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-[var(--color-primary-fixed)] text-black">
                    {noLeidas}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {noLeidas > 0 && (
                  <button
                    onClick={marcarTodasLeidas}
                    className="text-[10px] text-[var(--color-primary-fixed)] hover:underline flex items-center gap-1 font-medium transition-opacity"
                  >
                    <span className="material-symbols-outlined text-[13px]">done_all</span>
                    Marcar leídas
                  </button>
                )}
                <button
                  onClick={() => setAbierto(false)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-white/50 hover:text-white hover:bg-white/10 transition-colors"
                  aria-label="Cerrar"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain">
              {renderContenido()}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Vista móvil (Bottom Sheet vía Portal para evitar clipping horizontal y stacking context) */}
      {mounted && createPortal(
        <AnimatePresence>
          {abierto && isMobile && (
            <div className="fixed inset-0 z-[200] flex flex-col justify-end">
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => setAbierto(false)}
                className="fixed inset-0 bg-black/75 backdrop-blur-sm"
              />

              {/* Bottom Sheet */}
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 320 }}
                className="relative z-10 w-full max-h-[85dvh] flex flex-col rounded-t-[28px] bg-[#0c0c0c] border-t border-white/15 shadow-[0_-16px_48px_rgba(0,0,0,0.9)]"
                style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}
              >
                {/* Pill para gesto */}
                <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mt-3 mb-1 shrink-0" />

                {/* Header del sheet */}
                <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    <h2 className="label-caps text-xs text-white">Notificaciones</h2>
                    {noLeidas > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--color-primary-fixed)] text-black">
                        {noLeidas} nueva{noLeidas > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {noLeidas > 0 && (
                      <button
                        onClick={marcarTodasLeidas}
                        className="text-[11px] text-[var(--color-primary-fixed)] active:opacity-70 flex items-center gap-1 font-medium"
                      >
                        <span className="material-symbols-outlined text-[14px]">done_all</span>
                        Marcar leídas
                      </button>
                    )}
                    <button
                      onClick={() => setAbierto(false)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 active:scale-95 transition-all"
                      aria-label="Cerrar notificaciones"
                    >
                      <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                  </div>
                </div>

                {/* Lista scrollable de notificaciones */}
                <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-2">
                  {renderContenido()}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  )
}
