// ============================================================
// FAROS — Zona Virtual · Acceso a datos
// Punto único que usan las pantallas. Carga la implementación real
// (Firestore) o, SOLO en desarrollo sin credenciales (modo demo de la
// app, ver MOCK_MODE), la demo con datos de ejemplo en localStorage.
// ============================================================

import { MOCK_MODE } from '@/lib/firebase'
import type { RepoVirtual } from './repo'

let cache: Promise<RepoVirtual> | null = null

function repo(): Promise<RepoVirtual> {
  if (!cache) {
    // El literal `process.env.NODE_ENV` (y no una constante importada) es lo
    // que le permite al bundler descartar la rama demo en producción — mismo
    // criterio que MOCK_USERS en AuthContext.
    cache = (process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_DEMO === '1') && MOCK_MODE
      ? import('./repo-demo').then((m) => m.repoDemo)
      : import('./repo-firestore').then((m) => m.repoFirestore)
  }
  return cache
}

export const getEntrenamientosAlumno: RepoVirtual['getEntrenamientosAlumno'] = async (...a) => (await repo()).getEntrenamientosAlumno(...a)
export const getEntrenamientosProfesor: RepoVirtual['getEntrenamientosProfesor'] = async (...a) => (await repo()).getEntrenamientosProfesor(...a)
export const guardarEntrenamiento: RepoVirtual['guardarEntrenamiento'] = async (...a) => (await repo()).guardarEntrenamiento(...a)
export const eliminarEntrenamiento: RepoVirtual['eliminarEntrenamiento'] = async (...a) => (await repo()).eliminarEntrenamiento(...a)
export const getEntrenamientosRango: RepoVirtual['getEntrenamientosRango'] = async (...a) => (await repo()).getEntrenamientosRango(...a)
export const actualizarProgreso: RepoVirtual['actualizarProgreso'] = async (...a) => (await repo()).actualizarProgreso(...a)

export const getTiemposAlumno: RepoVirtual['getTiemposAlumno'] = async (...a) => (await repo()).getTiemposAlumno(...a)
export const getTiemposPublicos: RepoVirtual['getTiemposPublicos'] = async (...a) => (await repo()).getTiemposPublicos(...a)
export const agregarTiempo: RepoVirtual['agregarTiempo'] = async (...a) => (await repo()).agregarTiempo(...a)
export const actualizarTiempo: RepoVirtual['actualizarTiempo'] = async (...a) => (await repo()).actualizarTiempo(...a)
export const eliminarTiempo: RepoVirtual['eliminarTiempo'] = async (...a) => (await repo()).eliminarTiempo(...a)

export const getRecursos: RepoVirtual['getRecursos'] = async (...a) => (await repo()).getRecursos(...a)
export const guardarRecurso: RepoVirtual['guardarRecurso'] = async (...a) => (await repo()).guardarRecurso(...a)
export const eliminarRecurso: RepoVirtual['eliminarRecurso'] = async (...a) => (await repo()).eliminarRecurso(...a)

export const getCoachDeAlumno: RepoVirtual['getCoachDeAlumno'] = async (...a) => (await repo()).getCoachDeAlumno(...a)
export const getAlumnosVirtuales: RepoVirtual['getAlumnosVirtuales'] = async (...a) => (await repo()).getAlumnosVirtuales(...a)
export const getAccesosVirtuales: RepoVirtual['getAccesosVirtuales'] = async (...a) => (await repo()).getAccesosVirtuales(...a)
