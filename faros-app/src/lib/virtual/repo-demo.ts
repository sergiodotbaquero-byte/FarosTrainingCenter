// ============================================================
// FAROS — Zona Virtual · Repositorio demo
// SOLO desarrollo sin credenciales de Firebase (MOCK_MODE) — ver
// datos.ts. Permite ver y probar todo el módulo sin proyecto Firebase.
//
// El plan de entrenamiento NO se guarda: se calcula a partir de la
// fecha (patrón semanal + ciclo de 4 semanas con una de descarga), así
// siempre hay una sesión "hoy" y datos en todo el trimestre sin importar
// cuándo se abra la demo. En localStorage solo viven los CAMBIOS
// (entrenamientos editados/completados/borrados) y las listas de
// tiempos y recursos, sembradas la primera vez.
//
// Datos de ejemplo: nombres, marcas y enlaces son inventados.
// ============================================================

import { entrenamientoId, type RepoVirtual } from './repo'
import { PRUEBAS } from './pruebas'
import { tareasDelDia } from './carga'
import { desdeIso, diaSemanaLunes, diferenciaDias, hoyIso, sumarDias } from './fechas'
import type {
  AlumnoVirtual, EntrenamientoVirtual, NivelCarga, RecursoVirtual, TiempoVirtual, TipoDia,
} from './tipos'

const CLAVE = 'faros-virtual-demo-v1'
const LATENCIA_MS = 150   // lo justo para que se vean los estados de carga

export const COACH_DEMO = { profesorId: 'mock-2', nombre: 'Ana Torres' }
export const ALUMNO_DEMO_ID = 'mock-5'

export const ALUMNOS_DEMO: AlumnoVirtual[] = [
  { uid: ALUMNO_DEMO_ID, nombre: 'Mateo Vargas', profesorId: COACH_DEMO.profesorId, nombreProfesor: COACH_DEMO.nombre },
  { uid: 'mock-6', nombre: 'Laura Pardo', profesorId: COACH_DEMO.profesorId, nombreProfesor: COACH_DEMO.nombre },
]

/** Pagó el Plan Virtual pero todavía no tiene profe: así se ve ese caso en el seguimiento del admin. */
const SIN_PROFE_DEMO = { uid: 'mock-7', nombre: 'Sara Gómez' }

const pausa = () => new Promise<void>((r) => setTimeout(r, LATENCIA_MS))

// ── Utilidades ──────────────────────────────────────────────

const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

/** PRNG determinista (mulberry32): mismas semillas → mismos rivales en cada recarga. */
function aleatorio(semilla: number) {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 17:00 en Colombia del día dado (22:00 UTC) — hora a la que "se completó" un entrenamiento demo. */
const marcaDelDia = (fecha: string) => {
  const { anio, mes, dia } = desdeIso(fecha)
  return Date.UTC(anio, mes - 1, dia, 22, 0)
}

// ── Plan base (calculado, no almacenado) ────────────────────

interface PlantillaDia {
  tipo: TipoDia
  titulo: string
  carga: NivelCarga
  metros: number
  lineas: string[]
  lugar?: string
  enlace?: string
  ejercicios?: string[]   // recursos incluidos de la biblioteca
}

/** Índice 0 = lunes … 6 = domingo. */
const SEMANA: PlantillaDia[] = [
  {
    tipo: 'entrenamiento', titulo: 'Base aeróbica', carga: 3, metros: 2400,
    lineas: [
      'Calentamiento: 400 m libre suave',
      'Técnica: 6x50 con aletas, foco en el agarre',
      'Serie principal: 5x400 libre a ritmo constante, 30 s de pausa',
      'Vuelta a la calma: 200 m espalda suave',
    ],
    ejercicios: ['incluido-brazada-crol'],
  },
  {
    tipo: 'entrenamiento', titulo: 'Series de velocidad', carga: 4, metros: 2600,
    lineas: [
      'Calentamiento: 600 m mixto',
      'Activación: 4x25 explosivos',
      'Serie principal: 10x100 libre a 1:35, salida cada 2:00',
      'Vuelta a la calma: 300 m suave',
    ],
    ejercicios: ['incluido-salida-poyete', 'incluido-viraje-voltereta'],
  },
  {
    tipo: 'clase_en_vivo', titulo: 'Clase en vivo · técnica', carga: 2, metros: 1800,
    lugar: 'En vivo · Google Meet', enlace: 'https://meet.google.com/',
    lineas: [
      'Conexión: entra a la sala 10 minutos antes',
      'Técnica: respiración bilateral y rotación de cadera',
      'Trabajo guiado: 8x50 con corrección en vivo',
      'Cierre: estiramientos de hombro y espalda',
    ],
    ejercicios: ['incluido-respiracion-bilateral'],
  },
  {
    tipo: 'entrenamiento', titulo: 'Umbral', carga: 4, metros: 2800,
    lineas: [
      'Calentamiento: 500 m libre + 4x50 progresivos',
      'Serie principal: 3x(4x200) libre al umbral, 20 s entre repeticiones',
      'Vuelta a la calma: 300 m mixto',
    ],
  },
  {
    tipo: 'entrenamiento', titulo: 'Pull y piernas', carga: 3, metros: 2200,
    lineas: [
      'Calentamiento: 400 m libre',
      'Pull: 6x200 con pullbuoy, respiración cada 3',
      'Piernas: 8x50 patada con tabla',
      'Vuelta a la calma: 200 m espalda',
    ],
    ejercicios: ['incluido-patada-aleteo'],
  },
  {
    tipo: 'entrenamiento', titulo: 'Fondo largo', carga: 5, metros: 3600,
    lineas: [
      'Calentamiento: 600 m libre suave',
      'Serie principal: 2x1500 libre continuo, sin parar',
      'Técnica: 4x50 de pecho para soltar',
      'Vuelta a la calma: 300 m espalda',
    ],
    ejercicios: ['incluido-brazada-pecho', 'incluido-patada-pecho'],
  },
  {
    tipo: 'descanso', titulo: 'Descanso activo', carga: 0, metros: 0,
    lineas: [
      'Movilidad: 15 min de hombros y cadera',
      'Caminata ligera o bicicleta suave: 30 min',
    ],
  },
]

const ANCLA_LUNES = '2026-01-05'   // inicio del ciclo de 4 semanas

// Lo que cuenta el alumno según qué tan duro le pareció el día (esfuerzo ≤ 4 = fácil).
const COMENTARIOS_DEMO = {
  facil: [
    'Hoy me sentí con mucha energía, podría haber ido más rápido.',
    'Salió suave; la respiración a los dos lados ya me sale más natural.',
  ],
  duro: [
    'Me costó la serie principal, pero la terminé completa.',
    'Me molestó un poco el hombro derecho al final.',
    'La patada con tabla todavía me cansa mucho.',
    'Bajé el ritmo en las últimas repeticiones.',
  ],
}
const DIAS_ATRAS = 75
const DIAS_ADELANTE = 120

function planBase(alumnoId: string, fecha: string, hoy: string): EntrenamientoVirtual | null {
  if (fecha < sumarDias(hoy, -DIAS_ATRAS) || fecha > sumarDias(hoy, DIAS_ADELANTE)) return null

  const dow = diaSemanaLunes(fecha)
  const p = SEMANA[dow]
  const fase = ((Math.floor(diferenciaDias(ANCLA_LUNES, fecha) / 7) % 4) + 4) % 4

  let carga = p.carga
  let metros = p.metros
  if (p.tipo !== 'descanso') {
    // Semana 4 del ciclo: descarga (menos carga y volumen). Semana 1: sábado más corto.
    if (fase === 3) { carga = Math.max(1, Math.min(carga, 3) - 1) as NivelCarga; metros = Math.round((metros * 0.7) / 100) * 100 }
    else if (fase === 0 && dow === 5) { carga = 4; metros = 3200 }
  }

  const completado = p.tipo !== 'descanso' && fecha < hoy && hash(alumnoId + fecha) % 100 < 86
  const ts = marcaDelDia(fecha)
  const ejercicios = p.ejercicios ?? []
  const h = hash(alumnoId + fecha + 'reporte')
  const reporta = completado && h % 100 < 70
  const esfuerzo = reporta ? Math.min(10, carga * 2 - 1 + (h % 3)) : null
  const frases = esfuerzo != null && esfuerzo <= 4 ? COMENTARIOS_DEMO.facil : COMENTARIOS_DEMO.duro
  return {
    id: entrenamientoId(alumnoId, fecha),
    alumnoId,
    profesorId: COACH_DEMO.profesorId,
    fecha,
    tipo: p.tipo,
    titulo: p.titulo,
    descripcion: p.lineas.join('\n'),
    carga,
    duracionMin: metros > 0 ? Math.round(metros / 45) : 45,
    distanciaM: metros > 0 ? metros : null,
    lugar: p.lugar ?? 'Tu piscina habitual',
    enlace: p.enlace ?? null,
    ejercicios,
    hechas: completado ? tareasDelDia({ descripcion: p.lineas.join('\n'), ejercicios }) : [],
    completado,
    completadoEn: completado ? ts : null,
    esfuerzo,
    comentario: reporta && h % 5 === 0 ? frases[Math.floor(h / 5) % frases.length] : null,
    creadoEn: ts,
    actualizadoEn: ts,
  }
}

// ── Estado persistido ───────────────────────────────────────

interface EstadoDemo {
  /** Cambios sobre el plan base: objeto = creado/editado/completado, null = borrado. */
  entrenamientos: Record<string, EntrenamientoVirtual | null>
  tiempos: TiempoVirtual[]
  recursos: RecursoVirtual[]
}

let memoria: EstadoDemo | null = null

function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(memoria)) } catch { /* modo privado / sin cuota */ }
}

function estado(): EstadoDemo {
  if (memoria) return memoria
  try {
    const crudo = localStorage.getItem(CLAVE)
    if (crudo) {
      memoria = JSON.parse(crudo) as EstadoDemo
      return memoria
    }
  } catch { /* JSON corrupto: se resiembra */ }
  memoria = { entrenamientos: {}, tiempos: sembrarTiempos(hoyIso()), recursos: sembrarRecursos() }
  guardar()
  return memoria
}

function entrenamientosEnRango(alumnoId: string, desde: string, hasta: string): EntrenamientoVirtual[] {
  const est = estado()
  const hoy = hoyIso()
  const tope = diferenciaDias(desde, hasta) > 400 ? sumarDias(desde, 400) : hasta
  const lista: EntrenamientoVirtual[] = []
  for (let f = desde; f <= tope; f = sumarDias(f, 1)) {
    const cambio = est.entrenamientos[entrenamientoId(alumnoId, f)]
    const e = cambio === undefined ? planBase(alumnoId, f, hoy) : cambio
    // Los cambios guardados antes de las tareas no traen sus campos.
    if (e) lista.push({ ...e, ejercicios: e.ejercicios ?? [], hechas: e.hechas ?? [], esfuerzo: e.esfuerzo ?? null, comentario: e.comentario ?? null })
  }
  return lista
}

// ── Semillas: tiempos y recursos ────────────────────────────

/** Marca típica (centésimas) de un nadador de club por prueba — base para inventar rivales. */
const BASE_CS: Record<string, number> = {
  'libre-50': 3000, 'libre-100': 6700, 'libre-200': 14800, 'libre-400': 31500, 'libre-800': 66500, 'libre-1500': 126000,
  'libre_larga-2000': 170000, 'libre_larga-3000': 262000, 'libre_larga-5000': 450000,
  'espalda-50': 3500, 'espalda-100': 7500, 'espalda-200': 16500,
  'pecho-50': 3900, 'pecho-100': 8500, 'pecho-200': 18500,
  'mariposa-50': 3300, 'mariposa-100': 7300, 'mariposa-200': 16500,
  'combinado-200': 16200, 'combinado-400': 35500,
}

const RIVALES = ['Camila R.', 'Santiago P.', 'Valentina G.', 'Julián M.', 'Daniela O.', 'Andrés C.', 'Sofía L.', 'Felipe T.']

function sembrarTiempos(hoy: string): TiempoVirtual[] {
  const lista: TiempoVirtual[] = []

  // El alumno demo: varias marcas por prueba, mejorando con el tiempo.
  const mias: [string, number, number, boolean][] = [
    // [prueba, centésimas, días atrás, público]
    ['libre-50', 3480, 260, true], ['libre-50', 3410, 170, true], ['libre-50', 3345, 90, true], ['libre-50', 3290, 21, true],
    ['libre-100', 7650, 250, true], ['libre-100', 7520, 140, true], ['libre-100', 7390, 60, true],
    ['libre-200', 16890, 120, true], ['libre-200', 16410, 35, true],
    ['libre-400', 35650, 100, false], ['libre-400', 34820, 28, false],
    ['espalda-50', 4020, 150, true], ['espalda-50', 3940, 40, true],
    ['espalda-100', 8710, 45, true],
    ['pecho-50', 4380, 130, true], ['pecho-50', 4310, 30, true],
    ['mariposa-50', 3790, 70, true],
    ['combinado-200', 18620, 55, true],
  ]
  mias.forEach(([prueba, tiempoCs, atras, publico], i) => {
    const fecha = sumarDias(hoy, -atras)
    lista.push({
      id: `demo-m${i}`, alumnoId: ALUMNO_DEMO_ID, nombreAlumno: 'Mateo V.', prueba, tiempoCs, fecha,
      publico, nota: null, creadoEn: marcaDelDia(fecha),
    })
  })

  // Rivales: cada uno publica ~70 % de las pruebas, con tiempos entre 3 % y 41 % sobre la base.
  for (const prueba of PRUEBAS) {
    RIVALES.forEach((nombre, i) => {
      const rnd = aleatorio(hash(`${prueba.clave}#${i}`))
      if (rnd() > 0.72) return
      const fecha = sumarDias(hoy, -(5 + Math.floor(rnd() * 220)))
      lista.push({
        id: `demo-r${i}-${prueba.clave}`, alumnoId: `demo-rival-${i}`, nombreAlumno: nombre, prueba: prueba.clave,
        tiempoCs: Math.round(BASE_CS[prueba.clave] * (1.03 + rnd() * 0.38)), fecha,
        publico: true, nota: null, creadoEn: marcaDelDia(fecha),
      })
    })
  }
  return lista
}

function sembrarRecursos(): RecursoVirtual[] {
  const busqueda = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
  const ahora = Date.now()
  const base: Omit<RecursoVirtual, 'id' | 'creadoEn' | 'actualizadoEn'>[] = [
    { titulo: 'Técnica de crol: agarre y tirón', descripcion: 'Búsqueda de videos sobre la fase subacuática de la brazada. Enlace externo de ejemplo.', categoria: 'libre', nivel: 'basico', tipo: 'enlace', url: busqueda('técnica de crol agarre y tirón natación'), animacionId: null, creadoPor: COACH_DEMO.profesorId },
    { titulo: 'Viraje de espalda paso a paso', descripcion: 'Búsqueda de videos sobre el viraje de espalda. Enlace externo de ejemplo.', categoria: 'espalda', nivel: 'intermedio', tipo: 'enlace', url: busqueda('viraje de espalda natación técnica'), animacionId: null, creadoPor: COACH_DEMO.profesorId },
    { titulo: 'Patada de pecho', descripcion: 'Búsqueda de videos sobre la patada de rana. Enlace externo de ejemplo.', categoria: 'pecho', nivel: 'basico', tipo: 'enlace', url: busqueda('patada de pecho natación técnica'), animacionId: null, creadoPor: COACH_DEMO.profesorId },
    { titulo: 'Mariposa: ondulación del cuerpo', descripcion: 'Búsqueda de videos sobre la ondulación en mariposa. Enlace externo de ejemplo.', categoria: 'mariposa', nivel: 'avanzado', tipo: 'enlace', url: busqueda('ondulación mariposa natación técnica'), animacionId: null, creadoPor: COACH_DEMO.profesorId },
    { titulo: 'Movilidad de hombros para nadadores', descripcion: 'Rutina de movilidad previa al agua. Enlace externo de ejemplo.', categoria: 'movilidad', nivel: 'basico', tipo: 'enlace', url: busqueda('movilidad de hombros para nadadores'), animacionId: null, creadoPor: COACH_DEMO.profesorId },
  ]
  return base.map((r, i) => ({ ...r, id: `demo-rec${i}`, creadoEn: ahora - i * 3_600_000, actualizadoEn: ahora - i * 3_600_000 }))
}

// ── Repositorio ─────────────────────────────────────────────

export const repoDemo: RepoVirtual = {
  async getEntrenamientosAlumno(alumnoId, desde, hasta) {
    await pausa()
    return entrenamientosEnRango(alumnoId, desde, hasta)
  },

  async getEntrenamientosProfesor(_profesorId, alumnoId, desde, hasta) {
    await pausa()
    return entrenamientosEnRango(alumnoId, desde, hasta)
  },

  async getEntrenamientosRango(desde, hasta) {
    await pausa()
    return ALUMNOS_DEMO.flatMap((a) => entrenamientosEnRango(a.uid, desde, hasta))
  },

  async guardarEntrenamiento(datos) {
    await pausa()
    const est = estado()
    const id = entrenamientoId(datos.alumnoId, datos.fecha)
    const previo = est.entrenamientos[id] === undefined
      ? planBase(datos.alumnoId, datos.fecha, hoyIso())
      : est.entrenamientos[id]
    const ahora = Date.now()
    const nuevo: EntrenamientoVirtual = {
      ...datos,
      id,
      hechas: previo?.hechas ?? [],
      completado: previo?.completado ?? false,
      completadoEn: previo?.completadoEn ?? null,
      esfuerzo: previo?.esfuerzo ?? null,
      comentario: previo?.comentario ?? null,
      creadoEn: previo?.creadoEn ?? ahora,
      actualizadoEn: ahora,
    }
    est.entrenamientos[id] = nuevo
    guardar()
    return nuevo
  },

  async eliminarEntrenamiento(alumnoId, fecha) {
    await pausa()
    estado().entrenamientos[entrenamientoId(alumnoId, fecha)] = null
    guardar()
  },

  async actualizarProgreso(alumnoId, fecha, cambios) {
    await pausa()
    const [actual] = entrenamientosEnRango(alumnoId, fecha, fecha)
    if (!actual) return
    estado().entrenamientos[entrenamientoId(alumnoId, fecha)] = { ...actual, ...cambios }
    guardar()
  },

  async getTiemposAlumno(alumnoId) {
    await pausa()
    return estado().tiempos
      .filter((t) => t.alumnoId === alumnoId)
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creadoEn - a.creadoEn)
  },

  async getTiemposPublicos(prueba) {
    await pausa()
    return estado().tiempos.filter((t) => t.publico && t.prueba === prueba)
  },

  async agregarTiempo(datos) {
    await pausa()
    const nuevo: TiempoVirtual = { ...datos, id: `demo-t${Date.now()}${Math.floor(Math.random() * 1000)}`, creadoEn: Date.now() }
    estado().tiempos.push(nuevo)
    guardar()
    return nuevo
  },

  async actualizarTiempo(id, cambios) {
    await pausa()
    const t = estado().tiempos.find((x) => x.id === id)
    if (!t) return
    if (cambios.publico !== undefined) t.publico = cambios.publico
    if (cambios.nota !== undefined) t.nota = cambios.nota
    guardar()
  },

  async eliminarTiempo(id) {
    await pausa()
    const est = estado()
    est.tiempos = est.tiempos.filter((t) => t.id !== id)
    guardar()
  },

  async getRecursos() {
    await pausa()
    return [...estado().recursos].sort((a, b) => b.creadoEn - a.creadoEn)
  },

  async guardarRecurso(id, datos, creadoPor) {
    await pausa()
    const est = estado()
    const ahora = Date.now()
    const contenido = {
      titulo: datos.titulo.trim(),
      descripcion: datos.descripcion.trim(),
      categoria: datos.categoria,
      nivel: datos.nivel,
      tipo: datos.tipo,
      url: datos.tipo === 'enlace' ? datos.url : null,
      animacionId: datos.tipo === 'animacion' ? datos.animacionId : null,
    }
    const existente = id ? est.recursos.find((r) => r.id === id) : undefined
    if (existente) Object.assign(existente, contenido, { actualizadoEn: ahora })
    else est.recursos.push({ ...contenido, id: `demo-rec${ahora}`, creadoPor, creadoEn: ahora, actualizadoEn: ahora })
    guardar()
  },

  async eliminarRecurso(id) {
    await pausa()
    const est = estado()
    est.recursos = est.recursos.filter((r) => r.id !== id)
    guardar()
  },

  async getCoachDeAlumno() {
    await pausa()
    return { ...COACH_DEMO }
  },

  async getAlumnosVirtuales(profesorId) {
    await pausa()
    return ALUMNOS_DEMO.filter((a) => profesorId === null || a.profesorId === profesorId)
  },

  async getAccesosVirtuales() {
    await pausa()
    const dia = 86_400_000
    return [...ALUMNOS_DEMO, SIN_PROFE_DEMO].map((a, i) => ({ uid: a.uid, nombre: a.nombre, hasta: Date.now() + (12 + i * 9) * dia }))
  },
}
