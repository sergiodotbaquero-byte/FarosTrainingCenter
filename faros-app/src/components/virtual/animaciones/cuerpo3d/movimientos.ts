// ============================================================
// FAROS — Zona Virtual · movimientos del cuerpo 3D
// Cada animación 3D se escribe como ángulos clave de cada articulación a
// lo largo del ciclo (0 a 1), con los nombres del modelo human-muscle-rig
// (rig/joints.yaml): un ángulo positivo hace lo que dice su nombre en los
// dos lados del cuerpo. Entre claves, una curva suave que no frena en
// ellas ni se pasa de sus valores (Hermite monótona, periódica), así el
// ciclo se repite sin costura.
//
// Cuerpo de lado a lado: x a la izquierda del cuerpo, y a la cabeza,
// z al pecho. `root.flexion: 90` lo acuesta boca abajo con la cabeza
// hacia +z del mundo: el pecho mira al fondo de la piscina.
//
// Los músculos de cada fase son de la app, no del modelo (el modelo solo
// sabe pintarlos): grupos de catalog/groups.yaml, con `_r`/`_l` para un
// solo lado. Pendiente: revisión de un entrenador (fases y músculos).
// ============================================================

import type { AnimacionId } from '@/lib/virtual/tipos'
import type { Angulos } from './rig'

/** Claves [fracción del ciclo, grados]; un número solo es un valor fijo. */
type Pista = [number, number][] | number

interface Grupo {
  /** Repeticiones de las pistas dentro del ciclo de la animación (patada de 6 tiempos: 3). */
  vueltas?: number
  /** Corrimiento de las pistas, en fracción de su propio periodo. */
  desfase?: number
  /** Desfase del lado izquierdo respecto del derecho (0.5 = alternados). Sin él, ambos lados iguales. */
  izquierdo?: number
  /** Articulación (sin _r/_l si es par, o cadena: spine, neck) → rotación → pista. Los grupos se suman. */
  pistas: Record<string, Record<string, Pista>>
}

export type Rol = 'impulsa' | 'ayuda' | 'estabiliza'
export type RolesFase = Partial<Record<Rol, string[]>>
export type Vista = 'lateral' | 'superior' | 'frontal' | 'bajo-agua'

export interface Movimiento3D {
  grupos: Grupo[]
  /** Músculos por fase, en el orden de las fases de la animación 2D. */
  musculos: RolesFase[]
  vista: Vista
  /** Articulación cuya trayectoria se dibuja (la punta de la mano, el pie). */
  estela: string | null
  /** Punto de la estela relativo a esa articulación, en metros con el cuerpo de pie (x izquierda, y arriba, z al frente). */
  estelaEn?: [number, number, number]
}

// ── Piezas comunes ──

const ACOSTADO: Grupo = {
  pistas: {
    root: { flexion: 90 },
    neck: { flexion: -2 },
    foot: { dorsiflexion: -42 },          // pies en punta, tobillos sueltos
    toes: { extension: -10 },
  },
}

// Brazo de crol (derecho; el izquierdo va medio ciclo después). Las fases
// siguen a la animación 2D: entrada 0–0.12, agarre –0.30, tirón –0.55,
// empuje –0.72 y recobro hasta 1. Ángulos ajustados para que la punta de
// los dedos y el codo pasen por posiciones de técnica de referencia: la
// mano entra frente al hombro sin cruzar la línea del cuerpo, codo alto en
// el agarre, la mano sale junto al muslo y en el recobro el codo va unos
// 20 cm sobre el agua con los dedos rozándola.
const BRAZO_CROL: Grupo['pistas'] = {
  upper_arm: {
    abduction:  [[0, 119], [0.12, 150], [0.3, 134], [0.55, 49], [0.72, 5], [0.79, 48], [0.86, 62]],
    horizontal: [[0, -43], [0.12, -43], [0.3, -43], [0.55, 34], [0.72, 37], [0.79, -23], [0.86, -42]],
    rotation:   [[0, 88], [0.12, 65], [0.3, 11], [0.55, -25], [0.72, -52], [0.79, -70], [0.86, 56]],
  },
  forearm: { flexion: [[0, 42], [0.12, 7], [0.3, 72], [0.55, 84], [0.72, 0], [0.79, 57], [0.86, 102]] },
  hand:    { flexion: [[0, 25], [0.12, -4], [0.3, 1], [0.55, 0], [0.72, -3], [0.79, 26], [0.86, 26]] },
}

// Rolido del cuerpo: hacia la derecha (hombro derecho abajo) mientras el
// brazo derecho agarra, hacia la izquierda mientras empuja y recobra: es
// lo que saca el codo del agua en el recobro. Los hombros giran algo más
// que la cadera (columna) y el cuello lo compensa todo para que la cabeza
// siga mirando al fondo.
const ROLIDO: Grupo['pistas'] = {
  root:  { rotation: [[0.25, 35], [0.5, 0], [0.75, -35], [1, 0]] },
  spine: { rotation: [[0.25, 8], [0.5, 0], [0.75, -8], [1, 0]] },
  neck:  { rotation: [[0.25, -43], [0.5, 0], [0.75, 43], [1, 0]] },
}

// Patada de aleteo (derecha; la izquierda alterna). Nace en la cadera: el
// muslo empieza a bajar con la rodilla todavía doblada y la pierna se
// estira al final del golpe; sube casi recta. Unos 35 cm de recorrido del
// tobillo, con el talón apenas rompiendo la superficie arriba.
const PATADA: Grupo['pistas'] = {
  thigh: { flexion: [[0, 2], [0.2, 10], [0.45, 14], [0.75, -4]] },
  shin:  { flexion: [[0, 26], [0.2, 14], [0.45, 2], [0.75, 4]] },
  foot:  { dorsiflexion: [[0.3, -8], [0.8, 4]] },       // se suma a los -42 de ACOSTADO
}

const BRAZOS_AL_FRENTE: Grupo['pistas'] = {
  upper_arm: { abduction: 168, horizontal: 6, rotation: -6 },
  forearm: { flexion: 4 },
  hand: { flexion: 4 },
}

// ── Las animaciones ──

export const MOVIMIENTOS: Record<AnimacionId, Movimiento3D> = {
  'brazada-crol': {
    vista: 'lateral',
    estela: 'middle_03_r',
    grupos: [
      ACOSTADO,
      { izquierdo: 0.5, pistas: { ...BRAZO_CROL, ...ROLIDO } },
      { vueltas: 3, izquierdo: 0.5, pistas: PATADA },
    ],
    musculos: [
      { impulsa: ['shoulders_r'], ayuda: ['serratus_r', 'traps_r'], estabiliza: ['abs', 'obliques'] },
      { impulsa: ['lats_r', 'chest_r'], ayuda: ['rotator_cuff_r', 'forearm_flexors_r'], estabiliza: ['abs', 'obliques'] },
      { impulsa: ['lats_r', 'chest_r'], ayuda: ['biceps_r', 'forearm_flexors_r'], estabiliza: ['abs', 'obliques', 'lower_back'] },
      { impulsa: ['triceps_r', 'lats_r'], ayuda: ['shoulders_r'], estabiliza: ['abs', 'obliques'] },
      { impulsa: ['shoulders_r'], ayuda: ['rotator_cuff_r', 'traps_r'], estabiliza: ['obliques', 'lower_back'] },
    ],
  },
  'patada-aleteo': {
    vista: 'lateral',
    estela: 'toes_r',
    grupos: [
      ACOSTADO,
      { pistas: BRAZOS_AL_FRENTE },
      { izquierdo: 0.5, pistas: PATADA },
    ],
    musculos: [
      { impulsa: ['hip_flexors_r', 'quads_r', 'glutes_l', 'hamstrings_l'], estabiliza: ['abs', 'lower_back'] },
      { impulsa: ['hip_flexors_l', 'quads_l', 'glutes_r', 'hamstrings_r'], estabiliza: ['abs', 'lower_back'] },
    ],
  },
  'respiracion-bilateral': {
    vista: 'frontal',
    estela: 'head',
    estelaEn: [0, -0.04, 0.13],     // frente a la boca: muestra el giro de la cara hasta la superficie y de vuelta
    grupos: [
      ACOSTADO,
      // 6 brazadas = 3 ciclos de brazos. Corridos para que en la ventana de
      // cada brazada su brazo empuje y recobre: es cuando ese hombro sube y
      // se respira hacia ese lado.
      { vueltas: 3, desfase: 0.45, izquierdo: 0.5, pistas: { ...BRAZO_CROL, ...ROLIDO } },
      { vueltas: 9, izquierdo: 0.5, pistas: PATADA },
      // Respiración: brazada 1 a la derecha (rotación negativa), brazada 4 a la izquierda. La cara gira con el
      // rolido hasta mirar al costado y el mentón sube apenas: la boca queda en el bache de la ola de proa.
      {
        pistas: {
          neck: {
            rotation: [
              [0, 0], [0.035, -85], [0.13, -85], [0.17, 0],
              [0.33, 0],
              [0.5, 0], [0.535, 85], [0.63, 85], [0.67, 0],
              [0.83, 0],
            ],
            flexion: [[0, 0], [0.035, -9], [0.13, -9], [0.17, 0], [0.5, 0], [0.535, -9], [0.63, -9], [0.67, 0]],
          },
        },
      },
    ],
    musculos: Array.from({ length: 6 }, (_, i): RolesFase => {
      const lado = i % 2 === 0 ? '_r' : '_l'
      const respira = i === 0 || i === 3
      return {
        impulsa: [`triceps${lado}`, `lats${lado}`],
        ayuda: respira ? ['neck', `shoulders${lado}`] : [`shoulders${lado}`],
        estabiliza: ['abs', 'obliques'],
      }
    }),
  },
}

/** Nombres en español de los grupos musculares que se resaltan. */
export const NOMBRE_GRUPO: Record<string, string> = {
  neck: 'Cuello', traps: 'Trapecio', shoulders: 'Deltoides', rotator_cuff: 'Manguito rotador',
  chest: 'Pectoral', serratus: 'Serrato', biceps: 'Bíceps', triceps: 'Tríceps',
  forearm_flexors: 'Flexores del antebrazo', abs: 'Recto abdominal', obliques: 'Oblicuos',
  lats: 'Dorsal ancho', upper_back: 'Espalda alta', lower_back: 'Lumbares', glutes: 'Glúteos',
  hip_flexors: 'Flexores de cadera', quads: 'Cuádriceps', hamstrings: 'Isquiotibiales', calves: 'Pantorrillas',
}

const LADO: Record<string, string> = { _r: 'derecho', _l: 'izquierdo' }

/** "lats_r" → { grupo: 'lats', lado: '_r' }; "abs" → ambos lados. */
export function separarLado(id: string): { grupo: string; lado: '_r' | '_l' | null } {
  const m = /^(.*)(_r|_l)$/.exec(id)
  return m ? { grupo: m[1], lado: m[2] as '_r' | '_l' } : { grupo: id, lado: null }
}

/** Etiqueta de la leyenda: "Dorsal ancho (derecho)". */
export function etiquetaMusculo(id: string): string {
  const { grupo, lado } = separarLado(id)
  const nombre = NOMBRE_GRUPO[grupo] ?? grupo
  return lado ? `${nombre} (${LADO[lado]})` : nombre
}

const frac = (x: number) => x - Math.floor(x)

// Tangente en una clave entre dos tramos de pendientes `a` y `b` (Fritsch-Carlson): cero en un extremo o una meseta,
// y acotada, para que la curva nunca pase de los valores de las claves (ni de los límites de la articulación).
function tangente(a: number, b: number, catmull: number): number {
  if (a * b <= 0) return 0
  const tope = 3 * Math.min(Math.abs(a), Math.abs(b))
  return Math.sign(catmull) * Math.min(Math.abs(catmull), tope)
}

/** Valor de una pista periódica en `t` (0-1): Hermite monótona por las claves, sin frenar entre ellas. */
export function valorPista(pista: Pista, t: number): number {
  if (typeof pista === 'number') return pista
  const n = pista.length
  if (n === 1) return pista[0][1]
  const u = frac(t)
  let i = n - 1
  for (let k = 0; k < n; k++) if (pista[k][0] <= u) i = k
  // Cuatro claves alrededor del tramo, con sus tiempos desenrollados para que crezcan.
  const clave = (k: number): [number, number] => {
    const vuelta = Math.floor(k / n)
    const [tk, vk] = pista[((k % n) + n) % n]
    return [tk + vuelta, vk]
  }
  let [t0, p0] = clave(i - 1), [t1, p1] = clave(i), [t2, p2] = clave(i + 1), [t3, p3] = clave(i + 2)
  if (u < t1) { t0 -= 1; t1 -= 1; t2 -= 1; t3 -= 1 }      // u antes de la primera clave: tramo que cruza el 0
  const h = t2 - t1
  const d0 = (p1 - p0) / (t1 - t0), d1 = (p2 - p1) / h, d2 = (p3 - p2) / (t3 - t2)
  const m1 = tangente(d0, d1, (p2 - p0) / (t2 - t0))
  const m2 = tangente(d1, d2, (p3 - p1) / (t3 - t1))
  const s = (u - t1) / h
  const s2 = s * s, s3 = s2 * s
  return (2 * s3 - 3 * s2 + 1) * p1 + (s3 - 2 * s2 + s) * h * m1 + (-2 * s3 + 3 * s2) * p2 + (s3 - s2) * h * m2
}

/**
 * Ángulos de todo el cuerpo en el instante `t` (0-1) del ciclo.
 * `pares`: articulaciones con gemela (`upper_arm` → upper_arm_r/_l); `cadenas`: spine, neck… → sus articulaciones,
 * que se reparten el ángulo por igual.
 */
export function angulosEn(
  mov: Movimiento3D,
  t: number,
  pares: Set<string>,
  cadenas: Record<string, string[]>,
): Angulos {
  const out: Angulos = {}
  const sumar = (joint: string, dof: string, valor: number) => {
    const destino = cadenas[joint]
    if (destino) {
      for (const j of destino) sumar(j, dof, valor / destino.length)
      return
    }
    const a = (out[joint] ??= {})
    a[dof] = (a[dof] ?? 0) + valor
  }
  for (const g of mov.grupos) {
    const tau = frac(t * (g.vueltas ?? 1) + (g.desfase ?? 0))
    for (const [joint, dofs] of Object.entries(g.pistas)) {
      for (const [dof, pista] of Object.entries(dofs)) {
        if (!pares.has(joint)) { sumar(joint, dof, valorPista(pista, tau)); continue }
        sumar(`${joint}_r`, dof, valorPista(pista, tau))
        sumar(`${joint}_l`, dof, valorPista(pista, tau + (g.izquierdo ?? 0)))
      }
    }
  }
  return out
}
