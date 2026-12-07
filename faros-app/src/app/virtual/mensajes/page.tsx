'use client'

// ============================================================
// FAROS — Zona Virtual · Mensajes
// Dos modalidades, nada más:
//   · Chat privado: 1 a 1 entre el alumno y su entrenador (canal dm:
//     que ya usa el chat presencial, con sus mismas reglas).
//   · Aula Virtual: canal general de anuncios para todos los alumnos virtuales.
//     Para el alumno es SOLO LECTURA (la UI oculta el campo de texto y
//     firestore.rules niega la escritura); escriben admin y profesores.
// ============================================================

import { useEffect, useMemo, useState } from 'react'
import { ChatShell, type CanalItem } from '@/components/shared/ChatShell'
import { VirtualPage } from '@/components/virtual/VirtualPage'
import { EncabezadoPagina, Icono, Reveal } from '@/components/virtual/ui'
import { useAuth } from '@/contexts/AuthContext'
import { useCoach } from '@/hooks/useVirtual'
import { MOCK_MODE } from '@/lib/firebase'
import { canalPrivado, enviarMensaje } from '@/lib/mensajes'
import { CANAL_AULA_VIRTUAL } from '@/lib/virtual/tipos'
import type { ProfesorAutenticado } from '@/lib/types'

export default function MensajesVirtualPage() {
  return (
    <VirtualPage title="Mensajes">
      <Mensajes />
    </VirtualPage>
  )
}

function Mensajes() {
  const { user } = useAuth()
  const { coach, cargando, error: errorCoach } = useCoach(user?.uid)
  const [foto, setFoto] = useState<string | null>(null)

  // La foto del entrenador es opcional: si la API no responde, el chat sigue con su ícono.
  useEffect(() => {
    if (!coach || MOCK_MODE) return
    let activo = true
    ;(async () => {
      const { getAuth } = await import('firebase/auth')
      const token = await getAuth().currentUser?.getIdToken()
      if (!token) return
      const res = await fetch('/api/profesores/publico', { headers: { Authorization: `Bearer ${token}` } })
      const data = await res.json().catch(() => ({}))
      const p = ((data.profesores ?? []) as ProfesorAutenticado[]).find((x) => x.uid === coach.profesorId)
      if (activo) setFoto(p?.foto_perfil ?? null)
    })().catch(() => {})
    return () => { activo = false }
  }, [coach])

  const canales: CanalItem[] = useMemo(() => {
    const lista: CanalItem[] = [{
      id: CANAL_AULA_VIRTUAL,
      titulo: 'Aula Virtual',
      subtitulo: 'Anuncios generales',
      icon: 'campaign',
      vacio: 'Aún no hay anuncios.',
      placeholder: '',
      soloLectura: true,
      avisoSoloLectura: 'Canal de anuncios: solo profesores y administradores pueden escribir.',
    }]
    if (coach && user) {
      lista.push({
        id: canalPrivado(coach.profesorId, user.uid),
        titulo: coach.nombre,
        subtitulo: 'Chat privado con tu entrenador',
        icon: 'person',
        vacio: `Empieza la conversación con ${coach.nombre}.`,
        placeholder: `Escríbele a ${coach.nombre.split(' ')[0]}…`,
        avatarUrl: foto,
      })
    }
    return lista
  }, [coach, user, foto])

  async function enviar(canalId: string, texto: string) {
    if (!user || canalId === CANAL_AULA_VIRTUAL) return
    await enviarMensaje(canalId, user.uid, user.nombres.split(' ')[0], 'alumno', texto, user.foto_perfil)
  }

  return (
    <div className="space-y-6">
      <Reveal>
        <EncabezadoPagina eyebrow="Comunidad" titulo="Mensajes" />
      </Reveal>

      <Reveal delay={0.1}>
        <ChatShell
          canales={canales}
          yoId={user?.uid ?? ''}
          cargando={cargando}
          onEnviar={enviar}
          sinCanales="Elige una conversación."
        />
      </Reveal>

      {!cargando && !coach && (
        <p className="text-[13px] text-[var(--color-on-surface-variant)]/70 flex items-start gap-2">
          <Icono nombre="info" className="text-[18px] shrink-0" />
          {errorCoach
            ? 'No pudimos cargar a tu entrenador. Revisa tu conexión y recarga la página para escribirle.'
            : 'Aún no tienes un entrenador asignado. En cuanto se apruebe tu pago podrás escribirle aquí.'}
        </p>
      )}
    </div>
  )
}
