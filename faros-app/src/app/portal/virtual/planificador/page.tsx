'use client'

// ============================================================
// FAROS — Zona Virtual · Planificador (profesor / admin)
// Asigna el entrenamiento y la nivel de carga de cada día de un alumno
// virtual. Lo que se guarda aquí es lo que el alumno ve como "plan de
// clase de hoy", como color en su cronograma de 3 meses y como punto en
// su gráfica de carga. El profesor solo ve a los alumnos que tiene
// asignados; el admin, a todos. `?alumno=<uid>&fecha=<yyyy-MM-dd>` abre
// directo ese alumno y ese día (desde el seguimiento).
// ============================================================

import { useCallback, useEffect, useState } from 'react'
import { Card } from '@/components/ui'
import { useRoleGuard } from '@/hooks/useRoleGuard'
import { GuardedShell } from '@/components/layout/AppShell'
import { BarraStaff } from '@/components/virtual/staff/BarraStaff'
import { useRecursos } from '@/hooks/useVirtual'
import { EditorEntrenamiento } from '@/components/virtual/staff/EditorEntrenamiento'
import { CalendarioCarga, LeyendaCarga } from '@/components/virtual/dashboard/CalendarioCarga'
import { CampoSelect, Chip, EncabezadoPagina, EstadoVacio, Icono, Reveal, RELLENO } from '@/components/virtual/ui'
import {
  eliminarEntrenamiento, getAlumnosVirtuales, getEntrenamientosAlumno, getEntrenamientosProfesor, guardarEntrenamiento,
} from '@/lib/virtual/datos'
import { indexarPorFecha, type MapaEntrenamientos } from '@/lib/virtual/carga'
import { MESES, hoyIso, mesDe, rangoDeMeses, sumarDias, sumarMeses, type MesRef } from '@/lib/virtual/fechas'
import type { Usuario } from '@/lib/types'
import type { AlumnoVirtual, EntrenamientoEditable } from '@/lib/virtual/tipos'

export default function PlanificadorPage() {
  const { authorized, loading, user } = useRoleGuard(['profesor', 'admin'])
  return (
    <GuardedShell authorized={authorized} loading={loading} title="Zona Virtual">
      {user && <Planificador user={user} />}
    </GuardedShell>
  )
}

function Planificador({ user }: { user: Usuario }) {
  const esAdmin = user.rol === 'admin'
  const hoy = hoyIso()

  const [alumnos, setAlumnos] = useState<AlumnoVirtual[] | null>(null)
  const [alumnoId, setAlumnoId] = useState('')
  const [mes, setMes] = useState<MesRef>(() => mesDe(hoyIso()))
  const [mapa, setMapa] = useState<MapaEntrenamientos>(() => new Map())
  const [cargandoMes, setCargandoMes] = useState(false)
  const [errorMes, setErrorMes] = useState<string | null>(null)
  const [seleccion, setSeleccion] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const { recursos } = useRecursos()

  useEffect(() => {
    let activo = true
    getAlumnosVirtuales(esAdmin ? null : user.uid)
      .then((lista) => {
        if (!activo) return
        setAlumnos(lista)
        const pedido = new URLSearchParams(window.location.search)
        const elegido = lista.find((a) => a.uid === pedido.get('alumno')) ?? lista[0]
        if (elegido) setAlumnoId(elegido.uid)
        const fecha = pedido.get('fecha')
        if (elegido?.uid === pedido.get('alumno') && fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
          setMes(mesDe(fecha))
          setSeleccion(fecha)
        }
      })
      .catch((e) => { console.error(e); if (activo) setAlumnos([]) })
    return () => { activo = false }
  }, [esAdmin, user.uid])

  const alumno = alumnos?.find((a) => a.uid === alumnoId) ?? null
  const { desde, hasta } = rangoDeMeses([mes])

  const cargarMes = useCallback(async () => {
    if (!alumno) return
    setCargandoMes(true)
    try {
      // Las reglas exigen que el profesor filtre por su propio uid; el admin lee por alumno.
      const lista = esAdmin
        ? await getEntrenamientosAlumno(alumno.uid, desde, hasta)
        : await getEntrenamientosProfesor(user.uid, alumno.uid, desde, hasta)
      setMapa(indexarPorFecha(lista))
      setErrorMes(null)
    } catch (e) {
      console.error(e)
      setErrorMes('No se pudo cargar el mes de este alumno.')
    } finally {
      setCargandoMes(false)
    }
  }, [alumno, esAdmin, user.uid, desde, hasta])

  useEffect(() => { cargarMes() }, [cargarMes])

  async function guardar(datos: EntrenamientoEditable, semanasMas: number) {
    try {
      // Una escritura por semana, en orden: si una falla, las anteriores ya quedaron y se ven al recargar.
      for (let k = 0; k <= semanasMas; k++) {
        await guardarEntrenamiento({ ...datos, fecha: sumarDias(datos.fecha, 7 * k) })
      }
      setAviso(semanasMas > 0 ? `Plan guardado y repetido en ${semanasMas} ${semanasMas === 1 ? 'semana más' : 'semanas más'}.` : 'Plan guardado.')
    } finally {
      await cargarMes()
    }
  }

  async function borrar() {
    if (!alumno || !seleccion) return
    await eliminarEntrenamiento(alumno.uid, seleccion)
    setAviso('Día borrado.')
    await cargarMes()
  }

  const existente = seleccion ? mapa.get(seleccion) ?? null : null

  return (
    <div className="space-y-6">
      <Reveal><EncabezadoPagina eyebrow="Zona Virtual" titulo="Planificador" /></Reveal>
      <Reveal delay={0.05}><BarraStaff /></Reveal>

      {alumnos === null ? (
        <div className="flex justify-center py-16" role="status" aria-label="Cargando alumnos">
          <span className="inline-block w-8 h-8 rounded-full border-[3px] border-white/15 border-t-[var(--color-primary-fixed)] animate-spin" />
        </div>
      ) : alumnos.length === 0 ? (
        <Reveal delay={0.1}>
          <Card>
            <EstadoVacio
              icono="groups"
              titulo="Aún no tienes alumnos con Plan Virtual"
              texto="Cuando se apruebe el pago de un Plan Virtual y te elijan como entrenador, el alumno aparecerá aquí para que le asignes su entrenamiento."
            />
          </Card>
        </Reveal>
      ) : (
        <>
          {/* Filtros: alumno y mes, en una fila encima del calendario */}
          <Reveal delay={0.1}>
            <div className="flex flex-wrap items-end gap-4">
              <div className="w-full sm:w-72">
                <CampoSelect label="Alumno" value={alumnoId} onChange={(v) => { setAlumnoId(v); setSeleccion(null); setAviso(null) }}>
                  {alumnos.map((a) => <option key={a.uid} value={a.uid}>{a.nombre}</option>)}
                </CampoSelect>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => { setMes(sumarMeses(mes, -1)); setSeleccion(null) }} aria-label="Mes anterior" className="w-10 h-10 rounded-full border border-white/15 bg-white/[0.04] flex items-center justify-center text-white/70 hover:text-white hover:border-white/30 active:scale-[0.94] transition-[color,border-color,transform]">
                  <Icono nombre="chevron_left" className="text-[22px]" />
                </button>
                <span className="label-caps text-[11px] text-white min-w-[150px] text-center" aria-live="polite">{MESES[mes.mes - 1]} {mes.anio}</span>
                <button type="button" onClick={() => { setMes(sumarMeses(mes, 1)); setSeleccion(null) }} aria-label="Mes siguiente" className="w-10 h-10 rounded-full border border-white/15 bg-white/[0.04] flex items-center justify-center text-white/70 hover:text-white hover:border-white/30 active:scale-[0.94] transition-[color,border-color,transform]">
                  <Icono nombre="chevron_right" className="text-[22px]" />
                </button>
                <Chip activo={false} onClick={() => { setMes(mesDe(hoy)); setSeleccion(null) }}>Hoy</Chip>
              </div>
            </div>
          </Reveal>

          {aviso && (
            <p className="text-[13px] text-[var(--color-success-emerald)] flex items-center gap-2" role="status">
              <Icono nombre="check_circle" className="text-[18px]" />{aviso}
            </p>
          )}
          {errorMes && <p className="text-[13px] text-[var(--color-danger-crimson)]" role="alert">{errorMes}</p>}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <Reveal delay={0.15} className="lg:col-span-7">
              <Card padding="lg" className={RELLENO}>
                <CalendarioCarga
                  meses={[mes]}
                  mapa={mapa}
                  hoy={hoy}
                  seleccion={seleccion}
                  onSeleccionar={(iso) => { setSeleccion(iso); setAviso(null) }}
                  refrescando={cargandoMes}
                  unaColumna
                />
                <LeyendaCarga />
              </Card>
            </Reveal>

            <Reveal delay={0.2} className="lg:col-span-5 lg:sticky lg:top-28">
              <Card padding="lg" className={RELLENO}>
                {alumno && seleccion ? (
                  <EditorEntrenamiento
                    key={`${alumno.uid}-${seleccion}-${existente?.actualizadoEn ?? 0}`}
                    alumno={alumno}
                    fecha={seleccion}
                    existente={existente}
                    recursos={recursos}
                    onGuardar={guardar}
                    onEliminar={borrar}
                  />
                ) : (
                  <EstadoVacio
                    icono="touch_app"
                    titulo="Elige un día"
                    texto="Toca un día del calendario para asignarle el entrenamiento y su nivel de carga, o para editar el que ya tiene."
                  />
                )}
              </Card>
            </Reveal>
          </div>
        </>
      )}
    </div>
  )
}
