'use client'

// ============================================================
// FAROS — Zona Virtual · escenas de las animaciones nativas
// Esquemas en SVG, calculados (no videos): cada escena recibe `t`, el
// avance dentro del ciclo (0 a 1), y dibuja ese instante. El reproductor
// (index.tsx) mueve `t` con requestAnimationFrame, así que se pueden
// pausar, arrastrar y ver en cámara lenta. Lienzo común: 640 × 360.
// Son diagramas didácticos, no representaciones anatómicas exactas.
// Espalda, pecho, mariposa y sus patadas usan siluetas calculadas con el
// esqueleto del modelo 3D (siluetas.json, de scripts/cuerpo3d.mjs).
// ============================================================

import type { ReactNode } from 'react'
import type { AnimacionId } from '@/lib/virtual/tipos'
import SILUETAS from './siluetas.json'

type Pt = [number, number]

const SULFURO = '#e6ff00'
const AGUA = '#3987e5'
const CUERPO = 'rgba(255,255,255,0.16)'
const CUERPO_LINEA = 'rgba(255,255,255,0.38)'
const GUIA = 'rgba(255,255,255,0.2)'

export interface FaseAnimacion {
  /** Fin de la fase dentro del ciclo (0-1, acumulado). */
  hasta: number
  nombre: string
  texto: string
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const suave = (t: number) => t * t * (3 - 2 * t)

function bezier([p0, p1, p2, p3]: [Pt, Pt, Pt, Pt], t: number): Pt {
  const u = 1 - t
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]
}

function Lienzo({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 640 360" className="w-full h-auto block" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
      <rect width="640" height="360" fill="#0c0c0c" />
      {children}
    </svg>
  )
}

// ── Ciclo de brazada de crol (vista lateral; el nadador avanza hacia la derecha) ──

const LINEA_AGUA = 150
const HOMBRO: Pt = [388, 176]
const BRAZO = 80
const ANTEBRAZO = 84

// Una curva por fase: así cada fase se resalta y dura lo que debe (el recobro es rápido, el tirón no).
const TRAYECTORIA: { hasta: number; p: [Pt, Pt, Pt, Pt] }[] = [
  { hasta: 0.12, p: [[500, 148], [506, 165], [498, 186], [488, 200]] },   // entrada
  { hasta: 0.30, p: [[488, 200], [478, 222], [455, 240], [428, 242]] },   // agarre
  { hasta: 0.55, p: [[428, 242], [395, 246], [355, 244], [322, 232]] },   // tirón
  { hasta: 0.72, p: [[322, 232], [292, 222], [258, 200], [236, 168]] },   // empuje
  { hasta: 1.0,  p: [[236, 168], [250, 78], [470, 54], [500, 148]] },     // recobro (por el aire)
]

export const FASES_BRAZADA: FaseAnimacion[] = [
  { hasta: 0.12, nombre: 'Entrada', texto: 'La mano entra al agua frente al hombro, con los dedos primero y el codo alto.' },
  { hasta: 0.30, nombre: 'Agarre', texto: 'Estira el brazo hacia adelante y flexiona la muñeca y el codo para "agarrar" el agua con el antebrazo.' },
  { hasta: 0.55, nombre: 'Tirón', texto: 'Con el codo alto, lleva la mano bajo el cuerpo: aquí está la mayor parte de la propulsión.' },
  { hasta: 0.72, nombre: 'Empuje', texto: 'Termina el movimiento empujando el agua hacia atrás hasta extender el brazo junto al muslo.' },
  { hasta: 1.0,  nombre: 'Recobro', texto: 'Saca la mano por la cadera y llévala relajada al frente con el codo alto, para volver a entrar.' },
]

function posicionMano(t: number): { punto: Pt; indice: number } {
  let desde = 0
  for (let i = 0; i < TRAYECTORIA.length; i++) {
    const s = TRAYECTORIA[i]
    if (t <= s.hasta) return { punto: bezier(s.p, (t - desde) / (s.hasta - desde)), indice: i }
    desde = s.hasta
  }
  return { punto: TRAYECTORIA[0].p[0], indice: 0 }
}

/** Codo por cinemática inversa de dos huesos; se toma la solución más alta (codo alto, como en la técnica correcta). */
function codoPara(mano: Pt): { codo: Pt; mano: Pt } {
  const dx = mano[0] - HOMBRO[0]
  const dy = mano[1] - HOMBRO[1]
  const alcance = BRAZO + ANTEBRAZO - 0.5
  const d0 = Math.hypot(dx, dy)
  const k = d0 > alcance ? alcance / d0 : 1
  const d = d0 * k
  const cos = (BRAZO * BRAZO + d * d - ANTEBRAZO * ANTEBRAZO) / (2 * BRAZO * d)
  const delta = Math.acos(Math.max(-1, Math.min(1, cos)))
  const base = Math.atan2(dy, dx)
  const candidatos = [base - delta, base + delta].map((a): Pt => [HOMBRO[0] + BRAZO * Math.cos(a), HOMBRO[1] + BRAZO * Math.sin(a)])
  return { codo: candidatos[0][1] < candidatos[1][1] ? candidatos[0] : candidatos[1], mano: [HOMBRO[0] + dx * k, HOMBRO[1] + dy * k] }
}

const trazoCompleto = (idx?: number) =>
  TRAYECTORIA.map((s, i) => ({ s, i }))
    .filter(({ i }) => idx === undefined || i === idx)
    .map(({ s, i }) => `${idx === undefined && i > 0 ? '' : `M${s.p[0][0]} ${s.p[0][1]} `}C${s.p[1][0]} ${s.p[1][1]} ${s.p[2][0]} ${s.p[2][1]} ${s.p[3][0]} ${s.p[3][1]}`)
    .join(' ')

export function EscenaBrazadaCrol({ t }: { t: number }) {
  const { punto, indice } = posicionMano(t)
  const { codo, mano } = codoPara(punto)

  return (
    <Lienzo>
      {/* agua */}
      <rect x="0" y={LINEA_AGUA} width="640" height={360 - LINEA_AGUA} fill={AGUA} opacity="0.09" />
      <line x1="0" x2="640" y1={LINEA_AGUA} y2={LINEA_AGUA} stroke={AGUA} strokeOpacity="0.7" strokeWidth="1.5" />

      {/* cuerpo: piernas, tronco y cabeza (mira hacia abajo) */}
      <line x1="226" y1="182" x2="118" y2="196" stroke={CUERPO} strokeWidth="14" strokeLinecap="round" />
      <ellipse cx="318" cy="178" rx="104" ry="18" fill={CUERPO} stroke={CUERPO_LINEA} />
      <circle cx="444" cy="174" r="20" fill={CUERPO} stroke={CUERPO_LINEA} />

      {/* trayectoria de la mano, con la fase actual resaltada */}
      <path d={trazoCompleto()} fill="none" stroke={GUIA} strokeWidth="2" strokeLinecap="round" />
      <path d={trazoCompleto(indice)} fill="none" stroke={SULFURO} strokeWidth="3.5" strokeLinecap="round" />

      {/* brazo */}
      <polyline points={`${HOMBRO[0]},${HOMBRO[1]} ${codo[0]},${codo[1]} ${mano[0]},${mano[1]}`} fill="none" stroke={SULFURO} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
      <circle cx={HOMBRO[0]} cy={HOMBRO[1]} r="7" fill="#0c0c0c" stroke={SULFURO} strokeWidth="3" />
      <circle cx={mano[0]} cy={mano[1]} r="8" fill={SULFURO} stroke="#0c0c0c" strokeWidth="2" />

      <text x="20" y="34" fill="rgba(255,255,255,0.55)" fontSize="13">Vista lateral · el nadador avanza →</text>
    </Lienzo>
  )
}

// ── Patada de aleteo (vista lateral, brazos estirados al frente) ──

const CADERA: Pt = [360, 188]
const MUSLO = 92
const CANILLA = 88
const PIE = 24

export const FASES_PATADA: FaseAnimacion[] = [
  { hasta: 0.5, nombre: 'Una pierna baja, la otra sube', texto: 'El movimiento nace en la cadera, no en la rodilla: la pierna se mueve casi estirada y la canilla "late" detrás del muslo.' },
  { hasta: 1.0, nombre: 'Se invierten', texto: 'Las piernas alternan sin parar. Tobillos sueltos, pies apenas rozando la superficie y amplitud corta.' },
]

function pierna(fase: number): { rodilla: Pt; tobillo: Pt; punta: Pt } {
  const muslo = Math.PI + 0.14 * Math.sin(fase)
  const rodilla: Pt = [CADERA[0] + MUSLO * Math.cos(muslo), CADERA[1] + MUSLO * Math.sin(muslo)]
  // La canilla va con retraso respecto al muslo: eso es el "látigo" de la patada.
  const canilla = muslo + 0.38 * Math.sin(fase - 0.9)
  const tobillo: Pt = [rodilla[0] + CANILLA * Math.cos(canilla), rodilla[1] + CANILLA * Math.sin(canilla)]
  const punta: Pt = [tobillo[0] + PIE * Math.cos(canilla + 0.45), tobillo[1] + PIE * Math.sin(canilla + 0.45)]
  return { rodilla, tobillo, punta }
}

export function EscenaPatada({ t }: { t: number }) {
  const fase = t * Math.PI * 2
  const piernas = [pierna(fase + Math.PI), pierna(fase)] // la lejana va primero (queda detrás y más tenue)

  return (
    <Lienzo>
      <rect x="0" y={LINEA_AGUA} width="640" height={360 - LINEA_AGUA} fill={AGUA} opacity="0.09" />
      <line x1="0" x2="640" y1={LINEA_AGUA} y2={LINEA_AGUA} stroke={AGUA} strokeOpacity="0.7" strokeWidth="1.5" />

      {/* tronco, cabeza y brazos estirados al frente */}
      <ellipse cx="430" cy="180" rx="78" ry="17" fill={CUERPO} stroke={CUERPO_LINEA} />
      <circle cx="520" cy="176" r="19" fill={CUERPO} stroke={CUERPO_LINEA} />
      <line x1="470" y1="172" x2="604" y2="168" stroke={CUERPO} strokeWidth="11" strokeLinecap="round" />

      {piernas.map((p, i) => {
        const cercana = i === 1
        const color = cercana ? SULFURO : 'rgba(230,255,0,0.4)'
        return (
          <g key={i}>
            <polyline
              points={`${CADERA[0]},${CADERA[1]} ${p.rodilla[0]},${p.rodilla[1]} ${p.tobillo[0]},${p.tobillo[1]} ${p.punta[0]},${p.punta[1]}`}
              fill="none" stroke={color} strokeWidth={cercana ? 10 : 8} strokeLinecap="round" strokeLinejoin="round"
            />
            {/* salpicadura cuando el pie rompe la superficie */}
            {p.tobillo[1] < LINEA_AGUA + 2 && (
              <g stroke="rgba(255,255,255,0.7)" strokeWidth="2" strokeLinecap="round">
                <line x1={p.punta[0] - 6} y1={LINEA_AGUA - 4} x2={p.punta[0] - 12} y2={LINEA_AGUA - 14} />
                <line x1={p.punta[0] + 2} y1={LINEA_AGUA - 4} x2={p.punta[0] + 2} y2={LINEA_AGUA - 16} />
                <line x1={p.punta[0] + 10} y1={LINEA_AGUA - 4} x2={p.punta[0] + 17} y2={LINEA_AGUA - 13} />
              </g>
            )}
          </g>
        )
      })}
      <circle cx={CADERA[0]} cy={CADERA[1]} r="7" fill="#0c0c0c" stroke={SULFURO} strokeWidth="3" />
      <text x="20" y="34" fill="rgba(255,255,255,0.55)" fontSize="13">Vista lateral · patada con brazos al frente</text>
    </Lienzo>
  )
}

// ── Respiración bilateral cada 3 brazadas (vista desde arriba; avanza hacia arriba) ──

const BRAZADAS = 6
const RESPIRA: Record<number, 1 | -1> = { 0: 1, 3: -1 }   // brazada 1 → derecha · brazada 4 → izquierda

export const FASES_RESPIRACION: FaseAnimacion[] = Array.from({ length: BRAZADAS }, (_, i) => ({
  hasta: (i + 1) / BRAZADAS,
  nombre: `Brazada ${i + 1} · brazo ${i % 2 === 0 ? 'derecho' : 'izquierdo'}`,
  texto: RESPIRA[i] === 1
    ? 'Respira hacia la derecha: gira la cabeza con el hombro, sin levantarla, e inhala rápido.'
    : RESPIRA[i] === -1
      ? 'Respira hacia la izquierda: al alternar de lado cada tres brazadas se equilibra la técnica.'
      : 'Cabeza abajo, mirada al fondo, y exhala por la nariz y la boca de forma continua.',
}))

export function EscenaRespiracion({ t }: { t: number }) {
  const ventana = Math.min(BRAZADAS - 1, Math.floor(t * BRAZADAS))
  const u = t * BRAZADAS - ventana                 // avance dentro de la brazada actual (0-1)
  const lado = RESPIRA[ventana]
  // La cabeza gira hacia el lado de la respiración y vuelve en la misma brazada.
  const giro = lado ? lado * 62 * Math.sin(Math.PI * u) : 0
  const derechoTira = ventana % 2 === 0

  // El brazo que tira va del frente (y=104) al muslo (y=262); el otro hace el recobro de vuelta.
  const manoY = (tira: boolean) => (tira ? lerp(104, 262, suave(u)) : lerp(262, 104, suave(u)))
  const cx = 320

  return (
    <Lienzo>
      {/* línea de tiempo: 6 brazadas */}
      <g>
        {Array.from({ length: BRAZADAS }, (_, i) => {
          const x = 66 + i * 86
          const activa = i === ventana
          return (
            <g key={i}>
              <rect x={x} y="40" width="76" height="44" rx="10" fill={activa ? 'rgba(230,255,0,0.14)' : 'rgba(255,255,255,0.05)'} stroke={activa ? SULFURO : 'rgba(255,255,255,0.14)'} strokeWidth={activa ? 2 : 1} />
              <text x={x + 38} y="60" textAnchor="middle" fill={activa ? '#fff' : 'rgba(255,255,255,0.6)'} fontSize="15" fontWeight="700">{i + 1}</text>
              <text x={x + 38} y="77" textAnchor="middle" fill="rgba(255,255,255,0.5)" fontSize="11">{i % 2 === 0 ? 'Der.' : 'Izq.'}</text>
              {RESPIRA[i] && (
                <g>
                  <circle cx={x + 38} cy="104" r="11" fill={activa ? SULFURO : 'rgba(255,255,255,0.1)'} />
                  <text x={x + 38} y="108" textAnchor="middle" fill={activa ? '#000' : 'rgba(255,255,255,0.7)'} fontSize="12" fontWeight="800">{RESPIRA[i] === 1 ? '→' : '←'}</text>
                </g>
              )}
            </g>
          )
        })}
        <text x="66" y="128" fill="rgba(255,255,255,0.45)" fontSize="11">● marca la brazada en que se respira, alternando de lado</text>
      </g>

      {/* nadador visto desde arriba */}
      <g transform="translate(0, 40)">
        <ellipse cx={cx} cy="236" rx="30" ry="76" fill={CUERPO} stroke={CUERPO_LINEA} />
        <line x1={cx - 52} y1="196" x2={cx + 52} y2="196" stroke={CUERPO_LINEA} strokeWidth="2" />
        {/* brazos: el que tira baja hacia el muslo mientras el otro vuelve adelante */}
        <line x1={cx + 52} y1="196" x2={cx + 64} y2={manoY(derechoTira)} stroke={derechoTira ? SULFURO : 'rgba(230,255,0,0.4)'} strokeWidth="9" strokeLinecap="round" />
        <line x1={cx - 52} y1="196" x2={cx - 64} y2={manoY(!derechoTira)} stroke={!derechoTira ? SULFURO : 'rgba(230,255,0,0.4)'} strokeWidth="9" strokeLinecap="round" />
        {/* cabeza con la nariz marcada; gira para respirar */}
        <g transform={`rotate(${giro} ${cx} 162)`}>
          <circle cx={cx} cy="162" r="22" fill={CUERPO} stroke={CUERPO_LINEA} />
          <polygon points={`${cx - 6},142 ${cx + 6},142 ${cx},128`} fill={lado && Math.abs(giro) > 12 ? SULFURO : 'rgba(255,255,255,0.5)'} />
        </g>
      </g>
      <text x="20" y="344" fill="rgba(255,255,255,0.55)" fontSize="13">Vista desde arriba · el nadador avanza ↑</text>
    </Lienzo>
  )
}

// ── Espalda, pecho, mariposa y sus patadas: siluetas del modelo 3D (vista lateral, la cabeza a la derecha) ──
// scripts/cuerpo3d.mjs resuelve el mismo esqueleto que la vista 3D y guarda 32 instantes del ciclo; aquí se
// interpola entre ellos. La técnica y sus fuentes están comentadas en cuerpo3d/movimientos.ts.

interface Silueta {
  punta: number
  /** Salidas y virajes: no se repiten, el último cuadro es el final (t = 1). */
  unaVez: boolean
  /** px por metro (215 en los ciclos; menos si el recorrido no cabe) y altura del agua en el lienzo. */
  escala: number
  agua: number
  cuadros: number[][]
  estela: number[]
  /** Pared y poyete: polígonos x, y. */
  borde: number[][]
}
const DATOS = SILUETAS as Record<string, Silueta>

// Índices de los puntos de cada cuadro, en el orden del script: tronco y cabeza, y brazo y pierna de cada lado.
const TRONCO_S = [0, 1, 2, 3]
const CABEZA_S = 4
const CERCA = { brazo: [5, 6, 7], pierna: [8, 9, 10, 11] }
const LEJOS = { brazo: [12, 13, 14], pierna: [15, 16, 17, 18] }

function cuadroEn({ cuadros, unaVez }: Silueta, t: number): number[] {
  const x = unaVez ? Math.min(1, Math.max(0, t)) * (cuadros.length - 1) : (((t % 1) + 1) % 1) * cuadros.length
  const k = Math.min(Math.floor(x), cuadros.length - 1)
  const a = cuadros[k], b = cuadros[(k + 1) % cuadros.length]
  return unaVez && k === cuadros.length - 1 ? a : a.map((v, i) => v + (b[i] - v) * (x - k))
}

/** Recorrido de la estela entre dos instantes del ciclo, como lista de puntos para <polyline>. */
function tramo({ estela, unaVez }: Silueta, desde: number, hasta: number): string {
  const n = estela.length / 2 - (unaVez ? 1 : 0)
  const pts: string[] = []
  for (let k = Math.floor(desde * n); k <= Math.ceil(hasta * n); k++) {
    const i = unaVez ? k : k % n
    pts.push(`${estela[2 * i]},${estela[2 * i + 1]}`)
  }
  return pts.join(' ')
}

/**
 * Escena para el registro (index.tsx): la silueta resalta en sulfuro los brazos o las piernas, según qué siga la
 * estela. Si sigue a la pelvis (salidas y virajes) no resalta ningún miembro: la estela es el recorrido del cuerpo.
 */
export function escenaSilueta(id: AnimacionId, fases: FaseAnimacion[], rotulo: string) {
  const s = DATOS[id]
  const { punta, borde, agua } = s
  const foco = CERCA.pierna.includes(punta) ? 'pierna' : CERCA.brazo.includes(punta) ? 'brazo' : null
  const otro = foco === 'pierna' ? 'brazo' : 'pierna'
  const k = Math.max(0.6, s.escala / 215)          // los trazos se achican con el dibujo, sin perderse
  const completo = tramo(s, 0, 1)

  return function EscenaSilueta({ t }: { t: number }) {
    const c = cuadroEn(s, t)
    const linea = (idx: number[]) => idx.map((i) => `${c[2 * i]},${c[2 * i + 1]}`).join(' ')
    const iFase = Math.max(0, fases.findIndex((f) => t <= f.hasta))
    const poligono = (p: number[]) => p.map((v, i) => (i % 2 ? `${v} ` : `${v},`)).join('')

    return (
      <Lienzo>
        <rect x="0" y={agua} width="640" height={360 - agua} fill={AGUA} opacity="0.09" />
        <line x1="0" x2="640" y1={agua} y2={agua} stroke={AGUA} strokeOpacity="0.7" strokeWidth="1.5" />
        {borde.map((p, i) => <polygon key={i} points={poligono(p)} fill={i === 0 ? '#2b3540' : '#9aa3ab'} opacity={i === 0 ? 1 : 0.6} />)}

        {/* del lado lejano al cercano; cada grupo en blanco con opacidad propia, así sus partes se funden en una silueta */}
        <g fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round">
          {foco ? (
            <>
              <polyline points={linea(LEJOS[otro])} strokeWidth={10 * k} opacity="0.09" />
              <polyline points={linea(LEJOS[foco])} stroke={SULFURO} strokeWidth={8 * k} opacity="0.4" />
            </>
          ) : (
            <g opacity="0.09">
              <polyline points={linea(LEJOS.brazo)} strokeWidth={10 * k} />
              <polyline points={linea(LEJOS.pierna)} strokeWidth={10 * k} />
            </g>
          )}
          <g opacity={foco ? 0.16 : 0.32}>
            <polyline points={linea(TRONCO_S)} strokeWidth={34 * k} />
            <polyline points={linea([TRONCO_S[3], CABEZA_S])} strokeWidth={14 * k} />
            <circle cx={c[2 * CABEZA_S]} cy={c[2 * CABEZA_S + 1]} r={21 * k} fill="#fff" stroke="none" />
            <polyline points={linea(CERCA[otro])} strokeWidth={12 * k} />
            {!foco && <polyline points={linea(CERCA.brazo)} strokeWidth={12 * k} />}
          </g>
          <polyline points={completo} stroke={GUIA} strokeWidth="2" />
          <polyline points={tramo(s, iFase > 0 ? fases[iFase - 1].hasta : 0, fases[iFase].hasta)} stroke={SULFURO} strokeWidth="3.5" />
          {foco && <polyline points={linea(CERCA[foco])} stroke={SULFURO} strokeWidth={10 * k} opacity="0.9" />}
        </g>
        <circle cx={c[2 * punta]} cy={c[2 * punta + 1]} r={foco ? 8 : 6} fill={SULFURO} stroke="#0c0c0c" strokeWidth="2" />

        <text x="20" y="34" fill="rgba(255,255,255,0.55)" fontSize="13">{rotulo}</text>
      </Lienzo>
    )
  }
}

export const FASES_BRAZADA_ESPALDA: FaseAnimacion[] = [
  { hasta: 0.2, nombre: 'Entrada y agarre', texto: 'El brazo entra estirado en línea con el hombro (a las 11 o a la 1 de un reloj), con el meñique primero. El cuerpo rota hacia ese lado y la mano baja a buscar agua firme.' },
  { hasta: 0.35, nombre: 'Tirón', texto: 'Con la palma hacia los pies, el codo se dobla hasta unos 90° apuntando al fondo y el brazo lleva el agua hacia atrás junto al costado.' },
  { hasta: 0.52, nombre: 'Empuje', texto: 'El codo se extiende y la mano termina empujando el agua hacia abajo, junto al muslo. El hombro de ese lado empieza a salir.' },
  { hasta: 1.0, nombre: 'Recobro', texto: 'El brazo sale estirado con el pulgar primero, pasa vertical sobre el hombro y gira la palma hacia afuera para entrar con el meñique. La cabeza no se mueve: el agua queda justo bajo las orejas.' },
]

export const FASES_PATADA_ESPALDA: FaseAnimacion[] = [
  { hasta: 0.5, nombre: 'La pierna visible baja', texto: 'Baja casi estirada desde la cadera, relajada, mientras la otra patea hacia arriba: las piernas siempre van en sentidos opuestos.' },
  { hasta: 1.0, nombre: 'La pierna visible patea hacia arriba', texto: 'La rodilla se dobla apenas y la pierna sube como un látigo, con el empeine hacia la superficie: esta es la parte que impulsa. Los dedos rozan la superficie y las rodillas no salen.' },
]

export const FASES_BRAZADA_PECHO: FaseAnimacion[] = [
  { hasta: 0.12, nombre: 'Barrido afuera', texto: 'Desde los brazos estirados al frente, las palmas giran hacia afuera y las manos se separan un poco más que el ancho de los hombros.' },
  { hasta: 0.32, nombre: 'Barrido adentro y respiración', texto: 'Con los codos altos, a la altura de los hombros, las manos barren hacia adentro hasta juntarse bajo el mentón. El pecho sube y la boca sale a respirar.' },
  { hasta: 0.42, nombre: 'Recobro', texto: 'Las manos se estiran juntas al frente, cerca de la superficie, y la cabeza vuelve al agua. Mientras tanto los talones suben hacia los glúteos.' },
  { hasta: 0.56, nombre: 'Patada', texto: 'Con los brazos ya estirados, los pies en flex y con las puntas hacia afuera empujan el agua hacia atrás en un semicírculo, hasta juntar las piernas.' },
  { hasta: 1.0, nombre: 'Deslizamiento', texto: 'Cuerpo estirado y alineado, cabeza entre los brazos: se aprovecha el impulso. El orden de cada ciclo es tirar, respirar, patear y deslizar.' },
]

export const FASES_PATADA_PECHO: FaseAnimacion[] = [
  { hasta: 0.25, nombre: 'Recobro', texto: 'Los talones suben hacia los glúteos con la cadera doblada a medias y las rodillas algo más separadas que los hombros. Los pies se ponen en flex, con las puntas hacia afuera.' },
  { hasta: 0.39, nombre: 'Patada', texto: 'Las plantas y la cara interna de las piernas empujan el agua hacia atrás en un semicírculo rápido; al final las piernas se juntan estiradas y los pies se estiran.' },
  { hasta: 1.0, nombre: 'Deslizamiento', texto: 'Piernas juntas y estiradas, brazos al frente: mantén la línea y deja que el cuerpo avance antes del siguiente recobro.' },
]

export const FASES_BRAZADA_MARIPOSA: FaseAnimacion[] = [
  { hasta: 0.12, nombre: 'Entrada y primera patada', texto: 'Las dos manos entran a la vez, al ancho de los hombros y con los pulgares primero. Al mismo tiempo llega la primera patada y la cadera sube.' },
  { hasta: 0.28, nombre: 'Agarre', texto: 'Las manos se abren un poco y bajan con el codo alto, cerca de 90°, para apoyar el antebrazo en el agua.' },
  { hasta: 0.45, nombre: 'Barrido adentro', texto: 'Las manos tiran hacia atrás y se acercan bajo el pecho, con los codos siempre por encima de las manos.' },
  { hasta: 0.6, nombre: 'Empuje, segunda patada y respiración', texto: 'Las manos empujan hasta los muslos mientras llega la segunda patada. La barbilla sale hacia adelante para respirar, sin levantar de más la cabeza.' },
  { hasta: 1.0, nombre: 'Recobro', texto: 'Los brazos vuelven al frente por el aire, estirados y bajos, cerca de la superficie. La cabeza entra al agua antes que las manos.' },
]

export const FASES_PATADA_MARIPOSA: FaseAnimacion[] = [
  { hasta: 0.25, nombre: 'Patada hacia abajo', texto: 'Las dos piernas juntas extienden la rodilla de golpe, con los empeines estirados y un poco hacia adentro; la cadera sube como respuesta.' },
  { hasta: 0.78, nombre: 'Subida', texto: 'Las piernas suben casi estiradas desde la cadera mientras la cadera baja: la ondulación nace en el tronco, no solo en las rodillas.' },
  { hasta: 1.0, nombre: 'Preparación', texto: 'Las rodillas se doblan y los talones suben hasta cerca de la superficie, listos para la siguiente patada.' },
]

// ── Salidas y virajes (una sola vez, no un ciclo; tiempos reales en cuerpo3d/movimientos.ts) ──

export const FASES_SALIDA_POYETE: FaseAnimacion[] = [
  { hasta: 0.094, nombre: 'A sus puestos', texto: 'Un pie adelante con los dedos agarrando el borde y el otro atrás en la placa inclinada. Las manos sujetan el borde, la cadera alta y la mirada abajo, quieto hasta la señal.' },
  { hasta: 0.319, nombre: 'Impulso', texto: 'Las manos tiran del borde y sueltan, los brazos se lanzan al frente y el pie de atrás empuja primero. El de adelante termina de estirar la pierna y despega en menos de tres cuartos de segundo.' },
  { hasta: 0.413, nombre: 'Vuelo', texto: 'Cuerpo estirado en flecha, brazos junto a las orejas. El cuerpo gira hacia adelante en el aire y la cadera se cierra apenas para que todo entre por el mismo punto.' },
  { hasta: 0.756, nombre: 'Entrada y deslizamiento', texto: 'Entran las manos, la cabeza, la cadera y las piernas por un solo agujero. El cuerpo baja a menos de un metro, se endereza y se desliza en flecha sin perder la velocidad.' },
  { hasta: 1.0, nombre: 'Patadas de delfín', texto: 'Cuando la velocidad baja hasta la del nado, empiezan las patadas de delfín bajo el agua, rápidas y cortas, antes de salir a nadar.' },
]

export const FASES_SALIDA_ESPALDA: FaseAnimacion[] = [
  { hasta: 0.1, nombre: 'Posición de salida', texto: 'En el agua mirando a la pared, las manos en el agarre del poyete y los pies apoyados en la pared, separados al ancho de la cadera. Codos doblados y cuerpo recogido cerca de la pared.' },
  { hasta: 0.283, nombre: 'Señal', texto: 'La cabeza va hacia atrás y el pecho se abre todavía agarrado; las manos sueltan cerca de medio segundo después de la señal.' },
  { hasta: 0.353, nombre: 'Lanzamiento y empuje', texto: 'Los brazos se lanzan atrás por encima de la cabeza mientras las piernas empujan la pared con fuerza. La cadera sube por encima del agua.' },
  { hasta: 0.41, nombre: 'Vuelo arqueado', texto: 'La espalda se arquea sobre el agua con los brazos en flecha. Entran primero las manos y después la cabeza, la espalda, la cadera y las piernas.' },
  { hasta: 0.683, nombre: 'Entrada y deslizamiento', texto: 'El cuerpo sigue la curva por el mismo agujero, se endereza bajo el agua y se desliza boca arriba en flecha.' },
  { hasta: 1.0, nombre: 'Patadas de delfín', texto: 'Patadas de delfín boca arriba, con la rodilla hacia la superficie, antes de salir a nadar espalda.' },
]

export const FASES_VIRAJE_VOLTERETA: FaseAnimacion[] = [
  { hasta: 0.156, nombre: 'Llegada', texto: 'Llega nadando sin frenar. La última brazada termina con la mano junto al muslo y los dos brazos quedan al costado, a un metro y medio o dos de la pared.' },
  { hasta: 0.344, nombre: 'Voltereta', texto: 'Barbilla al pecho y una patada de delfín pequeña: la cadera sube y el cuerpo voltea hacia adelante en bolita, con las rodillas al pecho y los talones a los glúteos.' },
  { hasta: 0.494, nombre: 'Apoyo y empuje', texto: 'Los pies llegan a la pared boca arriba, un poco por debajo de la superficie, con las rodillas dobladas y los brazos ya estirados sobre la cabeza. Las piernas empujan fuerte en flecha.' },
  { hasta: 0.75, nombre: 'Deslizamiento y giro', texto: 'Se desliza en flecha bajo el agua y gira el cuerpo de boca arriba a boca abajo mientras avanza, sin perder la línea.' },
  { hasta: 1.0, nombre: 'Patadas y salida', texto: 'Patadas bajo el agua hasta salir a nadar con la primera brazada.' },
]

export const FASES_VIRAJE_ABIERTO: FaseAnimacion[] = [
  { hasta: 0.141, nombre: 'Llegada y toque', texto: 'En pecho y mariposa se toca con las dos manos a la vez y a la misma altura. Llega estirado, sin acortar la última brazada.' },
  { hasta: 0.25, nombre: 'Rodillas al pecho', texto: 'Los codos se doblan, las rodillas suben al pecho y el cuerpo se acerca a la pared quedando casi vertical. Una mano suelta y baja por debajo del agua.' },
  { hasta: 0.35, nombre: 'Giro de costado', texto: 'La otra mano empuja la pared y pasa por encima del agua junto a la oreja. El cuerpo gira de costado y se hunde mientras los pies van a la pared.' },
  { hasta: 0.453, nombre: 'Apoyo y empuje', texto: 'Los pies se apoyan bajo el agua con el cuerpo de costado y los brazos se juntan en flecha. Las piernas empujan y el cuerpo gira hacia boca abajo.' },
  { hasta: 1.0, nombre: 'Deslizamiento', texto: 'Se desliza boca abajo en flecha. En pecho sigue la brazada bajo el agua; en mariposa, las patadas de delfín.' },
]
