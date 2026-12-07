// ============================================================
// FAROS — Zona Virtual · Contrato de datos
// Una sola interfaz con dos implementaciones: repo-firestore.ts (la
// real) y repo-demo.ts (solo desarrollo sin credenciales, datos en
// localStorage). Las pantallas nunca importan ninguna directo: usan
// datos.ts, que elige cuál cargar.
// ============================================================

import type {
  AccesoVirtual, AlumnoVirtual, CoachVirtual, EntrenamientoEditable, EntrenamientoVirtual,
  ProgresoEntrenamiento, RecursoEditable, RecursoVirtual, TiempoNuevo, TiempoVirtual,
} from './tipos'

export interface RepoVirtual {
  // ── Entrenamientos (plan y carga por día) ─────────────────
  /** Lo del alumno entre dos días (inclusive). `desde`/`hasta` en yyyy-MM-dd. */
  getEntrenamientosAlumno(alumnoId: string, desde: string, hasta: string): Promise<EntrenamientoVirtual[]>
  /** Lo que un profesor asignó a un alumno suyo — las reglas exigen filtrar por profesorId. */
  getEntrenamientosProfesor(profesorId: string, alumnoId: string, desde: string, hasta: string): Promise<EntrenamientoVirtual[]>
  /** Todo lo planificado entre dos días, de todos los alumnos (solo admin: seguimiento). */
  getEntrenamientosRango(desde: string, hasta: string): Promise<EntrenamientoVirtual[]>
  /** Crea o actualiza el plan de ese día (uno por alumno y día). Conserva el avance del alumno. */
  guardarEntrenamiento(datos: EntrenamientoEditable): Promise<EntrenamientoVirtual>
  eliminarEntrenamiento(alumnoId: string, fecha: string): Promise<void>
  /** Único cambio que puede hacer el alumno sobre un entrenamiento: su avance. */
  actualizarProgreso(alumnoId: string, fecha: string, cambios: Partial<ProgresoEntrenamiento>): Promise<void>

  // ── Tiempos ───────────────────────────────────────────────
  getTiemposAlumno(alumnoId: string): Promise<TiempoVirtual[]>
  /** Marcas públicas de una prueba, de todos los alumnos (alimenta el ranking). */
  getTiemposPublicos(prueba: string): Promise<TiempoVirtual[]>
  agregarTiempo(datos: TiempoNuevo): Promise<TiempoVirtual>
  actualizarTiempo(id: string, cambios: { publico?: boolean; nota?: string | null }): Promise<void>
  eliminarTiempo(id: string): Promise<void>

  // ── Biblioteca ────────────────────────────────────────────
  getRecursos(): Promise<RecursoVirtual[]>
  /** `id` null crea; con id actualiza. */
  guardarRecurso(id: string | null, datos: RecursoEditable, creadoPor: string): Promise<void>
  eliminarRecurso(id: string): Promise<void>

  // ── Profesor ↔ alumno ─────────────────────────────────────
  /** Entrenador asignado al alumno (sale de su rutina virtual). Null si aún no lo tiene. */
  getCoachDeAlumno(alumnoId: string): Promise<CoachVirtual | null>
  /** Alumnos con Plan Virtual activo de un profesor; `null` = todos (admin). */
  getAlumnosVirtuales(profesorId: string | null): Promise<AlumnoVirtual[]>
  /** Estudiantes con Plan Virtual vigente, tengan o no profe (solo admin). */
  getAccesosVirtuales(): Promise<AccesoVirtual[]>
}

/** Un entrenamiento por alumno y día: el id lo hace imposible de duplicar (también en las reglas). */
export const entrenamientoId = (alumnoId: string, fecha: string) => `${alumnoId}_${fecha}`
