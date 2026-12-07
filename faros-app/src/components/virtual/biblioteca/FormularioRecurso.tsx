'use client'

// ============================================================
// FAROS — Zona Virtual · crear / editar un recurso (solo staff)
// Un recurso es un enlace externo o una animación nativa incluida en
// la app. Los enlaces solo admiten http(s): firestore.rules aplica la
// misma restricción, y al mostrarlos se vuelve a filtrar (urlSegura).
// ============================================================

import { useState, type FormEvent } from 'react'
import { Button, Input } from '@/components/ui'
import { CampoSelect, CampoTexto, Chip, Icono } from '../ui'
import { LISTA_ANIMACIONES, MiniaturaAnimacion } from '../animaciones'
import { CATEGORIAS_RECURSO, NIVELES_RECURSO } from '@/lib/virtual/recursos-incluidos'
import { esUrlValida } from '@/lib/virtual/enlaces'
import type { AnimacionId, CategoriaRecurso, NivelRecurso, RecursoEditable, RecursoVirtual, TipoRecurso } from '@/lib/virtual/tipos'

export function FormularioRecurso({ inicial, onGuardar, onCancelar }: {
  inicial: RecursoVirtual | null
  onGuardar: (datos: RecursoEditable) => Promise<void>
  onCancelar: () => void
}) {
  const [titulo, setTitulo] = useState(inicial?.titulo ?? '')
  const [descripcion, setDescripcion] = useState(inicial?.descripcion ?? '')
  const [categoria, setCategoria] = useState<CategoriaRecurso>(inicial?.categoria ?? 'tecnica')
  const [nivel, setNivel] = useState<NivelRecurso>(inicial?.nivel ?? 'basico')
  const [tipo, setTipo] = useState<TipoRecurso>(inicial?.tipo ?? 'enlace')
  const [url, setUrl] = useState(inicial?.url ?? '')
  const [animacionId, setAnimacionId] = useState<AnimacionId>(inicial?.animacionId ?? LISTA_ANIMACIONES[0].id)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!titulo.trim()) return setError('Ponle un título al recurso.')
    if (titulo.trim().length > 120) return setError('El título no puede pasar de 120 caracteres.')
    if (descripcion.trim().length > 1000) return setError('La descripción no puede pasar de 1000 caracteres.')
    if (tipo === 'enlace' && !esUrlValida(url)) return setError('El enlace debe ser una dirección completa que empiece por https:// (o http://).')

    setError(null)
    setGuardando(true)
    try {
      await onGuardar({
        titulo, descripcion, categoria, nivel, tipo,
        url: tipo === 'enlace' ? url.trim() : null,
        animacionId: tipo === 'animacion' ? animacionId : null,
      })
    } catch (err) {
      console.error(err)
      setError('No se pudo guardar el recurso. Revisa tu conexión e intenta de nuevo.')
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-5" noValidate>
      <div role="group" aria-label="Tipo de recurso">
        <p className="label-caps text-[10px] text-[var(--color-on-surface-variant)]/60 mb-2">Tipo</p>
        <div className="flex flex-wrap gap-2">
          <Chip activo={tipo === 'enlace'} onClick={() => setTipo('enlace')}>Enlace externo</Chip>
          <Chip activo={tipo === 'animacion'} onClick={() => setTipo('animacion')}>Animación incluida</Chip>
        </div>
      </div>

      <Input label="Título" value={titulo} maxLength={120} onChange={(e) => setTitulo(e.target.value)} placeholder="Viraje de espalda paso a paso" />
      <CampoTexto label="Descripción" value={descripcion} rows={3} maxLength={1000} onChange={setDescripcion} placeholder="Qué se aprende y cuándo conviene verlo." />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <CampoSelect label="Categoría" value={categoria} onChange={(v) => setCategoria(v as CategoriaRecurso)}>
          {CATEGORIAS_RECURSO.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </CampoSelect>
        <CampoSelect label="Nivel" value={nivel} onChange={(v) => setNivel(v as NivelRecurso)}>
          {NIVELES_RECURSO.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
        </CampoSelect>
      </div>

      {tipo === 'enlace' ? (
        <div>
          <Input label="Enlace" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
          <p className="text-[12px] text-[var(--color-on-surface-variant)]/70 mt-2">
            Los enlaces de YouTube y Vimeo se ven dentro de la app; cualquier otro se abre en una pestaña nueva.
          </p>
        </div>
      ) : (
        <div>
          <CampoSelect label="Animación" value={animacionId} onChange={(v) => setAnimacionId(v as AnimacionId)}>
            {LISTA_ANIMACIONES.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </CampoSelect>
          <div className="relative mt-3 aspect-video max-w-sm rounded-xl overflow-hidden border border-white/10 bg-black">
            <MiniaturaAnimacion key={animacionId} id={animacionId} />
          </div>
        </div>
      )}

      {error && (
        <p className="text-[13px] text-[var(--color-danger-crimson)] flex items-start gap-2" role="alert">
          <Icono nombre="error" className="text-[18px] shrink-0" />{error}
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-3 pt-2">
        <Button type="button" variant="ghost" onClick={onCancelar}>Cancelar</Button>
        <Button type="submit" loading={guardando}>{inicial ? 'Guardar cambios' : 'Crear recurso'}</Button>
      </div>
    </form>
  )
}
