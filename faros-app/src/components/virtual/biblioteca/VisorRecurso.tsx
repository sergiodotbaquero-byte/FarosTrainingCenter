'use client'

// ============================================================
// FAROS — Zona Virtual · visor de un recurso de la biblioteca
// La animación (modelo 3D) o el video embebido, en un modal. Lo usan la
// biblioteca y el plan del día del alumno (ejercicios asignados).
// ============================================================

import { Modal } from '../Modal'
import { Icono } from '../ui'
import { ANIMACIONES, ReproductorAnimacion } from '../animaciones'
import { etiquetaCategoria, etiquetaNivel } from '@/lib/virtual/recursos-incluidos'
import { embedUrlFromVideoUrl } from '@/lib/video'
import { urlSegura } from '@/lib/virtual/enlaces'
import type { RecursoVirtual } from '@/lib/virtual/tipos'

export type Visor = { recurso: RecursoVirtual; embed: string | null }

/** Animación o video embebible: se ve en el visor. Cualquier otro enlace se abre en otra pestaña (devuelve null). */
export function abrirRecurso(r: RecursoVirtual): Visor | null {
  if (r.tipo === 'animacion') return { recurso: r, embed: null }
  const embed = embedUrlFromVideoUrl(r.url ?? '')
  if (embed) return { recurso: r, embed }
  const segura = urlSegura(r.url)
  if (segura) window.open(segura, '_blank', 'noopener,noreferrer')
  return null
}

export function VisorRecurso({ visor, onCerrar }: { visor: Visor | null; onCerrar: () => void }) {
  return (
    <Modal abierto={!!visor} titulo={visor?.recurso.titulo ?? ''} onCerrar={onCerrar}>
      {visor && (
        <div className="space-y-5">
          {visor.recurso.tipo === 'animacion' && visor.recurso.animacionId ? (
            <ReproductorAnimacion id={visor.recurso.animacionId} />
          ) : visor.embed ? (
            <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-white/10">
              <iframe
                src={visor.embed}
                title={visor.recurso.titulo}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2 text-[11px] text-[var(--color-on-surface-variant)]">
            <span>{etiquetaCategoria(visor.recurso.categoria)}</span>·<span>{etiquetaNivel(visor.recurso.nivel)}</span>
            {visor.recurso.tipo === 'animacion' && visor.recurso.animacionId && (<>·<span>{ANIMACIONES[visor.recurso.animacionId].nombre}</span></>)}
          </div>
          {visor.recurso.descripcion && (
            <p className="text-[14px] text-[var(--color-on-surface)] leading-relaxed">{visor.recurso.descripcion}</p>
          )}
          {visor.embed && urlSegura(visor.recurso.url) && (
            <a href={urlSegura(visor.recurso.url)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 label-caps text-[11px] text-[var(--color-primary-fixed)] hover:underline">
              <Icono nombre="open_in_new" className="text-[16px]" />Abrir en otra pestaña
            </a>
          )}
        </div>
      )}
    </Modal>
  )
}
