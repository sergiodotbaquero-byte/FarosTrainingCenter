'use client'

// ============================================================
// FAROS — Chat de pantalla completa (estilo WhatsApp/Instagram)
// Lista de conversaciones + hilo activo, uno al lado del otro en
// desktop; en mobile la lista y el hilo se turnan la pantalla
// completa (tocar una conversación la abre a ancho completo con
// botón de volver, como cualquier app de mensajería nativa).
// Reutilizado por /dashboard/mensajes y /portal/mensajes — cada uno
// solo arma su propia lista de canales (CanalItem[]) según su rol.
// ============================================================

import { useEffect, useRef, useState, useMemo } from 'react'
import { Conversacion } from '@/components/shared/Conversacion'
import { useCanalMensajes, useUltimoMensaje } from '@/hooks/useCanalMensajes'
import { useAlturaVisible } from '@/hooks/useAlturaVisible'
import { cuando } from '@/lib/mensajes'
import { Spinner } from '@/components/ui'

export interface CanalItem {
  id: string
  titulo: string
  subtitulo: string
  icon: string
  vacio: string
  placeholder: string
  avatarUrl?: string | null
  /** Canal de anuncios: quien lo ve no puede escribir (ver Conversacion). */
  soloLectura?: boolean
  avisoSoloLectura?: string
}

export function ChatShell({ canales, yoId, cargando, onEnviar, sinCanales = 'Aún no tienes clases asignadas.', abrirId }: {
  canales: CanalItem[]
  yoId: string
  cargando?: boolean
  onEnviar: (canalId: string, texto: string) => Promise<void>
  /** Texto cuando no hay ningún canal para abrir. */
  sinCanales?: string
  /** Canal que se abre solo en cuanto aparece en la lista (enlace directo a una conversación). */
  abrirId?: string | null
}) {
  const [activoId, setActivoId] = useState<string | null>(null)
  const [verHilo, setVerHilo] = useState(false) // controla el swap de pantalla en mobile
  
  // Estado para guardar el timestamp del último mensaje de cada canal
  const [tiempos, setTiempos] = useState<Record<string, number>>({})

  // Ordenar canales: los que tienen mensajes primero (ordenados por fecha),
  // luego los que no tienen (mantienen su orden original).
  const canalesOrdenados = useMemo(() => {
    return [...canales].sort((a, b) => {
      const tA = tiempos[a.id] || 0
      const tB = tiempos[b.id] || 0
      return tB - tA
    })
  }, [canales, tiempos])

  // Si se cierra el canal activo (ej. porque el padre cambió la lista y
  // el canal seleccionado ya no existe), limpiarlo.
  useEffect(() => {
    if (activoId && !canales.some((c) => c.id === activoId)) {
      setActivoId(null)
      setVerHilo(false)
    }
  }, [activoId, canales])

  const abrioPedido = useRef(false)
  useEffect(() => {
    if (!abrirId || abrioPedido.current || !canales.some((c) => c.id === abrirId)) return
    abrioPedido.current = true
    setActivoId(abrirId)
    setVerHilo(true)
  }, [abrirId, canales])

  const activo = canales.find((c) => c.id === activoId) ?? null
  const { mensajes } = useCanalMensajes(activo?.id ?? null)

  function abrir(id: string) {
    setActivoId(id)
    setVerHilo(true)
  }

  // Alto medido a mano en vez de 100dvh: en iOS/PWA (standalone) el
  // viewport de LAYOUT no siempre se achica al abrir el teclado (incluso
  // con interactive-widget=resizes-content declarado), así que un alto
  // en dvh se queda con el tamaño de ANTES del teclado y el chat termina
  // "cortado" o con un hueco flotante abajo. window.visualViewport SÍ
  // refleja el alto real visible; recalculamos cada vez que cambia.
  const contenedorRef = useRef<HTMLDivElement>(null)
  const alturaVisible = useAlturaVisible()
  const [altura, setAltura] = useState<number | null>(null)

  useEffect(() => {
    if (!alturaVisible || !contenedorRef.current) return
    const top = contenedorRef.current.getBoundingClientRect().top
    setAltura(Math.max(360, alturaVisible - top - 16))
  }, [alturaVisible])

  return (
    <div
      ref={contenedorRef}
      className="flex min-h-[360px] rounded-[2rem] overflow-hidden border border-white/10 bg-white/[0.02]"
      style={{ height: altura != null ? `${altura}px` : 'calc(100dvh - 14rem)' }}
    >
      {/* ── Lista de conversaciones ── */}
      <div className={`${verHilo ? 'hidden' : 'flex'} md:flex w-full md:w-[340px] shrink-0 flex-col border-r border-white/10 bg-black/20`}>
        <div className="px-5 py-4 border-b border-white/10 shrink-0">
          <h3 className="font-display text-lg font-black text-white uppercase tracking-tight">Chats</h3>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto">
          {cargando ? (
            <div className="flex justify-center py-10"><Spinner /></div>
          ) : canalesOrdenados.length === 0 ? (
            <p className="text-center text-sm text-white/40 px-6 py-10">Aún no tienes conversaciones.</p>
          ) : canalesOrdenados.map((c: CanalItem) => (
            <ChatListRow
              key={c.id}
              canal={c}
              yoId={yoId}
              seleccionada={c.id === activoId}
              onAbrir={() => abrir(c.id)}
              onUltimoMensaje={(ts) => setTiempos(prev => prev[c.id] === ts ? prev : { ...prev, [c.id]: ts })}
            />
          ))}
        </div>
      </div>

      {/* ── Hilo activo ── */}
      <div className={`${verHilo ? 'flex' : 'hidden'} md:flex flex-1 flex-col min-w-0 min-h-0`}>
        {!activo ? (
          <div className="flex-1 flex items-center justify-center px-6">
            <p className="text-sm text-white/40 text-center">
              {cargando ? '' : sinCanales}
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 px-5 py-4 border-b border-white/10 shrink-0">
              <button
                onClick={() => setVerHilo(false)}
                aria-label="Volver a la lista"
                className="md:hidden w-9 h-9 -ml-1 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/5 transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[20px]">arrow_back</span>
              </button>
              <Avatar url={activo.avatarUrl} icon={activo.icon} size="sm" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">{activo.titulo}</p>
                <p className="text-[10px] text-white/40 truncate">{activo.subtitulo}</p>
              </div>
            </div>

            <div className="flex-1 min-h-0 px-5 pb-5">
              <Conversacion
                mensajes={mensajes}
                yoId={yoId}
                onEnviar={(texto) => onEnviar(activo.id, texto)}
                placeholder={activo.placeholder}
                vacio={activo.vacio}
                alto="flex-1 min-h-0"
                className="h-full"
                soloLectura={activo.soloLectura}
                avisoSoloLectura={activo.avisoSoloLectura}
              />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function ChatListRow({ canal, yoId, seleccionada, onAbrir, onUltimoMensaje }: {
  canal: CanalItem
  yoId: string
  seleccionada: boolean
  onAbrir: () => void
  onUltimoMensaje: (ts: number) => void
}) {
  const ultimo = useUltimoMensaje(canal.id)
  
  useEffect(() => {
    if (ultimo) {
      onUltimoMensaje(ultimo.ts)
    }
  }, [ultimo?.ts, onUltimoMensaje])

  const preview = ultimo
    ? `${ultimo.autorId === yoId ? 'Tú: ' : ''}${ultimo.texto}`
    : canal.subtitulo

  return (
    <button
      onClick={onAbrir}
      aria-pressed={seleccionada}
      className={`w-full flex items-center gap-3 px-5 py-4 text-left border-b border-white/5 transition-colors ${
        seleccionada ? 'bg-[rgba(230,255,0,0.08)]' : 'hover:bg-white/[0.03]'
      }`}
    >
      <Avatar url={canal.avatarUrl} icon={canal.icon} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-white truncate">{canal.titulo}</p>
        <p className="text-[11px] text-white/40 truncate">{preview}</p>
      </div>
      {ultimo && (
        <span className="text-[9px] text-white/30 shrink-0 self-start pt-0.5">{cuando(ultimo.ts)}</span>
      )}
    </button>
  )
}

function Avatar({ url, icon, size = 'md' }: { url?: string | null; icon: string; size?: 'sm' | 'md' }) {
  const dim = size === 'sm' ? 'w-9 h-9' : 'w-11 h-11'
  return (
    <span className={`relative ${dim} rounded-full bg-white/10 overflow-hidden flex items-center justify-center shrink-0`}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="absolute inset-0 w-full h-full object-cover" />
      ) : (
        <span className="material-symbols-outlined text-[18px] text-white/60">{icon}</span>
      )}
    </span>
  )
}
