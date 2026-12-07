// ============================================================
// POST /api/virtual/reporte   body: { fecha: 'yyyy-MM-dd' }
// Le avisa al profe en la campana cuando su alumno virtual termina el día
// o le cuenta cómo le fue. Lo hace el servidor porque las reglas no dejan
// que un alumno escriba avisos para otro usuario. El texto sale del
// entrenamiento guardado, no del cliente, y solo del día de quien llama
// (el id del doc lleva su uid). Un aviso por alumno y día (id fijo): si
// vuelve a reportar se reescribe y queda otra vez sin leer.
// La llama useEntrenamientos después de guardar el avance.
// ============================================================

import { NextRequest, NextResponse } from 'next/server'
import { getAdminAuth, getAdminDb } from '@/lib/admin'
import { rateLimit, clientIp } from '@/lib/ratelimit'
import { log } from '@/lib/logger'
import { notifPayload } from '@/lib/notificaciones'
import { etiquetaDia } from '@/lib/virtual/fechas'
import { avisoReporte } from '@/lib/virtual/seguimiento'
import type { EntrenamientoVirtual } from '@/lib/virtual/tipos'
import type { Usuario } from '@/lib/types'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const ip = clientIp(req)
  const limited = rateLimit(req, 'virtual:reporte', { max: 20, windowMs: 60_000 })
  if (limited) {
    log.warn({ scope: 'virtual', event: 'rate_limited', ip })
    return limited
  }

  try {
    const token = req.headers.get('authorization')?.replace('Bearer ', '')
    if (!token) return NextResponse.json({ error: 'Sin autorización' }, { status: 401 })
    const { uid } = await getAdminAuth().verifyIdToken(token)

    const body = await req.json().catch(() => null) as { fecha?: unknown } | null
    const fecha = body?.fecha
    if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      return NextResponse.json({ error: 'Fecha inválida' }, { status: 400 })
    }

    const db = getAdminDb()
    const snap = await db.collection('virtual_entrenamientos').doc(`${uid}_${fecha}`).get()
    if (!snap.exists) return NextResponse.json({ error: 'No hay entrenamiento ese día' }, { status: 404 })
    const e = snap.data() as EntrenamientoVirtual

    const alumno = (await db.collection('usuarios').doc(uid).get()).data() as Usuario | undefined
    const nombre = `${alumno?.nombres ?? ''} ${alumno?.apellidos ?? ''}`.trim() || 'Tu alumno'
    const aviso = avisoReporte(e, nombre, etiquetaDia(fecha))
    if (!aviso || !e.profesorId) return NextResponse.json({ ok: true, avisado: false })

    await db.collection('notificaciones').doc(`virtual_${uid}_${fecha}`).set(notifPayload({
      destinatarioId: e.profesorId,
      tipo: 'reporte_virtual',
      ...aviso,
      enlace: '/portal/virtual/alumnos',
      actorId: uid,
    }))
    log.info({ scope: 'virtual', event: 'reporte_avisado', ip, uid, profesorId: e.profesorId, fecha })
    return NextResponse.json({ ok: true, avisado: true })
  } catch (err: any) {
    if ((err?.code ?? '').startsWith('auth/')) {
      return NextResponse.json({ error: 'Token inválido o expirado' }, { status: 401 })
    }
    log.error({ scope: 'virtual', event: 'reporte_error', ip, err })
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 })
  }
}
