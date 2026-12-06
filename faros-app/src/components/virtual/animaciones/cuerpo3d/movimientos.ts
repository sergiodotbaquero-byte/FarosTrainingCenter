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
  /** Altura del agua (m, por defecto 0.05: espalda y nuca a ras) y si lleva la ola de proa con su bache junto a la cabeza. */
  agua?: { nivel?: number; ola?: boolean }
  /**
   * Salidas y virajes: dónde está la pelvis (m; y arriba, z hacia donde se nada) y el cuerpo entero se mueve con ella.
   * Con trayecto la animación no es un ciclo: cada pista va de su primera a su última clave y ahí se queda.
   */
  trayecto?: { y: Pista; z: Pista }
  /** Borde de la piscina: la pared en z = 0 con el agua hacia +z, sola (virajes) o con el poyete encima (salidas). */
  borde?: 'pared' | 'poyete'
}

/**
 * Medidas del borde (m; agua en y = 0, pared en z = 0). Poyete: el borde de adelante a 0.65 m del agua, dentro de
 * lo que pide la regla (0.5–0.75 m) y la plataforma inclinada 8° hacia el agua (máximo 10°); la placa de apoyo
 * forma 30° con la plataforma (OSB11). El agarre de espalda y la T de la pared van a ojo.
 */
export const BORDE = {
  piso: 0.25, fondo: -2.5,
  poyete: { alto: 0.65, largo: 0.7, ancho: 0.5, inclinacion: 8 },
  placa: { desde: 0.42, largo: 0.2, angulo: 30 },
  agarre: { y: 0.48, z: 0.03 },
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
// empuje –0.72 y recobro hasta 1. Ángulos hallados por cinemática inversa
// para que la punta de los dedos, el codo y la palma pasen por la técnica
// medida en velocistas (McCabe y otros 2015, tabla 1): la mano entra frente
// al hombro sin cruzar la línea del cuerpo y se estira al frente; en el
// agarre el codo se dobla ~33° y queda alto; bajo el hombro va a ~70°, con
// la mano unos 60 cm bajo el agua y por fuera del hombro; termina casi
// estirado (~20°) junto al muslo, y en el recobro el codo va unos 25 cm
// sobre el agua. La palma mira hacia atrás en todo el tirón.
const BRAZO_CROL: Grupo['pistas'] = {
  upper_arm: {
    abduction:  [[0, 128], [0.12, 161], [0.3, 141], [0.42, 86], [0.56, 33], [0.67, 15], [0.72, 21], [0.79, 55], [0.86, 83], [0.93, 104]],
    horizontal: [[0, -44], [0.12, -39], [0.3, -44], [0.42, -9], [0.56, 45], [0.67, 48], [0.72, -16], [0.79, -43], [0.86, -44], [0.93, -44]],
    rotation:   [[0, 87], [0.12, 5], [0.3, 12], [0.42, -4], [0.56, -24], [0.67, -40], [0.72, -66], [0.79, -67], [0.86, 59], [0.93, 79]],
  },
  forearm: { flexion: [[0, 38], [0.12, 0], [0.3, 33], [0.42, 69], [0.56, 54], [0.67, 20], [0.72, 35], [0.79, 85], [0.86, 98], [0.93, 68]] },
  radius:  { supination: [[0, -52], [0.12, -4], [0.3, -27], [0.42, -52], [0.56, -86], [0.67, -73], [0.72, 4], [0.86, 8]] },
  hand:    { flexion: -4 },
}

// Rolido del cuerpo: hacia la derecha (hombro derecho abajo) mientras el
// brazo derecho agarra, hacia la izquierda mientras empuja y recobra: es
// lo que saca el codo del agua en el recobro. Medido en velocistas: los
// hombros giran unos 50° a cada lado y la cadera solo unos 20° (McCabe y
// otros 2015; un estudio de 13 nadadores de élite a ritmo de sprint y de
// 400 m), así que la columna se tuerce el resto. El cuello lo compensa todo para que la cabeza siga mirando al fondo.
const ROLIDO: Grupo['pistas'] = {
  root:  { rotation: [[0.25, 20], [0.5, 0], [0.75, -20], [1, 0]] },
  spine: { rotation: [[0.25, 30], [0.5, 0], [0.75, -30], [1, 0]] },
  neck:  { rotation: [[0.25, -50], [0.5, 0], [0.75, 50], [1, 0]] },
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

// Boca arriba: el mismo cuerpo acostado, girado 180° sobre su eje largo. Así
// el lado izquierdo es el que mira a la cámara lateral, y en root.rotation un
// valor positivo hunde el lado izquierdo.
const BOCA_ARRIBA: Grupo = {
  pistas: {
    root: { flexion: 90, rotation: 180 },
    pelvis: { flexion: 8 },               // piernas algo más hondas que el tronco: las rodillas no salen del agua
    neck: { flexion: 8 },                 // mentón apenas recogido, mirada arriba
    foot: { dorsiflexion: -42 },
    toes: { extension: -10 },
  },
}

// Flecha boca arriba: brazos estirados detrás de la cabeza, inclinados hacia la espalda para que las manos queden
// unos centímetros bajo el agua.
const BRAZOS_ATRAS: Grupo['pistas'] = {
  upper_arm: { abduction: 168, flexion: 22, horizontal: 6, rotation: -6 },
  forearm: { flexion: 4 },
  hand: { flexion: 4 },
}

// Brazo de espalda (derecho; el izquierdo va medio ciclo después), en su propio ciclo: entra estirado sobre la
// línea del hombro, con el meñique primero (0); baja y se abre hasta el agarre, a unos 30-40 cm (0.2); tira con el
// codo doblado ~90° apuntando al fondo y la mano cerca de la superficie (0.3); empuja hacia los pies y termina con
// la palma abajo junto al muslo (0.47); sale con el pulgar primero (0.55) y recobra recto por encima del hombro,
// girando la palma hacia afuera en lo alto (USMS, "Master the Backstroke"; Wikipedia, "Backstroke"). Ángulos por
// cinemática inversa sobre esa trayectoria de la punta de los dedos, el codo y la palma.
const BRAZO_ESPALDA: Grupo['pistas'] = {
  upper_arm: {
    flexion:    [[0.1, 39], [0.2, 47], [0.3, 87], [0.325, 78], [0.35, 42], [0.4, 6], [0.475, -2], [0.5, 5],
                 [0.65, 42], [0.675, 50], [0.725, 7], [0.775, 11], [0.85, 6], [0.95, 9]],
    abduction:  [[0, 167], [0.2, 167], [0.25, 145], [0.3, 148], [0.325, 94], [0.375, 64], [0.4, 42], [0.5, 10],
                 [0.65, 19], [0.7, 67], [0.75, 97], [0.85, 122], [0.975, 160]],
    horizontal: [[0, 58], [0.1, 44], [0.2, 61], [0.25, 46], [0.3, 43], [0.325, -11], [0.35, -25], [0.375, -20],
                 [0.45, -26], [0.475, -43], [0.525, -26], [0.65, -19], [0.675, -6], [0.7, 28], [0.725, 40],
                 [0.85, 49], [0.925, 62]],
    rotation:   [[0, 21], [0.05, 15], [0.1, -11], [0.2, -20], [0.3, -76], [0.325, -89], [0.35, -77], [0.4, -89],
                 [0.45, -89], [0.475, -76], [0.55, -84], [0.6, -66], [0.65, -63], [0.75, -71], [0.775, -54],
                 [0.825, -19], [0.85, -4], [0.925, -1]],
  },
  forearm: {
    flexion:    [[0.025, 5], [0.2, 29], [0.225, 45], [0.275, 73], [0.3, 86], [0.325, 76], [0.425, 29], [0.475, 2],
                 [0.55, 5], [0.65, -1]],
  },
  radius: {
    supination: [[0.05, -168], [0.075, -155], [0.2, -114], [0.225, -97], [0.3, -79], [0.375, -111], [0.4, -136],
                 [0.45, -131], [0.475, -149], [0.5, -108], [0.55, -18], [0.675, -9], [0.725, 0], [0.775, -58],
                 [0.825, -140], [0.85, -169]],
  },
  hand: { flexion: [[0.1, 0], [0.2, 8], [0.4, -5], [0.55, 5], [0.7, -3], [0.825, 3]] },
}

// Rolido de espalda, en el ciclo del brazo derecho: plano cuando entra cada mano y al máximo al final de su primer
// barrido hacia abajo. Hombros y cadera giran juntos, unos 45° a cada lado: un estudio a ritmo de carrera midió
// 48–52° (ISBS 2004) y USMS anota que hoy muchos espaldistas de élite giran menos de 30°. La cabeza no rueda: el
// cuello lo compensa y la mirada sigue arriba, con el agua justo bajo las orejas.
const ROLIDO_ESPALDA: Grupo['pistas'] = {
  root: { rotation: [[0, 0], [0.2, -45], [0.5, 0], [0.7, 45]] },
  neck: { rotation: [[0, 0], [0.2, 45], [0.5, 0], [0.7, -45]] },
}

// Pecho, en el ciclo de la brazada: barrido afuera 0–0.12, barrido adentro y respiración –0.30, recobro de brazos
// –0.42 (las piernas recobran a la vez), patada –0.56 y deslizamiento hasta 1. "Brazada, respiración, patada,
// deslizamiento": la patada empieza cuando los brazos ya van casi estirados.
// Tronco: los hombros suben para respirar porque la cadera hace de bisagra y la espalda se arquea un poco; la cabeza
// sigue en línea con la espalda (mirada abajo y algo al frente) y vuelve a meterse entre los brazos al estirarlos.
const TRONCO_PECHO: Grupo['pistas'] = {
  pelvis: { flexion: [[0.02, 0], [0.16, -2], [0.28, -9], [0.33, -10], [0.42, -3], [0.5, 2], [0.6, 0]] },
  spine: { flexion: [[0.14, 0], [0.28, -10], [0.33, -10], [0.42, 0]] },
  neck: { flexion: [[0.14, 0], [0.28, -6], [0.33, -6], [0.41, 6], [0.48, 4], [0.6, 0]] },
}

// Piernas de pecho (iguales a los dos lados), según Kippenhan 2001. Recobro: los talones suben hacia los glúteos
// sin salir del agua; al empezar la patada la cadera está flexionada ~55° y abierta ~30°, con las rodillas algo más
// separadas que los hombros, y los pies flexionados y girados hacia afuera. Barrido hacia abajo y afuera: las
// rodillas se estiran, la cadera vuelve a ~25° y la rodilla gira hacia afuera para que las puntas sigan apuntando
// afuera el mayor tiempo posible. Barrido hacia adentro: con las rodillas ya estiradas las piernas se juntan, los
// pies se extienden y las plantas se miran. Después, deslizamiento sin cambios.
const PIERNAS_PECHO: Grupo['pistas'] = {
  thigh: {
    flexion: [[0, 0], [0.2, 0], [0.3, 26], [0.42, 55], [0.5, 25], [0.56, 6], [0.62, 0]],
    abduction: [[0.2, 0], [0.32, 12], [0.42, 30], [0.5, 20], [0.57, 0]],
  },
  shin: {
    flexion: [[0, 3], [0.2, 3], [0.3, 48], [0.42, 108], [0.5, 15], [0.56, 6], [0.62, 3]],
    rotation: [[0.38, 0], [0.42, 5], [0.48, 15], [0.55, 0]],          // puntas afuera durante el barrido
  },
  foot: {
    dorsiflexion: [[0.2, 0], [0.34, 45], [0.42, 62], [0.48, 55], [0.55, 0]],   // sobre los -42: pie flexionado
    inversion: [[0.28, 0], [0.38, -18], [0.46, -14], [0.53, 12], [0.6, 0]],   // plantas afuera y al final juntas
  },
}

// Brazos de pecho (iguales a los dos lados): barren hacia afuera un poco más que los hombros con las palmas
// afuera; en el barrido adentro los codos quedan altos, a la altura de los hombros, y las manos bajan y se juntan
// bajo el mentón mientras los codos se cierran; salen al frente bajo la superficie y quedan estiradas en el
// deslizamiento (Wikipedia, "Breaststroke"; Kovacs, "How champions do it"). Ángulos por cinemática inversa.
const BRAZO_PECHO: Grupo['pistas'] = {
  upper_arm: {
    flexion:    [[0, 5], [0.075, 11], [0.175, 3], [0.2, -8], [0.275, -6], [0.325, 20], [0.4, 13], [0.45, 13],
                 [0.475, 7]],
    abduction:  [[0, 162], [0.15, 120], [0.275, 73], [0.3, 43], [0.325, 31], [0.35, 55], [0.4, 110], [0.5, 163]],
    horizontal: [[0.125, -4], [0.15, -3], [0.2, -9], [0.275, 2], [0.3, 32], [0.375, 78], [0.4, 79], [0.475, 40],
                 [0.975, 42]],
    rotation:   [[0, 44], [0.175, 28], [0.275, 25], [0.3, 34], [0.325, 38], [0.4, 64], [0.475, 44]],
  },
  forearm: {
    flexion:    [[0, 6], [0.125, 22], [0.15, 41], [0.2, 72], [0.325, 113], [0.35, 100], [0.45, 33], [0.475, 11],
                 [0.5, 6]],
  },
  radius: {
    supination: [[0.05, -81], [0.125, -99], [0.15, -90], [0.2, -75], [0.225, -57], [0.275, -14], [0.3, -15],
                 [0.4, -109], [0.475, -81]],
  },
  hand: { flexion: [[0.225, 2], [0.325, -5], [0.4, 3]] },
}

// Mariposa, en el ciclo de los brazos (iguales a los dos lados): entrada 0–0.1, agarre afuera –0.28, barrido
// adentro bajo el pecho –0.45, empuje hacia los muslos –0.6 y recobro por encima del agua, bajo y con los brazos
// estirados, hasta 1. Dos patadas por brazada: la primera cuando entran las manos y la segunda durante el empuje,
// que es cuando la cara sale a respirar (al frente, con el mentón rozando el agua); la cabeza vuelve a entrar antes
// que las manos.
// Ondulación: el pecho se hunde un poco después de entrar las manos y la cadera sube; al respirar sube el pecho y la
// cadera baja, y los hombros siguen arriba en el recobro para que los brazos pasen sobre el agua. La cadera sube y
// baja con la combinación root/pelvis, que mueve el cuerpo sin inclinarlo.
const TRONCO_MARIPOSA: Grupo['pistas'] = {
  pelvis: { flexion: [[0, 2], [0.1, 6], [0.25, 3], [0.45, -6], [0.6, -8], [0.8, -4], [0.95, 0]] },
  spine: { flexion: [[0, 2], [0.12, 6], [0.3, 2], [0.5, -10], [0.65, -10], [0.85, -4], [0.97, 0]] },
  neck: { flexion: [[0, 8], [0.15, 6], [0.35, 0], [0.5, -18], [0.62, -18], [0.72, 2], [0.82, 8]] },
}

// Sube y baja la cadera h metros sin girar el cuerpo: root.flexion −asin(h/0.855) y pelvis.flexion +asin(h/0.855).
function cadera(claves: [number, number][]): Grupo['pistas'] {
  const angulo = (h: number) => Math.round((Math.asin(h / 0.855) * 180) / Math.PI * 10) / 10
  return {
    root: { flexion: claves.map(([t, h]): [number, number] => [t, -angulo(h)]) },
    pelvis: { flexion: claves.map(([t, h]): [number, number] => [t, angulo(h)]) },
  }
}
const CADERA_MARIPOSA = cadera([[0, 0.03], [0.1, 0.05], [0.3, 0.01], [0.55, -0.04], [0.75, -0.01], [0.9, 0.02]])

// Patada de delfín (piernas juntas), en el ciclo de una patada: el muslo baja primero y la rodilla se estira al
// final, como un látigo (0–0.2); las piernas suben casi rectas (–0.78) y la rodilla vuelve a doblarse cuando el
// muslo ya empezó a bajar, así los talones apenas rompen la superficie. Unos 30° de recorrido en la cadera, 45° en
// la rodilla y medio metro en los pies; pies en punta y algo hacia adentro.
const PATADA_DELFIN: Grupo['pistas'] = {
  thigh: { flexion: [[0, 14], [0.18, 26], [0.3, 22], [0.62, 1], [0.78, 0], [0.92, 9]] },
  shin: { flexion: [[0, 45], [0.2, 4], [0.62, 3], [0.78, 12], [0.92, 40]] },
  foot: { dorsiflexion: [[0.05, -10], [0.3, 0], [0.8, 6]], inversion: 8 },
}

// Brazos de mariposa (iguales a los dos lados): entran a la anchura de los hombros con los pulgares abajo, se
// abren en el agarre con los codos altos, se doblan casi en ángulo recto para pasar bajo el pecho, empujan hasta
// los muslos y vuelven estirados y bajos por encima del agua (USMS, "How to swim butterfly"; Wikipedia, "Butterfly
// stroke"). Ángulos por cinemática inversa.
const BRAZO_MARIPOSA: Grupo['pistas'] = {
  upper_arm: {
    flexion:    [[0, 25], [0.2, 24], [0.325, 12], [0.35, 5], [0.375, 8], [0.525, -20], [0.6, -15], [0.675, 2],
                 [0.825, 4]],
    abduction:  [[0, 155], [0.15, 142], [0.175, 142], [0.325, 100], [0.375, 60], [0.475, 17], [0.65, 62], [0.9, 139]],
    horizontal: [[0.025, -7], [0.15, 20], [0.375, 34], [0.45, 1], [0.475, -8], [0.5, -24], [0.575, -43], [0.725, -30],
                 [0.825, -27]],
    rotation:   [[0, 11], [0.15, -11], [0.35, -5], [0.375, -13], [0.5, -37], [0.525, -31], [0.65, -37], [0.75, -10],
                 [0.9, 14]],
  },
  forearm: {
    flexion:    [[0, 21], [0.15, 19], [0.175, 30], [0.3, 78], [0.325, 84], [0.35, 78], [0.55, 20], [0.575, 12],
                 [0.9, 6]],
  },
  radius: {
    supination: [[0.025, -43], [0.15, -75], [0.275, -46], [0.325, -52], [0.35, -71], [0.45, -136], [0.475, -148],
                 [0.55, -95], [0.6, -83], [0.725, -52], [0.75, -52], [0.85, -34]],
  },
  hand: { flexion: [[0, 6], [0.225, 3], [0.325, -4], [0.4, 1], [0.5, -3], [0.6, 5], [0.9, 1]] },
}

// ── Las animaciones ──

export const MOVIMIENTOS: Record<AnimacionId, Movimiento3D> = {
  'brazada-crol': {
    vista: 'lateral',
    estela: 'middle_03_r',
    grupos: [
      ACOSTADO,
      { izquierdo: 0.5, pistas: { ...BRAZO_CROL, ...ROLIDO } },
      // Patada de 6 tiempos: cuando entra la mano derecha baja la pierna izquierda (y al revés), en diagonal.
      { vueltas: 3, desfase: 0.5, izquierdo: 0.5, pistas: PATADA },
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
      { vueltas: 9, desfase: 0.85, izquierdo: 0.5, pistas: PATADA },   // pierna contraria a la mano que entra
      // Respiración: brazada 1 a la derecha (rotación negativa), brazada 4 a la izquierda. La cara gira con el
      // rolido hasta mirar al costado y el mentón sube apenas: la boca queda en el bache de la ola de proa. Al
      // respirar los hombros ruedan unos grados más (McCabe y otros 2015: +12 % en el recobro de ese lado).
      {
        pistas: {
          spine: { rotation: [[0, 0], [0.035, -8], [0.13, -8], [0.17, 0], [0.5, 0], [0.535, 8], [0.63, 8], [0.67, 0]] },
          neck: {
            rotation: [
              [0, 0], [0.035, -92], [0.13, -92], [0.17, 0],
              [0.33, 0],
              [0.5, 0], [0.535, 92], [0.63, 92], [0.67, 0],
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
  'brazada-espalda': {
    vista: 'lateral',
    estela: 'middle_03_l',
    agua: { nivel: 0.19, ola: false },
    grupos: [
      BOCA_ARRIBA,
      // Medio ciclo corrido: el brazo que se ve (el izquierdo) sigue el ciclo de la animación.
      { desfase: 0.5, izquierdo: 0.5, pistas: { ...BRAZO_ESPALDA, ...ROLIDO_ESPALDA } },
      { vueltas: 3, desfase: 0.5, izquierdo: 0.5, pistas: PATADA },
    ],
    musculos: [
      // Brazo izquierdo, el que se ve: entrada y agarre, tirón, empuje, recobro.
      { impulsa: ['lats_l'], ayuda: ['shoulders_l', 'rotator_cuff_l', 'forearm_flexors_l'], estabiliza: ['abs', 'obliques'] },
      { impulsa: ['lats_l', 'chest_l'], ayuda: ['biceps_l', 'forearm_flexors_l'], estabiliza: ['abs', 'obliques'] },
      { impulsa: ['triceps_l', 'lats_l'], ayuda: ['chest_l'], estabiliza: ['abs', 'obliques'] },
      { impulsa: ['shoulders_l'], ayuda: ['traps_l', 'rotator_cuff_l'], estabiliza: ['abs', 'obliques', 'lower_back'] },
    ],
  },
  'patada-espalda': {
    vista: 'lateral',
    estela: 'toes_l',
    agua: { nivel: 0.19, ola: false },
    grupos: [
      BOCA_ARRIBA,
      { pistas: BRAZOS_ATRAS },
      { izquierdo: 0.5, pistas: PATADA },
    ],
    musculos: [
      // Impulsa la patada hacia arriba (cadera que se flexiona y rodilla que se estira); la otra pierna baja relajada.
      { impulsa: ['hip_flexors_r', 'quads_r'], ayuda: ['glutes_l', 'hamstrings_l'], estabiliza: ['abs', 'lower_back'] },
      { impulsa: ['hip_flexors_l', 'quads_l'], ayuda: ['glutes_r', 'hamstrings_r'], estabiliza: ['abs', 'lower_back'] },
    ],
  },
  'brazada-pecho': {
    vista: 'lateral',
    estela: 'middle_03_r',
    grupos: [
      ACOSTADO,
      { pistas: { ...TRONCO_PECHO, ...BRAZO_PECHO, ...PIERNAS_PECHO } },
    ],
    musculos: [
      { impulsa: ['shoulders', 'upper_back'], ayuda: ['rotator_cuff', 'forearm_flexors'], estabiliza: ['abs', 'lower_back'] },
      { impulsa: ['chest', 'lats'], ayuda: ['biceps', 'forearm_flexors', 'lower_back'], estabiliza: ['abs'] },
      { impulsa: ['triceps', 'shoulders'], ayuda: ['hamstrings', 'hip_flexors'], estabiliza: ['abs'] },
      { impulsa: ['quads', 'glutes', 'adductors'], ayuda: ['hamstrings', 'shins'], estabiliza: ['abs', 'lower_back'] },
      { ayuda: ['shoulders', 'triceps', 'calves'], estabiliza: ['abs', 'deep_core', 'lower_back'] },
    ],
  },
  'patada-pecho': {
    vista: 'lateral',
    estela: 'toes_r',
    grupos: [
      ACOSTADO,
      // Cadera apenas más honda que los hombros, para que los talones no salgan del agua al recobrar.
      { pistas: { ...BRAZOS_AL_FRENTE, pelvis: { flexion: -3 } } },
      // Las mismas piernas, corridas para que el recobro empiece enseguida.
      { desfase: 0.17, pistas: PIERNAS_PECHO },
    ],
    musculos: [
      { impulsa: ['hamstrings', 'hip_flexors'], ayuda: ['hip_abductors', 'shins'], estabiliza: ['abs', 'lower_back'] },
      { impulsa: ['quads', 'glutes', 'adductors'], ayuda: ['hamstrings', 'calves'], estabiliza: ['abs', 'lower_back'] },
      { ayuda: ['calves', 'shoulders'], estabiliza: ['abs', 'deep_core', 'lower_back'] },
    ],
  },
  'brazada-mariposa': {
    vista: 'lateral',
    estela: 'middle_03_r',
    grupos: [
      ACOSTADO,
      { pistas: { ...TRONCO_MARIPOSA, ...BRAZO_MARIPOSA } },
      { pistas: CADERA_MARIPOSA },
      // Primera patada al entrar las manos (bajada entre 0.95 y 0.06), la segunda en el empuje.
      { vueltas: 2, desfase: 0.1, pistas: PATADA_DELFIN },
    ],
    musculos: [
      { impulsa: ['abs', 'hip_flexors', 'quads'], ayuda: ['shoulders'], estabiliza: ['lower_back'] },
      { impulsa: ['lats', 'shoulders'], ayuda: ['rotator_cuff', 'forearm_flexors'], estabiliza: ['abs', 'lower_back'] },
      { impulsa: ['chest', 'lats'], ayuda: ['biceps', 'forearm_flexors'], estabiliza: ['abs'] },
      { impulsa: ['triceps', 'lats'], ayuda: ['quads', 'hip_flexors', 'lower_back'], estabiliza: ['abs'] },
      { impulsa: ['shoulders'], ayuda: ['traps', 'upper_back', 'rotator_cuff'], estabiliza: ['abs', 'lower_back'] },
    ],
  },
  'patada-mariposa': {
    vista: 'lateral',
    estela: 'toes_r',
    grupos: [
      ACOSTADO,
      { pistas: BRAZOS_AL_FRENTE },
      { pistas: PATADA_DELFIN },
      // La cadera sube mientras los pies bajan y el pecho acompaña apenas: la onda nace en el tronco.
      {
        pistas: {
          ...cadera([[0.05, 0], [0.25, 0.04], [0.55, 0], [0.8, -0.035]]),
          spine: { flexion: [[0.1, -3], [0.35, 3], [0.6, 3], [0.85, -3]] },
        },
      },
    ],
    musculos: [
      { impulsa: ['abs', 'hip_flexors', 'quads'], ayuda: ['calves'], estabiliza: ['lower_back'] },
      { impulsa: ['glutes', 'hamstrings', 'lower_back'], estabiliza: ['abs'] },
      { impulsa: ['hamstrings'], ayuda: ['hip_flexors'], estabiliza: ['abs', 'lower_back'] },
    ],
  },
  // Salida de poyete (kick start), pie derecho adelante. Tiempo real 3.2 s: 0.3 s quieto, 0.72 s en el poyete
    // y despegue a ~4.3 m/s (Frontiers 2023), 0.3 s de vuelo, entrada por un solo agujero, deslizamiento a ~0.85 m
    // y dos patadas de delfín. Pelvis, pies y manos resueltos por cinemática inversa contra el poyete (OSB11).
  'salida-poyete': {
    vista: 'lateral',
    estela: 'pelvis',
    borde: 'poyete',
    agua: { nivel: 0, ola: false },
    trayecto: {
      y: [[0, 1.42], [0.113, 1.414], [0.188, 1.312], [0.244, 1.218], [0.3, 1.18], [0.334, 1.193], [0.366, 1.125], [0.397, 0.959], [0.412, 0.839], [0.453, 0.16], [0.487, -0.02], [0.531, -0.3], [0.578, -0.53], [0.625, -0.7], [0.688, -0.82], [0.75, -0.86], [0.813, -0.84], [0.875, -0.78], [0.938, -0.7], [1, -0.62]],
      z: [[0, -0.26], [0.15, -0.261], [0.188, -0.227], [0.225, -0.125], [0.244, -0.037], [0.263, 0.081], [0.281, 0.234], [0.3, 0.425], [0.319, 0.66], [0.397, 1.735], [0.412, 1.95], [0.453, 2.7], [0.531, 3.74], [0.578, 4.3], [0.625, 4.8], [0.688, 5.38], [0.75, 5.88], [0.813, 6.33], [0.938, 7.15], [1, 7.52]],
    },
    grupos: [{ pistas: {
      root: { flexion: [[0, 95], [0.094, 95], [0.131, 92], [0.2, 85], [0.25, 75], [0.319, 60], [0.381, 108], [0.412, 128], [0.484, 124], [0.563, 112], [0.656, 96], [0.75, 88], [1, 84]] },
      spine: { flexion: [[0, 30], [0.094, 30], [0.131, 44], [0.2, 28], [0.25, 12], [0.281, 2], [0.319, 0], [0.381, 4], [0.412, 4], [0.484, 0]] },
      neck: { flexion: [[0, 18], [0.094, 18], [0.131, 4], [0.2, -6], [0.281, 6], [0.412, 10], [0.656, 6]] },
      fingers_01: { flexion: [[0, 280], [0.094, 280], [0.15, 0]] },
      fingers_02: { flexion: [[0, 320], [0.094, 320], [0.15, 0]] },
      thigh_r: { flexion: [[0, 144.1], [0.134, 143.9], [0.174, 146.7], [0.194, 145.2], [0.214, 141.1], [0.229, 133.5], [0.249, 123.5], [0.259, 114.7], [0.269, 102.3], [0.299, 58.2], [0.309, 44.3], [0.319, 25.6], [0.331, -4], [0.362, 3], [0.381, 14], [0.412, 16], [0.484, 4], [0.563, -2], [0.656, 0], [0.756, 14], [0.778, 26], [0.83, 1], [0.849, 0], [0.866, 9], [0.875, 14], [0.896, 26], [0.949, 1], [0.968, 0], [0.984, 9], [1, 2]], abduction: [[0, -3.5], [0.124, -4.1], [0.134, -5.8], [0.164, -6.6], [0.184, -9.6], [0.194, -11.6], [0.204, -15], [0.214, -15.3], [0.229, -17.1], [0.239, -19.6], [0.259, -19.1], [0.279, -20.3], [0.299, -12.3], [0.309, -3.1], [0.319, -3.1], [0.362, 0]], rotation: [[0, 3.4], [0.124, 3.4], [0.134, 1.8], [0.144, 2.5], [0.164, 2.8], [0.174, 1.8], [0.194, 1.3], [0.204, -0.7], [0.214, 0.4], [0.239, -0.4], [0.249, 2], [0.259, 2.6], [0.269, 2.2], [0.279, 0.2], [0.289, 0], [0.299, 2], [0.309, 8.3], [0.319, 2.6], [0.362, 0]] },
      shin_r: { flexion: [[0, 68.3], [0.104, 68.3], [0.134, 73.3], [0.174, 86.5], [0.184, 90.1], [0.194, 92.5], [0.214, 100.2], [0.229, 104.8], [0.239, 109], [0.259, 112.9], [0.279, 105.4], [0.299, 87], [0.309, 74.2], [0.319, 48.8], [0.331, 30], [0.362, 2], [0.656, 2], [0.756, 45], [0.78, 4], [0.83, 3], [0.849, 12], [0.866, 40], [0.875, 45], [0.899, 4], [0.949, 3], [0.968, 12], [0.984, 40], [1, 10]], rotation: [[0, -3.7], [0.124, -3.8], [0.134, -1.2], [0.154, -1.7], [0.174, 1], [0.184, 2.6], [0.194, 7], [0.204, 11.4], [0.214, 11.6], [0.229, 13.2], [0.239, 17.1], [0.249, 20.4], [0.259, 22.3], [0.269, 26], [0.279, 29.1], [0.289, 28.6], [0.299, 21.9], [0.309, 5.6], [0.319, 3.7], [0.362, 0]] },
      foot_r: { dorsiflexion: [[0, 9.2], [0.094, 8.9], [0.104, 8.2], [0.124, 9.7], [0.134, 8.8], [0.144, 8.9], [0.154, 10.8], [0.174, 11.9], [0.184, 12.8], [0.194, 11.2], [0.204, 12], [0.214, 16], [0.249, 13.2], [0.269, 17.7], [0.289, 20.6], [0.299, 19.5], [0.309, 11.5], [0.319, -0.6], [0.362, -42]], inversion: [[0, 0.9], [0.094, -1.9], [0.104, -3.3], [0.114, -2.6], [0.124, -2.8], [0.144, -7.6], [0.154, -5], [0.164, -8], [0.174, -8.2], [0.184, -10.6], [0.194, -20.4], [0.214, -21.1], [0.229, -18.7], [0.239, -15.4], [0.249, -13.9], [0.259, -11.4], [0.299, -5.3], [0.309, -2.7], [0.319, 2.4], [0.362, 4]] },
      toes_r: { extension: [[0, -24.8], [0.104, -24.7], [0.174, -17.6], [0.204, -12.8], [0.214, -11.2], [0.239, 1.5], [0.249, 8.1], [0.269, 17.1], [0.279, 20.2], [0.299, 28.9], [0.309, 35.4], [0.319, 35.4], [0.362, -10]] },
      thigh_l: { flexion: [[0, 121.7], [0.104, 121.5], [0.164, 117.3], [0.174, 115], [0.184, 112.3], [0.198, 104.7], [0.208, 100.7], [0.218, 96.7], [0.25, 0], [0.281, -8], [0.319, -6], [0.362, 3], [0.381, 14], [0.412, 16], [0.484, 4], [0.563, -2], [0.656, 0], [0.756, 14], [0.778, 26], [0.83, 1], [0.849, 0], [0.866, 9], [0.875, 14], [0.896, 26], [0.949, 1], [0.968, 0], [0.984, 9], [1, 2]], abduction: [[0, -8], [0.104, -7.6], [0.174, -13.7], [0.184, -15.6], [0.198, -16.1], [0.218, -17.1], [0.362, 0]], rotation: [[0, -0.2], [0.114, 0.5], [0.174, -0.5], [0.184, -1.5], [0.208, -1.7], [0.218, -1.1], [0.362, 0]] },
      shin_l: { flexion: [[0, 90.6], [0.094, 90.1], [0.164, 100.2], [0.184, 102.4], [0.198, 102.5], [0.218, 104.6], [0.25, 60], [0.281, 60], [0.319, 45], [0.362, 2], [0.656, 2], [0.756, 45], [0.78, 4], [0.83, 3], [0.849, 12], [0.866, 40], [0.875, 45], [0.899, 4], [0.949, 3], [0.968, 12], [0.984, 40], [1, 10]], rotation: [[0, 2.4], [0.104, 2.9], [0.134, 4.8], [0.164, 9.5], [0.184, 15.7], [0.198, 17.6], [0.218, 21.9], [0.362, 0]] },
      foot_l: { dorsiflexion: [[0, 12.8], [0.114, 11.6], [0.134, 12.1], [0.144, 11.7], [0.164, 12], [0.184, 11.3], [0.198, 12], [0.218, 9.1], [0.25, -40], [0.319, -40], [0.362, -42]], inversion: [[0, -1.7], [0.094, -6.3], [0.104, -5.7], [0.114, -6.5], [0.124, -6.2], [0.134, -7.2], [0.144, -10.3], [0.154, -11.7], [0.164, -14.6], [0.174, -20.5], [0.198, -24.1], [0.218, -19.1], [0.362, 4]] },
      toes_l: { extension: [[0, 10], [0.124, 9.4], [0.174, 6.3], [0.184, 5.5], [0.198, 8.9], [0.208, 11.2], [0.218, 14.7], [0.25, 0], [0.362, -10]] },
      upper_arm_r: { flexion: [[0, 95.8], [0.094, 96.3], [0.104, 97.7], [0.114, 89.5], [0.124, 86.8], [0.134, 83.9], [0.2, 120], [0.281, 179], [0.319, 179]], abduction: [[0, 4], [0.104, 4.4], [0.114, 3.3], [0.2, 0], [0.281, -5], [0.319, -5]], horizontal: [[0, 9.9], [0.104, 9.6], [0.114, 12.7], [0.124, 13.3], [0.134, 12.4], [0.281, -14], [0.319, -14]], rotation: [[0, 14.3], [0.094, 14.1], [0.104, 15.9], [0.114, 14], [0.134, 11.9], [0.281, -90], [0.319, -90]] },
      upper_arm_l: { flexion: [[0, 96.1], [0.094, 95.9], [0.104, 97.4], [0.114, 89.3], [0.124, 86.9], [0.134, 83.7], [0.2, 120], [0.281, 179], [0.319, 179]], abduction: [[0, 4.3], [0.104, 4.6], [0.134, 2.8], [0.2, 0], [0.281, -5], [0.319, -5]], horizontal: [[0, 10.1], [0.094, 10.4], [0.104, 9.8], [0.114, 13.3], [0.124, 13.7], [0.134, 12.8], [0.281, -14], [0.319, -14]], rotation: [[0, 14.2], [0.094, 14.4], [0.104, 15], [0.124, 13.2], [0.134, 11.8], [0.281, -90], [0.319, -90]] },
      forearm_r: { flexion: [[0, -3.9], [0.094, -5], [0.104, -5.7], [0.114, 20.5], [0.124, 32.4], [0.134, 37.4], [0.2, 15], [0.281, 12], [0.319, 12]] },
      forearm_l: { flexion: [[0, -4.6], [0.094, -4.1], [0.104, -4.9], [0.114, 20.8], [0.124, 32.1], [0.134, 38], [0.2, 15], [0.281, 12], [0.319, 12]] },
      radius_r: { supination: [[0, -46.4], [0.094, -46.3], [0.104, -47.7], [0.114, -47.9], [0.124, -49.6], [0.134, -51.8], [0.2, -80], [0.281, -89], [0.319, -89]] },
      radius_l: { supination: [[0, -46.5], [0.094, -46.6], [0.114, -48], [0.124, -50.4], [0.134, -51.8], [0.2, -80], [0.281, -89], [0.319, -89]] },
      hand_r: { flexion: [[0, 7.4], [0.094, 8.1], [0.104, 17.3], [0.114, 15.4], [0.124, 20.5], [0.134, 24.4], [0.2, 0], [0.281, 3], [0.319, 3]], deviation: [[0, -4], [0.094, -4.1], [0.104, -7.4], [0.114, -6.8], [0.124, -9.5], [0.134, -13.2], [0.281, 15], [0.319, 15]] },
      hand_l: { flexion: [[0, 7.8], [0.094, 7.6], [0.104, 16.9], [0.114, 15.1], [0.124, 20.7], [0.134, 23.6], [0.2, 0], [0.281, 3], [0.319, 3]], deviation: [[0, -4], [0.094, -3.9], [0.104, -7.6], [0.114, -6.8], [0.124, -10.5], [0.134, -12.9], [0.281, 15], [0.319, 15]] },
    } }],
    musculos: [
      { estabiliza: ['forearm_flexors', 'quads', 'abs', 'lower_back'] },
      { impulsa: ['quads', 'glutes', 'calves'], ayuda: ['hamstrings', 'shoulders', 'lower_back'], estabiliza: ['abs'] },
      { ayuda: ['shoulders', 'triceps'], estabiliza: ['abs', 'deep_core', 'lower_back'] },
      { ayuda: ['shoulders', 'triceps', 'lats'], estabiliza: ['abs', 'deep_core', 'glutes'] },
      { impulsa: ['abs', 'hip_flexors', 'quads'], ayuda: ['glutes', 'lower_back'], estabiliza: ['shoulders'] },
    ],
  },
  // Salida de espalda. Tiempo real 3.0 s: las manos sueltan ~0.55 s después de la señal, los pies despegan
    // 0.21 s más tarde y el vuelo dura ~0.17 s (de Jesus y otros 2015), entrada arqueada y dos patadas de delfín.
  'salida-espalda': {
    vista: 'lateral',
    estela: 'pelvis',
    borde: 'poyete',
    agua: { nivel: 0, ola: false },
    trayecto: {
      y: [[0, -0.1], [0.1, -0.1], [0.183, -0.06], [0.283, 0], [0.317, 0.17], [0.353, 0.27], [0.382, 0.31], [0.41, 0.27], [0.467, 0.08], [0.517, -0.2], [0.583, -0.45], [0.667, -0.58], [0.767, -0.62], [0.883, -0.58], [1, -0.5]],
      z: [[0, 0.6], [0.183, 0.6], [0.283, 0.62], [0.317, 0.62], [0.353, 0.92], [0.41, 1.43], [0.467, 1.85], [0.517, 2.25], [0.583, 2.7], [0.667, 3.15], [0.767, 3.6], [0.883, 4.05], [1, 4.45]],
    },
    grupos: [{ pistas: {
      root: { flexion: [[0, -5], [0.283, -5], [0.323, 15], [0.353, 55], [0.41, 100], [0.483, 128], [0.567, 118], [0.667, 96], [1, 86]], rotation: 180 },
      spine: { flexion: [[0, 25], [0.1, 25], [0.283, 0], [0.323, -30], [0.353, -45], [0.41, -40], [0.483, -20], [0.567, -4], [0.667, 0]] },
      neck: { flexion: [[0, 12], [0.1, 12], [0.283, -20], [0.323, -25], [0.353, -22], [0.567, 2], [0.667, 4]] },
      fingers_01: { flexion: [[0, 280], [0.1, 280], [0.31, 0]] },
      fingers_02: { flexion: [[0, 320], [0.1, 320], [0.31, 0]] },
      thigh_r: { flexion: [[0, 150], [0.11, 150], [0.13, 149.5], [0.16, 148.9], [0.18, 147.8], [0.2, 147.1], [0.24, 144], [0.26, 140.1], [0.27, 139.3], [0.29, 131.6], [0.3, 122.8], [0.31, 110.8], [0.32, 97], [0.33, 83.2], [0.34, 62.6], [0.35, 35.7], [0.38, 0], [0.41, -8], [0.483, 6], [0.567, 0], [0.683, 14], [0.705, 26], [0.758, 1], [0.777, 0], [0.794, 9], [0.803, 14], [0.825, 26], [0.878, 1], [0.897, 0], [0.914, 9], [1, 4]], abduction: [[0, -5.1], [0.15, -4.9], [0.19, -5.9], [0.24, -8.7], [0.26, -11.1], [0.27, -11.6], [0.3, -15.2], [0.31, -14.7], [0.32, -14.8], [0.33, -9.5], [0.34, -2], [0.35, -2], [0.38, 0]], rotation: [[0, 9.9], [0.14, 9.8], [0.16, 10.2], [0.22, 8.8], [0.26, 5.6], [0.27, 5.1], [0.29, 1.6], [0.3, 1.1], [0.31, 1.9], [0.32, 0.8], [0.34, 9.6], [0.35, 2.7], [0.38, 0]] },
      thigh_l: { flexion: [[0, 150], [0.11, 150], [0.13, 149.5], [0.16, 149.4], [0.18, 147.9], [0.21, 146.6], [0.24, 143.9], [0.25, 141.7], [0.27, 139.3], [0.28, 135.4], [0.29, 131.3], [0.3, 122.9], [0.33, 83.4], [0.34, 64], [0.35, 37.7], [0.38, 0], [0.41, -8], [0.483, 6], [0.567, 0], [0.683, 14], [0.705, 26], [0.758, 1], [0.777, 0], [0.794, 9], [0.803, 14], [0.825, 26], [0.878, 1], [0.897, 0], [0.914, 9], [1, 4]], abduction: [[0, -5.1], [0.19, -4.4], [0.23, -7.7], [0.24, -8.5], [0.25, -10.5], [0.27, -11.6], [0.28, -13.6], [0.3, -15.1], [0.32, -14.8], [0.34, 0.6], [0.35, 1.9], [0.38, 0]], rotation: [[0, 9.9], [0.14, 10], [0.16, 11], [0.17, 10.8], [0.19, 11.1], [0.24, 7.8], [0.25, 6.2], [0.27, 5.3], [0.29, 1.3], [0.31, 1.9], [0.32, 1.2], [0.33, 7.1], [0.34, 12.5], [0.38, 0]] },
      shin_r: { flexion: [[0, 102.9], [0.12, 102.8], [0.15, 104.6], [0.18, 104.5], [0.19, 105.5], [0.23, 102.5], [0.25, 98.7], [0.26, 96.2], [0.27, 96.7], [0.28, 93.3], [0.31, 90.2], [0.33, 81.4], [0.34, 68.6], [0.35, 41.8], [0.38, 8], [0.567, 2], [0.683, 45], [0.707, 4], [0.758, 3], [0.777, 12], [0.794, 40], [0.803, 45], [0.827, 4], [0.878, 3], [0.897, 12], [0.914, 40], [1, 12]], rotation: [[0, 2.7], [0.12, 2.5], [0.14, 2.4], [0.16, 5.7], [0.17, 4.6], [0.18, 6.8], [0.19, 5.7], [0.2, 7], [0.24, 11.3], [0.26, 17.6], [0.27, 18.1], [0.28, 22.1], [0.29, 24.2], [0.3, 29.1], [0.31, 31.1], [0.32, 30.4], [0.33, 20.2], [0.34, 4.5], [0.35, 4.2], [0.38, 0]] },
      shin_l: { flexion: [[0, 102.9], [0.12, 102.8], [0.14, 104.3], [0.17, 105], [0.18, 104.6], [0.19, 105.5], [0.21, 104.2], [0.24, 101.1], [0.26, 96.3], [0.27, 96.5], [0.28, 92.6], [0.3, 91.4], [0.32, 87.5], [0.34, 71.1], [0.35, 44.9], [0.38, 8], [0.567, 2], [0.683, 45], [0.707, 4], [0.758, 3], [0.777, 12], [0.794, 40], [0.803, 45], [0.827, 4], [0.878, 3], [0.897, 12], [0.914, 40], [1, 12]], rotation: [[0, 2.7], [0.12, 2.5], [0.14, 2.4], [0.16, 5.3], [0.17, 4.1], [0.18, 6], [0.19, 4.6], [0.2, 6.2], [0.24, 11.2], [0.25, 15.5], [0.26, 18.2], [0.27, 18.8], [0.28, 22.8], [0.29, 24.9], [0.31, 31.6], [0.32, 30.6], [0.33, 18.7], [0.34, -0.1], [0.35, -5], [0.38, 0]] },
      foot_r: { dorsiflexion: [[0, 35], [0.13, 35], [0.16, 31.9], [0.17, 33.4], [0.19, 31], [0.22, 30.8], [0.23, 30.4], [0.26, 32.6], [0.27, 31.6], [0.28, 33.9], [0.3, 35], [0.32, 34.5], [0.33, 26.4], [0.34, 9.9], [0.35, -8.9], [0.38, -42]], inversion: [[0, -8.7], [0.11, -8.5], [0.12, -10], [0.13, -8], [0.15, -7.2], [0.16, -7.9], [0.18, -8.1], [0.19, -6.9], [0.23, -9.1], [0.24, -10.1], [0.25, -13], [0.26, -16], [0.27, -14.8], [0.28, -18.1], [0.29, -19.6], [0.31, -14.1], [0.32, -16.9], [0.33, -12.4], [0.34, -6.7], [0.35, 1.2], [0.38, 4]] },
      foot_l: { dorsiflexion: [[0, 35], [0.13, 35], [0.15, 32.7], [0.16, 31.3], [0.17, 32.5], [0.19, 31.4], [0.21, 31.1], [0.23, 30.7], [0.25, 32.3], [0.27, 31.4], [0.28, 34.5], [0.31, 35], [0.32, 34.1], [0.33, 26.8], [0.35, -11.6], [0.38, -42]], inversion: [[0, -8.7], [0.11, -8.6], [0.12, -10.1], [0.13, -8.1], [0.16, -7.4], [0.18, -8.7], [0.19, -7.9], [0.24, -10.7], [0.25, -13.9], [0.26, -15.9], [0.27, -15.1], [0.28, -19.1], [0.29, -20.8], [0.3, -16.6], [0.31, -14.6], [0.32, -16.7], [0.33, -13.4], [0.34, -5.2], [0.35, 2.3], [0.38, 4]] },
      toes_r: { extension: [[0, 12.6], [0.11, 12.5], [0.12, 13.2], [0.13, 13.3], [0.16, 17], [0.17, 16.5], [0.18, 18], [0.21, 18.9], [0.24, 18.5], [0.26, 17.5], [0.27, 18.4], [0.28, 16.9], [0.29, 17.1], [0.3, 20.1], [0.31, 24], [0.32, 19.8], [0.33, 25.1], [0.34, 29.6], [0.35, 27.2], [0.38, -10]] },
      toes_l: { extension: [[0, 12.6], [0.11, 12.5], [0.12, 13.2], [0.13, 13.3], [0.15, 15.9], [0.16, 17.3], [0.17, 17.1], [0.19, 19], [0.24, 18.6], [0.25, 17.4], [0.27, 18.4], [0.28, 16.2], [0.29, 16.9], [0.3, 20.1], [0.31, 23.9], [0.32, 20], [0.33, 25.7], [0.34, 31.7], [0.35, 30.1], [0.38, -10]] },
      upper_arm_r: { flexion: [[0, 101.2], [0.11, 101], [0.13, 99.6], [0.14, 98.3], [0.15, 98.3], [0.16, 96.9], [0.19, 96.3], [0.24, 100.3], [0.26, 99.5], [0.27, 99.6], [0.28, 97.9], [0.323, 150], [0.353, 179]], abduction: [[0, 22], [0.16, 22.4], [0.18, 24.7], [0.24, 29.3], [0.28, 29.8], [0.323, 40], [0.353, -5]], horizontal: [[0, -14], [0.11, -13.6], [0.13, -13.6], [0.14, -13.6], [0.15, -16.8], [0.18, -17.8], [0.21, -16.6], [0.25, -11.5], [0.26, -9.3], [0.27, -7.8], [0.28, -5.8], [0.353, -14]], rotation: [[0, -22.9], [0.12, -22.4], [0.13, -23.1], [0.14, -23.5], [0.15, -28], [0.16, -29.4], [0.2, -44], [0.24, -62.6], [0.25, -66.9], [0.26, -70.3], [0.27, -76.6], [0.28, -80.7], [0.353, -90]] },
      upper_arm_l: { flexion: [[0, 101.3], [0.11, 101], [0.14, 98.3], [0.15, 98.2], [0.17, 97], [0.2, 96.6], [0.24, 100.1], [0.27, 99.6], [0.28, 97.9], [0.323, 150], [0.353, 179]], abduction: [[0, 22.8], [0.14, 22.2], [0.17, 24.7], [0.18, 26.3], [0.23, 28.9], [0.28, 29.4], [0.323, 40], [0.353, -5]], horizontal: [[0, -12.6], [0.11, -13.3], [0.14, -13.2], [0.15, -16.2], [0.18, -17.1], [0.22, -15.5], [0.27, -8.2], [0.28, -6.2], [0.353, -14]], rotation: [[0, -22.7], [0.12, -22.5], [0.13, -23.1], [0.14, -23.3], [0.15, -28], [0.16, -30.6], [0.18, -37.8], [0.2, -43.5], [0.24, -62.2], [0.26, -70.5], [0.28, -80.9], [0.353, -90]] },
      forearm_r: { flexion: [[0, 85.3], [0.15, 85.1], [0.19, 82.1], [0.22, 74.5], [0.27, 55.3], [0.28, 51.4], [0.323, 20], [0.353, 12]] },
      forearm_l: { flexion: [[0, 85.3], [0.16, 84.9], [0.2, 79.9], [0.24, 67.3], [0.27, 55.2], [0.28, 51.4], [0.323, 20], [0.353, 12]] },
      radius_r: { supination: [[0, -102.8], [0.11, -102.6], [0.13, -101], [0.14, -100.2], [0.15, -97.2], [0.16, -96.5], [0.17, -94.5], [0.18, -91], [0.2, -85.1], [0.21, -81.4], [0.22, -78.5], [0.23, -74.5], [0.24, -71.3], [0.27, -60.5], [0.28, -58], [0.323, -60], [0.353, -89]] },
      radius_l: { supination: [[0, -103.1], [0.12, -102.3], [0.14, -100.5], [0.15, -97.2], [0.16, -96.3], [0.2, -85.5], [0.21, -81.1], [0.27, -60.5], [0.28, -58], [0.323, -60], [0.353, -89]] },
      hand_r: { flexion: [[0, 28.2], [0.1, 28.4], [0.12, 30.1], [0.13, 30.2], [0.14, 30.8], [0.15, 28.1], [0.17, 27.2], [0.19, 26], [0.24, 24.9], [0.26, 24.5], [0.27, 22.8], [0.28, 21.5], [0.323, 0], [0.353, 3]], deviation: [[0, 10.9], [0.11, 11.1], [0.12, 12.6], [0.15, 12.6], [0.16, 11.5], [0.17, 11.4], [0.18, 12.4], [0.21, 13], [0.26, 10.9], [0.28, 7.1], [0.353, 15]] },
      hand_l: { flexion: [[0, 29.1], [0.1, 28.4], [0.12, 29.8], [0.13, 30], [0.14, 31], [0.15, 27.7], [0.18, 25.3], [0.2, 26.3], [0.25, 24.7], [0.26, 24.5], [0.27, 22.7], [0.28, 21.3], [0.323, 0], [0.353, 3]], deviation: [[0, 11.3], [0.11, 11.1], [0.12, 12.1], [0.13, 12.1], [0.14, 12.8], [0.16, 11.6], [0.2, 12.6], [0.21, 13.7], [0.22, 12.9], [0.26, 10.9], [0.28, 6.9], [0.353, 15]] },
    } }],
    musculos: [
      { impulsa: ['biceps', 'forearm_flexors'], estabiliza: ['quads', 'calves', 'abs'] },
      { impulsa: ['lower_back', 'neck'], ayuda: ['biceps', 'forearm_flexors'], estabiliza: ['quads', 'calves'] },
      { impulsa: ['quads', 'glutes', 'calves'], ayuda: ['shoulders', 'triceps', 'lower_back'], estabiliza: ['abs'] },
      { impulsa: ['lower_back', 'glutes'], ayuda: ['shoulders', 'hamstrings'], estabiliza: ['abs'] },
      { ayuda: ['shoulders', 'triceps', 'lats'], estabiliza: ['abs', 'deep_core', 'glutes'] },
      { impulsa: ['abs', 'hip_flexors', 'quads'], ayuda: ['glutes', 'lower_back'], estabiliza: ['shoulders'] },
    ],
  },
  // Viraje de voltereta (crol). Tiempo real 3.2 s: llega boca abajo, barbilla al pecho y voltea en bolita,
    // apoya los pies boca arriba a la altura de la T con las rodillas dobladas, empuja en flecha y gira a boca abajo
    // deslizándose (USMS; David y otros 2022).
  'viraje-voltereta': {
    vista: 'lateral',
    estela: 'pelvis',
    borde: 'pared',
    agua: { nivel: 0, ola: false },
    trayecto: {
      y: [[0, -0.22], [0.156, -0.24], [0.194, -0.2], [0.266, -0.08], [0.328, -0.18], [0.391, -0.36], [0.438, -0.38], [0.594, -0.42], [0.719, -0.38], [0.859, -0.33], [1, -0.28]],
      z: [[0, 2.9], [0.156, 2], [0.266, 1.35], [0.328, 0.95], [0.391, 0.62], [0.438, 0.72], [0.494, 1.15], [0.594, 1.95], [0.719, 2.75], [0.859, 3.45], [1, 4.05]],
    },
    grupos: [{ pistas: {
      root: { flexion: [[0, -90], [0.194, -110], [0.287, -175], [0.344, -235], [0.391, -262], [0.494, -270]], rotation: [[0, 180], [0.494, 160], [0.625, 80], [0.75, 0]], side_bend: [[0, 0]] },
      pelvis: { flexion: [[0, 0]] },
      spine: { flexion: [[0, 0], [0.194, 20], [0.287, 50], [0.344, 30], [0.391, 4], [0.494, 0]] },
      neck: { flexion: [[0, -2], [0.156, 4], [0.194, 30], [0.287, 35], [0.344, 20], [0.391, 6], [0.494, 4]] },
      thigh_r: { flexion: [[0, 0], [0.016, -8], [0.078, 8], [0.141, -8], [0.194, 18], [0.225, 25], [0.287, 120], [0.344, 110], [0.391, 45.9], [0.401, 49.9], [0.411, 51.8], [0.431, 50.5], [0.441, 48], [0.451, 42.7], [0.461, 34.7], [0.471, 21.4], [0.494, 0], [0.766, -8], [0.82, 8], [0.875, -8], [0.93, 8], [0.984, -8]], abduction: [[0, 0], [0.401, -3], [0.431, -3.8], [0.451, -1.8], [0.461, -1.8], [0.471, -0.8]], rotation: [[0.391, 9.6], [0.431, 9.2], [0.441, 8.3], [0.451, 8.3], [0.461, 6.7], [0.471, 6.4]] },
      thigh_l: { flexion: [[0, 0], [0.016, 8], [0.078, -8], [0.141, 8], [0.194, 18], [0.225, 25], [0.287, 120], [0.344, 110], [0.391, 42.6], [0.401, 46.2], [0.411, 47.8], [0.431, 46], [0.451, 38.7], [0.461, 30.8], [0.471, 18.5], [0.494, 0], [0.766, 8], [0.82, -8], [0.875, 8], [0.93, -8], [0.984, 8]], abduction: [[0, 0], [0.401, -2.7], [0.421, -2.1], [0.441, -1.1], [0.461, 3.1], [0.471, 3.1]], rotation: [[0.391, 12.2], [0.421, 11.6], [0.441, 9.8], [0.451, 9.9], [0.461, 11.5], [0.471, 10.5]] },
      shin_r: { flexion: [[0, 8], [0.016, 18], [0.078, 6], [0.141, 18], [0.194, 40], [0.225, 5], [0.287, 135], [0.344, 125], [0.391, 111.7], [0.401, 111.8], [0.421, 106.6], [0.441, 92.8], [0.451, 80.6], [0.461, 63.6], [0.471, 37.5], [0.494, 4], [0.766, 18], [0.82, 6], [0.875, 18], [0.93, 6], [0.984, 18]], rotation: [[0.391, 4.1], [0.401, 3.7], [0.411, 4.4], [0.421, 4.2], [0.431, 5.7], [0.441, 4.7], [0.451, 4.9], [0.461, 7.2], [0.471, 10.6]] },
      shin_l: { flexion: [[0, 8], [0.016, 6], [0.078, 18], [0.141, 6], [0.194, 40], [0.225, 5], [0.287, 135], [0.344, 125], [0.391, 110.3], [0.401, 109.9], [0.411, 108.6], [0.431, 99.1], [0.441, 91], [0.451, 79.6], [0.461, 62.9], [0.471, 38.6], [0.494, 4], [0.766, 6], [0.82, 18], [0.875, 6], [0.93, 18], [0.984, 6]], rotation: [[0.391, 10.2], [0.401, 13.2], [0.411, 12.8], [0.421, 14.6], [0.441, 16.5], [0.451, 16.1], [0.461, 17.1], [0.471, 21.8]] },
      foot_r: { dorsiflexion: [[0, -42], [0.287, -30], [0.391, 9.9], [0.401, 6.7], [0.421, 1.9], [0.431, -2.4], [0.451, -16.4], [0.461, -25], [0.471, -35.3], [0.494, -42]], inversion: [[0, 4], [0.391, 6.8], [0.401, 7.2], [0.421, 4.8], [0.431, 3.5], [0.441, 4.8], [0.451, 4.8], [0.471, 6.7]] },
      foot_l: { dorsiflexion: [[0, -42], [0.287, -30], [0.391, 9], [0.401, 5.6], [0.421, 3.2], [0.441, -7.1], [0.451, -15.2], [0.461, -23.4], [0.471, -34.9], [0.494, -42]], inversion: [[0, 4], [0.391, 8.2], [0.401, 6.3], [0.411, 6.7], [0.421, 3.4], [0.441, 3.9], [0.451, 5.4], [0.461, 6], [0.471, 9.5]] },
      toes_r: { extension: [[0, -10], [0.391, 7.9], [0.411, 8.4], [0.431, 7.1], [0.441, 6.7], [0.461, 1.7], [0.471, -3.5], [0.494, -10]] },
      toes_l: { extension: [[0, -10], [0.391, 8.2], [0.401, 8.7], [0.431, 6.3], [0.451, 4.4], [0.461, 1.9], [0.471, -2.1], [0.494, -10]] },
      upper_arm_r: { abduction: [[0, 168], [0.078, 60], [0.156, 4], [0.287, 10], [0.391, -5], [0.494, -5]], horizontal: [[0, 6], [0.156, 0], [0.287, 0], [0.391, -14], [0.494, -14]], rotation: [[0, -6], [0.156, 0], [0.287, 0], [0.391, -90], [0.494, -90]], flexion: [[0, 0], [0.078, 80], [0.156, -6], [0.287, 90], [0.391, 179], [0.494, 179]] },
      forearm_r: { flexion: [[0, 4], [0.078, 60], [0.156, 8], [0.287, 70], [0.391, 30], [0.494, 12]] },
      radius_r: { supination: [[0, -80], [0.156, -80], [0.391, -89], [0.494, -89]] },
      hand_r: { flexion: [[0, 4], [0.156, 0], [0.391, 3], [0.494, 3]] },
      upper_arm_l: { abduction: [[0, 4], [0.287, 10], [0.391, -5], [0.494, -5]], horizontal: [[0, 0], [0.287, 0], [0.391, -14], [0.494, -14]], rotation: [[0, 0], [0.287, 0], [0.391, -90], [0.494, -90]], flexion: [[0, -6], [0.287, 90], [0.391, 179], [0.494, 179]] },
      forearm_l: { flexion: [[0, 8], [0.287, 70], [0.391, 30], [0.494, 12]] },
      radius_l: { supination: [[0, -80], [0.391, -89], [0.494, -89]] },
      hand_l: { flexion: [[0, 0], [0.391, 3], [0.494, 3]] },
      hand: { deviation: 15 },
    } }],
    musculos: [
      { impulsa: ['lats', 'triceps'], ayuda: ['hip_flexors', 'quads'], estabiliza: ['abs'] },
      { impulsa: ['abs', 'hip_flexors', 'neck'], ayuda: ['hamstrings', 'obliques'], estabiliza: ['shoulders', 'deep_core'] },
      { impulsa: ['quads', 'glutes', 'calves'], ayuda: ['hamstrings', 'shoulders'], estabiliza: ['abs', 'deep_core'] },
      { impulsa: ['obliques', 'deep_core'], ayuda: ['shoulders', 'triceps'], estabiliza: ['abs', 'glutes'] },
      { impulsa: ['hip_flexors', 'quads'], ayuda: ['glutes', 'hamstrings'], estabiliza: ['abs', 'shoulders'] },
    ],
  },
  // Viraje abierto (pecho y mariposa). Tiempo real 3.2 s: toca con las dos manos a la vez, recoge las rodillas,
    // gira de costado con un brazo por debajo del agua y el otro por encima, apoya los pies hundido y de costado y
    // se impulsa girando a boca abajo (USMS). No incluye la brazada submarina de pecho que sigue.
  'viraje-abierto': {
    vista: 'lateral',
    estela: 'pelvis',
    borde: 'pared',
    agua: { nivel: 0, ola: false },
    trayecto: {
      y: [[0, -0.2], [0.141, -0.15], [0.188, -0.12], [0.25, -0.14], [0.297, -0.3], [0.35, -0.52], [0.406, -0.54], [0.453, -0.52], [0.719, -0.47], [0.859, -0.42], [1, -0.38]],
      z: [[0, 2], [0.141, 1.12], [0.188, 0.78], [0.25, 0.52], [0.297, 0.56], [0.35, 0.62], [0.406, 0.8], [0.453, 1.12], [0.563, 1.9], [0.719, 2.7], [0.859, 3.2], [1, 3.55]],
    },
    grupos: [{ pistas: {
      root: { flexion: [[0, -90], [0.094, -88], [0.141, -70], [0.194, -15], [0.25, -5], [0.306, 20], [0.35, 78], [0.453, 90], [1, 88]], rotation: [[0, 180], [0.25, 160], [0.306, 125], [0.35, 100], [0.453, 65], [0.656, 0]], side_bend: [[0, 0]] },
      pelvis: { flexion: [[0, 0]] },
      spine: { flexion: [[0, 0], [0.194, 15], [0.306, 10], [0.35, 6], [0.453, 0]] },
      neck: { flexion: [[0, -2], [0.094, -6], [0.141, -14], [0.194, -10], [0.306, 10], [0.35, 6], [0.453, 4]] },
      thigh_r: { flexion: [[0, 0], [0.194, 80], [0.25, 120], [0.35, 61.1], [0.36, 57.6], [0.37, 52.6], [0.38, 48.8], [0.41, 34.2], [0.42, 25.8], [0.453, 0]], abduction: [[0, 0], [0.35, -30], [0.36, -27.7], [0.37, -21.6], [0.38, -18.9], [0.39, -12.8], [0.41, -8.4], [0.42, -4.5]], rotation: [[0, 0], [0.35, 20.6], [0.36, 16.9], [0.37, 16.4], [0.38, 14.1], [0.39, 15.3], [0.4, 14.1], [0.41, 13.9], [0.42, 17.3]] },
      thigh_l: { flexion: [[0, 0], [0.194, 80], [0.25, 120], [0.35, 51.8], [0.36, 50.7], [0.39, 43.7], [0.41, 35.6], [0.42, 28.3], [0.453, 0]], abduction: [[0, 0], [0.35, -1.2], [0.36, -2.3], [0.37, -4.9], [0.4, -5.8], [0.42, -3.5]], rotation: [[0, 0], [0.35, 19], [0.38, 19.4], [0.41, 20.8], [0.42, 22.6]] },
      shin_r: { flexion: [[0, 4], [0.194, 90], [0.25, 130], [0.35, 109.4], [0.38, 96.8], [0.4, 82.5], [0.41, 72.9], [0.42, 58.2], [0.453, 4]], rotation: [[0.35, -17.2], [0.36, -17.6], [0.37, -19.5], [0.38, -20.1], [0.4, -22.6], [0.41, -21.1], [0.42, -22.3]] },
      shin_l: { flexion: [[0, 4], [0.194, 90], [0.25, 130], [0.35, 111.8], [0.38, 98.1], [0.4, 83.9], [0.41, 74.2], [0.42, 60.1], [0.453, 4]], rotation: [[0.35, 17.1], [0.37, 21.4], [0.39, 25], [0.4, 27.4], [0.41, 28.6], [0.42, 30.2]] },
      foot_r: { dorsiflexion: [[0, -42], [0.25, -10], [0.35, -3.4], [0.36, -11.3], [0.37, -15.6], [0.39, -26.5], [0.4, -32.8], [0.41, -38.4], [0.42, -45.3], [0.453, -42]], inversion: [[0, 4], [0.35, 9.9], [0.36, 12.4], [0.37, 11.8], [0.38, 12], [0.39, 10.8], [0.4, 12.6], [0.41, 8.3], [0.42, 5.1]] },
      foot_l: { dorsiflexion: [[0, -42], [0.25, -10], [0.35, 3.7], [0.36, -3.2], [0.37, -5.7], [0.39, -13.5], [0.41, -24.3], [0.42, -30.3], [0.453, -42]], inversion: [[0, 4], [0.35, 13.5], [0.36, 15.4], [0.37, 14.6], [0.38, 14.7], [0.4, 13.1], [0.42, 13.1]] },
      toes_r: { extension: [[0, -10], [0.25, 0], [0.35, -8.5], [0.36, -8.5], [0.37, -10.8], [0.38, -11.9], [0.39, -14.2], [0.4, -15.4], [0.41, -17.6], [0.42, -21], [0.453, -10]] },
      toes_l: { extension: [[0, -10], [0.25, 0], [0.35, 1.4], [0.36, 2.5], [0.37, 1.3], [0.41, -1.7], [0.453, -10]] },
      upper_arm_r: { horizontal: [[0, -14], [0.141, -1.9], [0.151, -2.7], [0.171, 4.5], [0.191, 15.7], [0.25, 0], [0.35, -14], [0.453, -14]], flexion: [[0, 179], [0.141, 162.6], [0.151, 135], [0.161, 112.4], [0.171, 95.2], [0.181, 84.9], [0.191, 78.2], [0.25, 20], [0.306, 140], [0.35, 179], [0.453, 179]], abduction: [[0, -5], [0.151, 0], [0.161, 1.2], [0.171, 0.2], [0.191, 0.8], [0.25, 35], [0.306, 10], [0.35, -5], [0.453, -5]], rotation: [[0, -90], [0.141, -27], [0.151, -27.2], [0.161, -35.2], [0.171, -36.4], [0.181, -33.4], [0.191, -29.6], [0.25, 0], [0.35, -90], [0.453, -90]] },
      upper_arm_l: { horizontal: [[0, -14], [0.151, -6.1], [0.161, -7.9], [0.171, -1.1], [0.181, 0.4], [0.191, 1.5], [0.201, 1.1], [0.211, -2.3], [0.221, -5.4], [0.231, -10.1], [0.241, -14.1], [0.251, -12.9], [0.261, -15.2], [0.271, -19.1], [0.306, 0], [0.35, -14], [0.453, -14]], flexion: [[0, 179], [0.141, 167.7], [0.151, 140.8], [0.161, 116], [0.171, 97.8], [0.181, 80.4], [0.191, 70], [0.201, 59.2], [0.221, 37.1], [0.231, 30.4], [0.241, 22.8], [0.251, 18.4], [0.261, 17.6], [0.271, 16.9], [0.306, 60], [0.35, 179], [0.453, 179]], abduction: [[0, -5], [0.141, 8.8], [0.151, 17.7], [0.161, 21.8], [0.171, 29.6], [0.181, 25.6], [0.191, 23.1], [0.211, 24.2], [0.221, 26.1], [0.231, 28.7], [0.241, 26.6], [0.271, 29.9], [0.306, 100], [0.35, -5], [0.453, -5]], rotation: [[0, -90], [0.151, -44.6], [0.161, -49.3], [0.171, -58.4], [0.181, -54.2], [0.191, -52.9], [0.201, -48.9], [0.221, -43.9], [0.231, -46.8], [0.241, -41.7], [0.251, -37], [0.261, -35.5], [0.271, -33.9], [0.306, 0], [0.35, -90], [0.453, -90]] },
      forearm_r: { flexion: [[0, 6], [0.141, 17], [0.151, 40.2], [0.161, 44.9], [0.171, 34.3], [0.181, 17.8], [0.191, 7.5], [0.25, 60], [0.306, 30], [0.35, 25], [0.453, 12]] },
      forearm_l: { flexion: [[0, 6], [0.141, 19.8], [0.151, 46.2], [0.161, 55.6], [0.171, 51.8], [0.181, 40.2], [0.191, 31.2], [0.201, 34], [0.211, 46.2], [0.221, 58.4], [0.241, 73.9], [0.271, 71.4], [0.306, 120], [0.35, 25], [0.453, 12]] },
      radius_r: { supination: [[0, -89], [0.141, -85.8], [0.151, -82], [0.161, -83], [0.171, -86.9], [0.191, -99.2], [0.25, -80], [0.35, -89], [0.453, -89]] },
      radius_l: { supination: [[0, -89], [0.141, -89.7], [0.151, -85.1], [0.171, -84.9], [0.181, -88.8], [0.191, -89.8], [0.201, -89.3], [0.211, -89.3], [0.231, -86.2], [0.241, -87.6], [0.271, -84.2], [0.306, -80], [0.35, -89], [0.453, -89]] },
      hand_r: { flexion: [[0, 3], [0.141, -23.7], [0.151, -28.6], [0.161, -37.1], [0.171, -42.3], [0.181, -46.3], [0.191, -45.5], [0.25, 0], [0.35, 3], [0.453, 3]], deviation: [[0, 15], [0.141, -7.7], [0.151, -5.3], [0.161, -9.6], [0.171, -20.4], [0.181, -25], [0.191, -25], [0.25, 0], [0.35, 15], [0.453, 15]] },
      hand_l: { flexion: [[0, 3], [0.141, -26.4], [0.151, -33.7], [0.161, -45.8], [0.171, -56.3], [0.201, -66.3], [0.211, -67.2], [0.221, -69.2], [0.231, -71.5], [0.241, -68], [0.251, -66.1], [0.261, -63.4], [0.271, -61.6], [0.306, 0], [0.35, 3], [0.453, 3]], deviation: [[0, 15], [0.141, 2.3], [0.151, 7.9], [0.161, 7.4], [0.181, -2.7], [0.191, -5.3], [0.201, -7.3], [0.211, -6.2], [0.221, -6.2], [0.231, -5.6], [0.241, -7.5], [0.251, -8.3], [0.271, -3.6], [0.35, 15], [0.453, 15]] },
    } }],
    musculos: [
      { impulsa: ['chest', 'triceps'], ayuda: ['shoulders'], estabiliza: ['abs'] },
      { impulsa: ['abs', 'hip_flexors'], ayuda: ['biceps', 'lats', 'hamstrings'], estabiliza: ['deep_core'] },
      { impulsa: ['obliques', 'triceps', 'shoulders'], ayuda: ['lats', 'abs'], estabiliza: ['deep_core'] },
      { impulsa: ['quads', 'glutes', 'calves'], ayuda: ['hamstrings', 'shoulders'], estabiliza: ['abs', 'obliques'] },
      { ayuda: ['shoulders', 'triceps', 'obliques'], estabiliza: ['abs', 'deep_core', 'glutes'] },
    ],
  },
}

/** Nombres en español de los grupos musculares que se resaltan. */
export const NOMBRE_GRUPO: Record<string, string> = {
  neck: 'Cuello', traps: 'Trapecio', shoulders: 'Deltoides', rotator_cuff: 'Manguito rotador',
  chest: 'Pectoral', serratus: 'Serrato', biceps: 'Bíceps', triceps: 'Tríceps',
  forearm_flexors: 'Flexores del antebrazo', abs: 'Recto abdominal', obliques: 'Oblicuos',
  lats: 'Dorsal ancho', upper_back: 'Espalda alta', lower_back: 'Lumbares', glutes: 'Glúteos',
  hip_flexors: 'Flexores de cadera', quads: 'Cuádriceps', hamstrings: 'Isquiotibiales', calves: 'Pantorrillas',
  adductors: 'Aductores', hip_abductors: 'Abductores de cadera', shins: 'Tibial anterior', deep_core: 'Core profundo',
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

/**
 * Valor de una pista en `t` (0-1): Hermite monótona por las claves, sin frenar entre ellas. Periódica salvo
 * `unaVez`: entonces antes de la primera clave y después de la última se queda quieta en ellas.
 */
export function valorPista(pista: Pista, t: number, unaVez = false): number {
  if (typeof pista === 'number') return pista
  const n = pista.length
  if (n === 1) return pista[0][1]
  if (unaVez && t <= pista[0][0]) return pista[0][1]
  if (unaVez && t >= pista[n - 1][0]) return pista[n - 1][1]
  const u = unaVez ? t : frac(t)
  let i = n - 1
  for (let k = 0; k < n; k++) if (pista[k][0] <= u) i = k
  // Cuatro claves alrededor del tramo, con sus tiempos desenrollados para que crezcan. Sin repetición, las de los
  // extremos se copian un segundo antes y después: la curva sale de la primera y llega a la última sin velocidad.
  const clave = (k: number): [number, number] => {
    if (unaVez) {
      const [tk, vk] = pista[Math.min(Math.max(k, 0), n - 1)]
      return [tk + (k < 0 ? -1 : k >= n ? 1 : 0), vk]
    }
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
  const unaVez = !!mov.trayecto
  for (const g of mov.grupos) {
    const tau = unaVez ? t : frac(t * (g.vueltas ?? 1) + (g.desfase ?? 0))
    for (const [joint, dofs] of Object.entries(g.pistas)) {
      for (const [dof, pista] of Object.entries(dofs)) {
        if (!pares.has(joint)) { sumar(joint, dof, valorPista(pista, tau, unaVez)); continue }
        sumar(`${joint}_r`, dof, valorPista(pista, tau, unaVez))
        sumar(`${joint}_l`, dof, valorPista(pista, tau + (g.izquierdo ?? 0), unaVez))
      }
    }
  }
  return out
}

/** Dónde va la pelvis en el instante `t` (0-1), si el cuerpo entero se mueve (salidas y virajes). */
export function pelvisEn(mov: Movimiento3D, t: number): { y: number; z: number } | null {
  return mov.trayecto ? { y: valorPista(mov.trayecto.y, t, true), z: valorPista(mov.trayecto.z, t, true) } : null
}
