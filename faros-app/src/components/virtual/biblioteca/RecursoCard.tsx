'use client'

// ============================================================
// FAROS — Zona Virtual · tarjeta de recurso de la biblioteca
// Una animación nativa (foto del modelo 3D en su cuadro más representativo) o un
// enlace externo (video embebible de YouTube/Vimeo, o cualquier URL
// que se abre en otra pestaña). El staff ve además editar y borrar.
// ============================================================

import { useState } from 'react'
import { Badge, Button, Card } from '@/components/ui'
import { Icono } from '../ui'
import { MiniaturaAnimacion } from '../animaciones'
import { etiquetaCategoria, etiquetaNivel } from '@/lib/virtual/recursos-incluidos'
import { embedUrlFromVideoUrl } from '@/lib/video'
import { urlSegura } from '@/lib/virtual/enlaces'
import type { RecursoVirtual } from '@/lib/virtual/tipos'

function dominio(url: string | null): string {
  const segura = urlSegura(url)
  if (!segura) return 'enlace no válido'
  return new URL(segura).hostname.replace(/^www\./, '')
}

export function RecursoCard({ recurso, puedeGestionar, onAbrir, onEditar, onEliminar }: {
  recurso: RecursoVirtual
  puedeGestionar: boolean
  onAbrir: () => void
  onEditar: () => void
  onEliminar: () => Promise<void>
}) {
  const [confirmando, setConfirmando] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const [errorBorrar, setErrorBorrar] = useState(false)
  const esAnimacion = recurso.tipo === 'animacion' && recurso.animacionId
  const esVideo = recurso.tipo === 'enlace' && !!embedUrlFromVideoUrl(recurso.url ?? '')
  const gestionable = puedeGestionar && !recurso.incluido
  const accion = esAnimacion ? 'Ver animación' : esVideo ? 'Ver video' : 'Abrir enlace'

  async function borrar() {
    setBorrando(true)
    setErrorBorrar(false)
    try {
      await onEliminar()
    } catch (e) {
      console.error('[Zona Virtual] borrar recurso', e)
      setErrorBorrar(true)
    } finally {
      setBorrando(false)
      setConfirmando(false)
    }
  }

  return (
    <Card padding="none" className="h-full overflow-hidden">
      <div className="h-full flex flex-col">
        <button
          type="button"
          onClick={onAbrir}
          aria-label={`${accion}: ${recurso.titulo}`}
          data-animacion={esAnimacion ? recurso.animacionId : undefined}
          className="relative block w-full aspect-video bg-black text-left group"
        >
          {esAnimacion ? (
            <div className="absolute inset-0 opacity-90 group-hover:opacity-100 transition-opacity">
              <MiniaturaAnimacion id={recurso.animacionId!} />
            </div>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-white/[0.06] to-transparent">
              <Icono nombre={esVideo ? 'play_circle' : 'link'} className="text-[44px] text-[var(--color-primary-fixed)]" />
              <span className="text-[11px] text-[var(--color-on-surface-variant)]/70 max-w-[80%] truncate">{dominio(recurso.url)}</span>
            </div>
          )}
          <span className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/30 transition-colors">
            <span className="w-12 h-12 rounded-full bg-[var(--color-primary-fixed)] text-black flex items-center justify-center scale-90 opacity-0 group-hover:scale-100 group-hover:opacity-100 transition-[transform,opacity] duration-200">
              <Icono nombre={esAnimacion || esVideo ? 'play_arrow' : 'open_in_new'} className="text-[26px]" />
            </span>
          </span>
        </button>

        <div className="p-5 flex-1 flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="primary">{etiquetaCategoria(recurso.categoria)}</Badge>
            <Badge>{etiquetaNivel(recurso.nivel)}</Badge>
            {esAnimacion && <Badge><Icono nombre="view_in_ar" className="text-[14px]" />Modelo 3D</Badge>}
          </div>
          <h3 className="font-display text-lg font-black text-white uppercase tracking-tight leading-tight break-words">{recurso.titulo}</h3>
          <p className="text-[13px] text-[var(--color-on-surface-variant)]/80 leading-relaxed line-clamp-3 flex-1">{recurso.descripcion}</p>
          {errorBorrar && <p className="text-[12px] text-[var(--color-danger-crimson)]" role="alert">No se pudo borrar. Revisa la conexión e intenta de nuevo.</p>}

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button size="sm" variant="ghost" onClick={onAbrir}>
              <Icono nombre={esAnimacion || esVideo ? 'play_arrow' : 'open_in_new'} className="text-[18px]" />
              {accion}
            </Button>

            {gestionable && (
              confirmando ? (
                <span className="flex items-center gap-1.5">
                  <Button size="sm" variant="danger" loading={borrando} onClick={borrar}>Borrar</Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmando(false)}>No</Button>
                </span>
              ) : (
                <span className="flex items-center">
                  <button type="button" onClick={onEditar} aria-label={`Editar ${recurso.titulo}`} className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-white hover:bg-white/5 transition-colors">
                    <Icono nombre="edit" className="text-[20px]" />
                  </button>
                  <button type="button" onClick={() => setConfirmando(true)} aria-label={`Borrar ${recurso.titulo}`} className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--color-on-surface-variant)] hover:text-[var(--color-danger-crimson)] hover:bg-white/5 transition-colors">
                    <Icono nombre="delete" className="text-[20px]" />
                  </button>
                </span>
              )
            )}
          </div>
        </div>
      </div>
    </Card>
  )
}
