// ============================================================
// FAROS — Zona Virtual · Recursos incluidos en la app
// Animaciones nativas que viajan con el código (no viven en Firestore):
// la biblioteca nunca arranca vacía y funciona sin conexión. Los
// recursos que suben admin/profesor (enlaces externos y más) se suman
// a estos desde virtual_recursos. Cada `animacionId` tiene su componente
// en components/virtual/animaciones.
// ============================================================

import type { CategoriaRecurso, NivelRecurso, RecursoVirtual } from './tipos'

export const CATEGORIAS_RECURSO: { id: CategoriaRecurso; label: string }[] = [
  { id: 'libre',       label: 'Libre' },
  { id: 'espalda',     label: 'Espalda' },
  { id: 'pecho',       label: 'Pecho' },
  { id: 'mariposa',    label: 'Mariposa' },
  { id: 'combinado',   label: 'Combinado' },
  { id: 'tecnica',     label: 'Técnica' },
  { id: 'respiracion', label: 'Respiración' },
  { id: 'fuerza',      label: 'Fuerza' },
  { id: 'movilidad',   label: 'Movilidad' },
]

export const NIVELES_RECURSO: { id: NivelRecurso; label: string }[] = [
  { id: 'basico',     label: 'Básico' },
  { id: 'intermedio', label: 'Intermedio' },
  { id: 'avanzado',   label: 'Avanzado' },
]

export const etiquetaCategoria = (id: CategoriaRecurso) => CATEGORIAS_RECURSO.find((c) => c.id === id)?.label ?? id
export const etiquetaNivel = (id: NivelRecurso) => NIVELES_RECURSO.find((n) => n.id === id)?.label ?? id

const incluido = (r: Omit<RecursoVirtual, 'url' | 'creadoPor' | 'creadoEn' | 'actualizadoEn' | 'incluido' | 'tipo'>): RecursoVirtual => ({
  ...r,
  tipo: 'animacion',
  url: null,
  creadoPor: null,
  creadoEn: 0,
  actualizadoEn: 0,
  incluido: true,
})

export const RECURSOS_INCLUIDOS: RecursoVirtual[] = [
  incluido({
    id: 'incluido-brazada-crol',
    titulo: 'Ciclo de brazada de crol',
    descripcion: 'Las cinco fases de la brazada en cámara lenta: entrada, agarre, tirón, empuje y recobro. Sigue la trayectoria de la mano.',
    categoria: 'libre',
    nivel: 'basico',
    animacionId: 'brazada-crol',
  }),
  incluido({
    id: 'incluido-patada-aleteo',
    titulo: 'Patada de aleteo',
    descripcion: 'Patada alterna que nace en la cadera, con piernas largas, tobillos sueltos y amplitud corta.',
    categoria: 'tecnica',
    nivel: 'basico',
    animacionId: 'patada-aleteo',
  }),
  incluido({
    id: 'incluido-respiracion-bilateral',
    titulo: 'Respiración bilateral cada 3 brazadas',
    descripcion: 'Respira alternando lados cada tres brazadas para equilibrar la técnica y mantener la línea del cuerpo.',
    categoria: 'respiracion',
    nivel: 'intermedio',
    animacionId: 'respiracion-bilateral',
  }),
  incluido({
    id: 'incluido-brazada-espalda',
    titulo: 'Ciclo de brazada de espalda',
    descripcion: 'Entrada con el meñique sobre la línea del hombro, tirón con el codo a 90°, empuje hacia los pies y recobro por el aire con el brazo estirado. Cabeza quieta y rotación de hombros.',
    categoria: 'espalda',
    nivel: 'basico',
    animacionId: 'brazada-espalda',
  }),
  incluido({
    id: 'incluido-patada-espalda',
    titulo: 'Patada de espalda',
    descripcion: 'Patada alterna boca arriba con los brazos estirados atrás: impulsa al subir, con el empeine, y las rodillas no salen del agua.',
    categoria: 'espalda',
    nivel: 'basico',
    animacionId: 'patada-espalda',
  }),
  incluido({
    id: 'incluido-brazada-pecho',
    titulo: 'Ciclo de brazada de pecho',
    descripcion: 'El ciclo completo de pecho: barrido afuera, barrido adentro con respiración, recobro, patada y deslizamiento.',
    categoria: 'pecho',
    nivel: 'intermedio',
    animacionId: 'brazada-pecho',
  }),
  incluido({
    id: 'incluido-patada-pecho',
    titulo: 'Patada de pecho',
    descripcion: 'Talones a los glúteos, pies en flex con las puntas afuera y un semicírculo rápido hacia atrás hasta juntar las piernas.',
    categoria: 'pecho',
    nivel: 'intermedio',
    animacionId: 'patada-pecho',
  }),
  incluido({
    id: 'incluido-brazada-mariposa',
    titulo: 'Ciclo de brazada de mariposa',
    descripcion: 'Brazada simultánea con codos altos y recobro bajo por el aire, con sus dos patadas: una al entrar las manos y otra al empujar, cuando se respira.',
    categoria: 'mariposa',
    nivel: 'avanzado',
    animacionId: 'brazada-mariposa',
  }),
  incluido({
    id: 'incluido-patada-mariposa',
    titulo: 'Patada de delfín',
    descripcion: 'Las dos piernas juntas en una ondulación que nace en el tronco: patada hacia abajo con la rodilla y subida con la pierna casi estirada.',
    categoria: 'mariposa',
    nivel: 'intermedio',
    animacionId: 'patada-mariposa',
  }),
  incluido({
    id: 'incluido-salida-poyete',
    titulo: 'Salida de poyete',
    descripcion: 'Salida con un pie adelante y el otro en la placa: empuje de piernas y brazos al frente, vuelo corto, entrada por un solo agujero, deslizamiento y patadas de delfín.',
    categoria: 'tecnica',
    nivel: 'intermedio',
    animacionId: 'salida-poyete',
  }),
  incluido({
    id: 'incluido-salida-espalda',
    titulo: 'Salida de espalda',
    descripcion: 'Desde el agua, agarrado al poyete con los pies en la pared: cabeza atrás, brazos lanzados por encima, vuelo arqueado y entrada limpia.',
    categoria: 'espalda',
    nivel: 'avanzado',
    animacionId: 'salida-espalda',
  }),
  incluido({
    id: 'incluido-viraje-voltereta',
    titulo: 'Viraje de voltereta',
    descripcion: 'El viraje de crol: barbilla al pecho, voltereta en bolita, pies a la pared boca arriba, empuje en flecha y giro a boca abajo mientras se desliza.',
    categoria: 'tecnica',
    nivel: 'intermedio',
    animacionId: 'viraje-voltereta',
  }),
  incluido({
    id: 'incluido-viraje-abierto',
    titulo: 'Viraje abierto',
    descripcion: 'El viraje de pecho y mariposa: toque con las dos manos, rodillas al pecho, giro de costado con un brazo por arriba y empuje de costado.',
    categoria: 'tecnica',
    nivel: 'basico',
    animacionId: 'viraje-abierto',
  }),
]
