// ============================================================
// FAROS — Zona Virtual · Tipos (esquema Firestore)
// Módulo independiente del lado presencial: colecciones propias con
// prefijo `virtual_` y reglas propias (ver firestore.rules). Solo se
// apoya en `usuarios` (suscripción activa) y en `rutinas_virtuales`
// (para saber qué profesor tiene asignado cada alumno).
// ============================================================

// ── virtual_entrenamientos/{alumnoId}_{fecha} ───────────────
// Un entrenamiento por alumno y día. El profesor/admin escribe el
// contenido (series y ejercicios de la biblioteca); el alumno dueño SOLO
// su avance: qué hizo, si lo terminó, qué tan duro fue y un comentario
// para su profe (ver firestore.rules).

/** 0 = descanso · 1 recuperación · 2 suave · 3 moderada · 4 alta · 5 máxima */
export type NivelCarga = 0 | 1 | 2 | 3 | 4 | 5

export type TipoDia = 'entrenamiento' | 'clase_en_vivo' | 'descanso'

export interface EntrenamientoVirtual {
  id: string                  // `${alumnoId}_${fecha}` — impide dos planes el mismo día
  alumnoId: string
  profesorId: string
  fecha: string               // 'yyyy-MM-dd', día calendario en Colombia
  tipo: TipoDia
  titulo: string
  descripcion: string         // una serie por línea (ej. "Calentamiento: 400 m libre suave")
  carga: NivelCarga           // 0 solo cuando tipo === 'descanso'
  duracionMin: number | null
  distanciaM: number | null
  lugar: string | null        // piscina/sede o "En vivo · Meet": la ubicación de la clase
  enlace: string | null       // sala de la clase en vivo o video de apoyo
  ejercicios: string[]        // ids de la biblioteca que el profe asignó ese día (máx. MAX_EJERCICIOS_DIA)
  // Del alumno:
  hechas: string[]            // lo que ya marcó: `s<n>` = línea n de las series, `e:<id>` = un ejercicio
  completado: boolean         // todo hecho
  completadoEn: number | null
  esfuerzo: number | null     // 1–10, qué tan duro le pareció
  comentario: string | null   // nota para su profe
  creadoEn: number
  actualizadoEn: number
}

export const MAX_EJERCICIOS_DIA = 8

/** Lo único que el alumno puede cambiar de su entrenamiento. */
export type ProgresoEntrenamiento = Pick<
  EntrenamientoVirtual,
  'hechas' | 'completado' | 'completadoEn' | 'esfuerzo' | 'comentario'
>

/** Datos que escribe el profesor — el resto lo maneja el alumno o el sistema. */
export type EntrenamientoEditable = Pick<
  EntrenamientoVirtual,
  'alumnoId' | 'profesorId' | 'fecha' | 'tipo' | 'titulo' | 'descripcion' | 'carga'
  | 'duracionMin' | 'distanciaM' | 'lugar' | 'enlace' | 'ejercicios'
>

// ── virtual_tiempos/{id} ────────────────────────────────────
// Marcas personales autodeclaradas. `publico` decide si la marca entra
// al ranking; las privadas solo las lee su dueño.

export interface TiempoVirtual {
  id: string
  alumnoId: string
  nombreAlumno: string        // "Carlos M." — lo único del alumno que ve el ranking
  prueba: string              // clave de pruebas.ts, ej. 'libre-50'
  tiempoCs: number            // centésimas de segundo
  fecha: string               // cuándo se logró (yyyy-MM-dd)
  publico: boolean
  nota: string | null
  creadoEn: number
}

export type TiempoNuevo = Pick<TiempoVirtual, 'alumnoId' | 'nombreAlumno' | 'prueba' | 'tiempoCs' | 'fecha' | 'publico' | 'nota'>

// ── virtual_recursos/{id} ───────────────────────────────────
// Biblioteca de ejercicios. Un recurso es un enlace externo (YouTube,
// Vimeo, cualquier URL) o una animación nativa incluida en la app.

export type CategoriaRecurso =
  | 'libre' | 'espalda' | 'pecho' | 'mariposa' | 'combinado'
  | 'tecnica' | 'respiracion' | 'fuerza' | 'movilidad'

export type NivelRecurso = 'basico' | 'intermedio' | 'avanzado'
export type TipoRecurso = 'enlace' | 'animacion'
export type AnimacionId =
  | 'brazada-crol' | 'patada-aleteo' | 'respiracion-bilateral'
  | 'brazada-espalda' | 'patada-espalda'
  | 'brazada-pecho' | 'patada-pecho'
  | 'brazada-mariposa' | 'patada-mariposa'
  | 'salida-poyete' | 'salida-espalda' | 'viraje-voltereta' | 'viraje-abierto'

export interface RecursoVirtual {
  id: string
  titulo: string
  descripcion: string
  categoria: CategoriaRecurso
  nivel: NivelRecurso
  tipo: TipoRecurso
  url: string | null                 // solo tipo 'enlace'
  animacionId: AnimacionId | null    // solo tipo 'animacion'
  creadoPor: string | null
  creadoEn: number
  actualizadoEn: number
  /** Viene del catálogo incluido en la app: no se edita ni se borra. */
  incluido?: boolean
}

export type RecursoEditable = Pick<
  RecursoVirtual,
  'titulo' | 'descripcion' | 'categoria' | 'nivel' | 'tipo' | 'url' | 'animacionId'
>

// ── Varios ───────────────────────────────────────────────────

/**
 * Alumno con Plan Virtual y el profesor que lo tiene asignado — para el selector
 * del planificador. `profesorId` viaja porque cada entrenamiento se guarda con el
 * profesor DE ESE ALUMNO (así lo lee su profesor aunque lo haya escrito un admin).
 */
export interface AlumnoVirtual {
  uid: string
  nombre: string
  profesorId: string
  nombreProfesor: string
}

/** Estudiante con Plan Virtual vigente (usuarios/{uid}.accesoVirtual): lo ve el admin en el seguimiento. */
export interface AccesoVirtual {
  uid: string
  nombre: string
  hasta: number
}

export interface CoachVirtual {
  profesorId: string
  nombre: string
}

/** Canal fijo del Aula Virtual: lectura para todos, escritura solo admin/profesor. */
export const CANAL_AULA_VIRTUAL = 'aula:virtual'
