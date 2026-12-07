// ============================================================
// FAROS — Zona Virtual · motor 3D (three.js)
// Se importa solo al abrir una animación (import dinámico desde
// Escena3D), así three.js no pesa en la biblioteca ni en el resto de la
// app. Carga la versión liviana del modelo human-muscle-rig (malla única,
// pensada para celulares), lo posa con el rig por ángulos y resalta
// músculos repintando su celda en la paleta: la malla no se toca y no
// hace falta un shader propio (docs/INTEGRATION.md del modelo).
//
// Dibuja solo cuando algo cambia (pose, cámara, tamaño): en pausa no
// gasta batería.
// ============================================================

import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Rig, type ArticulacionMeta, type DriversMeta } from './rig'
import { BORDE, angulosEn, pelvisEn, separarLado, type Movimiento3D, type Rol, type RolesFase, type Vista } from './movimientos'

type RGB = [number, number, number]

/** Lo que la app usa de human-muscle-rig.json (scripts/cuerpo3d.mjs lo recorta a cuerpo3d.json). */
interface MetaCuerpo {
  palette: { cells: number; cellPixels: number; rows: number; width: number; height: number; shadeMin: number }
  layers: { id: string; defaultColor: RGB; cells: [number, number] }[]
  structures: { id: string; cell: number; side: 'left' | 'right' | 'midline'; group: string; surface?: string[] }[]
  groups: { id: string; structures: string[] }[]
  /** Dónde asoma un músculo profundo sobre el que lo cubre (en el modelo liviano es la única forma de verlo). */
  patches?: { cell: number; covering: string; deep: string[] }[]
  joints: ArticulacionMeta[]
  drivers: DriversMeta
  chains: Record<string, string[]>
}

export interface Motor {
  /** Posa el cuerpo en el instante `t` (0-1) del ciclo. */
  pose(t: number): void
  resaltar(roles: RolesFase): void
  vista(v: Vista): void
  /** Equipo lento: dibuja a 1 px por píxel de pantalla. Devuelve false si ya estaba así (no queda nada que bajar). */
  bajarResolucion(): boolean
  dispose(): void
}

const BASE = '/media/cuerpo3d/'
const GLB = 'human-muscle-rig.lite.meshopt.glb'

export const COLOR_ROL: Record<Rol, string> = { impulsa: '#e6ff00', ayuda: '#ff9640', estabiliza: '#4aa8ff' }
const ORDEN_ROLES: Rol[] = ['estabiliza', 'ayuda', 'impulsa']   // de menor a mayor esfuerzo
const RGB_ROL = Object.fromEntries(
  Object.entries(COLOR_ROL).map(([rol, hex]) => [rol, new THREE.Color(hex).toArray().map((c) => Math.round(c * 255))]),
) as Record<Rol, RGB>

const NIVEL_AGUA = 0.05             // m: la espalda y la nuca a ras del agua (cuerpo acostado, centro en y = 0)
const LADO_AGUA = 9
// Cámaras, respecto del centro de lo que recorre el cuerpo. Lateral, arriba y bajo el agua desde la derecha del
// nadador (el lado que se resalta), que avanza hacia la derecha de la pantalla.
const VISTAS: Record<Vista, THREE.Vector3> = {
  lateral: new THREE.Vector3(-2.6, 0.35, 0),
  superior: new THREE.Vector3(-0.35, 2.85, 0),       // corrida a un lado para que el cuerpo quede acostado en pantalla
  frontal: new THREE.Vector3(0, 0.35, 2.1),          // de frente y a ras del agua: se ve girar la cara a los dos lados
  'bajo-agua': new THREE.Vector3(-2.0, -0.85, 1.0),
}

// Modelo y metadata: se descargan una vez por sesión, aunque se abran varias animaciones.
let recursos: Promise<{ meta: MetaCuerpo; glb: ArrayBuffer }> | null = null
function cargarRecursos() {
  const pedir = (archivo: string) => fetch(BASE + archivo).then((r) => {
    if (!r.ok) throw new Error(`${archivo}: HTTP ${r.status}`)
    return r
  })
  recursos ??= Promise.all([
    pedir('cuerpo3d.json').then((r) => r.json() as Promise<MetaCuerpo>),
    pedir(GLB).then((r) => r.arrayBuffer()),
  ]).then(([meta, glb]) => ({ meta, glb }))
  recursos.catch(() => { recursos = null })   // la próxima vez se reintenta
  return recursos
}

/** `alPerderContexto`: la tarjeta gráfica soltó el WebGL (equipo sin memoria, driver reiniciado); no vuelve solo. */
export async function crearMotor(contenedor: HTMLElement, mov: Movimiento3D, alPerderContexto?: () => void): Promise<Motor> {
  // Un lienzo propio por motor: si React monta dos veces (modo estricto), apagar el WebGL de uno no apaga el del otro.
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'
  contenedor.append(canvas)
  let renderer: THREE.WebGLRenderer | undefined
  try {
    // Sin WebGL esto lanza y Escena3D vuelve al dibujo 2D.
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); alPerderContexto?.() })
    return await montar(renderer, canvas, contenedor, mov)
  } catch (e) {
    renderer?.dispose()
    renderer?.forceContextLoss()
    canvas.remove()
    throw e
  }
}

async function montar(renderer: THREE.WebGLRenderer, canvas: HTMLCanvasElement, contenedor: HTMLElement, mov: Movimiento3D): Promise<Motor> {
  const { meta, glb } = await cargarRecursos()

  // La textura que trae el GLB es la paleta por defecto: se reemplaza por una propia, así que no se carga
  // (además la cargaría desde un blob:, que la política de seguridad del sitio no permite).
  // GLTFLoader acepta una textura nula (assignTexture: `if (!texture) return null`); los tipos no lo dicen.
  const sinTextura = () => Promise.resolve(null) as unknown as Promise<THREE.Texture>
  const loader = new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .register(() => ({ name: 'faros_sin_textura', loadTexture: sinTextura }))
  const gltf = await loader.parseAsync(glb.slice(0), '')

  // ── Paleta: una celda de 4 px por estructura, 8 filas de sombra horneada ──
  const { cells, cellPixels, rows, width, height, shadeMin } = meta.palette
  const datos = new Uint8Array(width * height * 4)
  const paleta = new THREE.DataTexture(datos, width, height, THREE.RGBAFormat)
  paleta.colorSpace = THREE.SRGBColorSpace
  paleta.flipY = false
  paleta.minFilter = paleta.magFilter = THREE.LinearFilter
  paleta.generateMipmaps = false

  const base: RGB[] = Array.from({ length: cells }, () => [200, 200, 200])
  for (const capa of meta.layers) {
    for (let c = capa.cells[0]; c <= capa.cells[1] && c < cells; c++) {
      // Músculos (y manos y pies del modelo liviano, `shell`) apagados hacia un gris cálido: los resaltados se leen de lejos.
      base[c] = capa.id === 'muscles' || capa.id === 'shell' ? mezclar(capa.defaultColor, [128, 118, 114], 0.55) : capa.defaultColor
    }
  }
  const pintar = (cell: number, [r, g, b]: RGB) => {
    for (let row = 0; row < rows; row++) {
      const f = shadeMin + (1 - shadeMin) * (row / (rows - 1))
      for (let p = 0; p < cellPixels; p++) {
        const i = (row * width + cell * cellPixels + p) * 4
        datos[i] = Math.round(r * f); datos[i + 1] = Math.round(g * f); datos[i + 2] = Math.round(b * f); datos[i + 3] = 255
      }
    }
  }
  base.forEach((color, cell) => pintar(cell, color))
  paleta.needsUpdate = true

  const porId = new Map(meta.structures.map((s) => [s.id, s]))
  const porGrupo = new Map(meta.groups.map((g) => [g.id, g.structures]))
  const celdasDe = (id: string): number[] => {
    const { grupo, lado } = separarLado(id)
    const lista = (porGrupo.get(grupo) ?? []).map((sid) => porId.get(sid)).filter((s) => !!s)
    const elegidas = lado ? lista.filter((s) => s.side === (lado === '_r' ? 'right' : 'left')) : lista
    // Lo que yace bajo una fascia se pinta con ella, para que "lumbares" se vea donde uno espera (vista normal).
    return elegidas.flatMap((s) => [s.cell, ...(s.surface ?? []).map((f) => porId.get(f)?.cell ?? -1)]).filter((c) => c >= 0)
  }

  // ── Escena ──
  const escena = new THREE.Scene()
  escena.background = new THREE.Color('#0c0c0c')
  escena.add(new THREE.HemisphereLight(0xffffff, 0x1d2a38, 1.6))
  const sol = new THREE.DirectionalLight(0xffffff, 2.1)
  sol.position.set(-1.5, 4, 2.5)
  const relleno = new THREE.DirectionalLight(0xbfd8ff, 0.7)
  relleno.position.set(2, -1.5, -2)
  escena.add(sol, relleno)

  const material = new THREE.MeshStandardMaterial({ map: paleta, roughness: 0.72, metalness: 0, side: THREE.DoubleSide })
  gltf.scene.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh) {
      o.material = material
      o.frustumCulled = false
    }
  })
  const figura = new THREE.Group()
  figura.position.set(0, 0, -0.9)        // la raíz queda entre los pies: así el cuerpo acostado queda centrado
  figura.add(gltf.scene)
  escena.add(figura)

  // ── Rig ──
  const rig = new Rig(meta.joints, meta.drivers)
  const huesos = rig.nombres.map((n) => gltf.scene.getObjectByName(n) ?? null)
  const pares = new Set(rig.nombres.filter((n) => n.endsWith('_r') && rig.index.has(n.slice(0, -2) + '_l')).map((n) => n.slice(0, -2)))
  const pelvis = gltf.scene.getObjectByName('pelvis')
  const _pel = new THREE.Vector3()
  const aplicar = (t: number) => {
    const q = rig.solve(angulosEn(mov, t, pares, meta.chains))
    q.forEach((rot, i) => huesos[i]?.quaternion.copy(rot))
    const destino = pelvisEn(mov, t)
    if (destino && pelvis) {
      // Salidas y virajes: el cuerpo se mueve entero, con la pelvis donde dice el trayecto.
      figura.position.set(0, 0, 0)
      figura.updateMatrixWorld(true)
      pelvis.getWorldPosition(_pel)
      figura.position.set(-_pel.x, destino.y - _pel.y, destino.z - _pel.z)
    }
    figura.updateMatrixWorld(true)
  }

  // ── Agua ──
  // Con la ola de proa: el agua sube delante de la cabeza y baja a sus lados, y en ese bache se respira sin levantar
  // la cabeza (con el agua plana la boca quedaría ~15 cm bajo la superficie). Fija: el nadador no avanza en la escena.
  aplicar(0)
  const cabeza = gltf.scene.getObjectByName('head')?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3(0, 0, 0.58)
  // De espaldas el cuerpo flota más alto respecto de su centro y la cara ya está fuera: agua más alta y plana.
  const nivel = mov.agua?.nivel ?? NIVEL_AGUA
  const conOla = mov.agua?.ola ?? true
  const altura = (x: number, z: number) => {
    if (!conOla) return nivel
    const lado = (x / 0.3) ** 2
    return nivel
      - 0.12 * Math.exp(-lado - ((z - cabeza.z + 0.05) / 0.32) ** 2)
      + 0.035 * Math.exp(-lado - ((z - cabeza.z - 0.38) / 0.12) ** 2)
  }
  // Con borde el agua empieza en la pared (z = 0) y se alarga hacia donde se nada.
  const [z0, z1] = mov.borde ? [0, 2 * LADO_AGUA] : [-LADO_AGUA / 2, LADO_AGUA / 2]
  const x0 = -LADO_AGUA / 2, x1 = LADO_AGUA / 2, tramo = LADO_AGUA / 120
  const superficie = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 120, 120).rotateX(-Math.PI / 2).translate(0, 0, (z0 + z1) / 2)
  const vertices = superficie.attributes.position
  for (let i = 0; i < vertices.count; i++) vertices.setY(i, altura(vertices.getX(i), vertices.getZ(i)))
  superficie.computeVertexNormals()
  const agua = new THREE.Mesh(superficie, new THREE.MeshStandardMaterial({
    color: '#3987e5', transparent: true, opacity: 0.3, roughness: 0.3, metalness: 0, side: THREE.DoubleSide, depthWrite: false,
  }))
  const lineas: number[] = []        // retícula cada 50 cm, pegada a la superficie
  for (let a = x0; a <= x1 + 1e-6; a += 0.5) {
    for (let b = z0; b < z1 - 1e-6; b += tramo) lineas.push(a, altura(a, b), b, a, altura(a, b + tramo), b + tramo)
  }
  for (let a = z0; a <= z1 + 1e-6; a += 0.5) {
    for (let b = x0; b < x1 - 1e-6; b += tramo) lineas.push(b, altura(b, a), a, b + tramo, altura(b + tramo, a), a)
  }
  const reticula = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lineas, 3)),
    new THREE.LineBasicMaterial({ color: '#3987e5', transparent: true, opacity: 0.22 }),
  )
  escena.add(agua, reticula)
  if (mov.borde) escena.add(bordePiscina(mov.borde === 'poyete'))

  // Estela: la trayectoria completa de la punta de la mano (o del pie, o la boca) a lo largo del ciclo, y un punto que
  // la recorre. Los huesos no tienen rotación en reposo, así que su espacio local es el del cuerpo de pie.
  let punta = mov.estela ? gltf.scene.getObjectByName(mov.estela) ?? null : null
  if (punta && mov.estelaEn) {
    const punto = new THREE.Object3D()
    punto.position.set(...mov.estelaEn)
    punta.add(punto)
    punta = punto
  }
  // Siempre encima, como en el dibujo 2D: el recorrido se lee entero aunque pase detrás del cuerpo (o de la cabeza).
  const marca = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), new THREE.MeshBasicMaterial({ color: COLOR_ROL.impulsa, depthTest: false }))
  marca.renderOrder = 2
  // Un recorrido del ciclo: la estela y el encuadre (el centro de todo lo que recorren las articulaciones).
  const puntos: THREE.Vector3[] = []
  const caja = new THREE.Box3()
  const _p = new THREE.Vector3()
  for (let k = 0; k <= 120; k++) {
    aplicar(k / 120)
    for (const h of huesos) if (h) caja.expandByPoint(h.getWorldPosition(_p))
    if (punta) puntos.push(punta.getWorldPosition(new THREE.Vector3()))
  }
  // Salidas y virajes: la cámara sigue a la pelvis, algo más lejos para que entre el borde.
  const sigue = (t: number) => { const p = pelvisEn(mov, t); return p && new THREE.Vector3(0, p.y, p.z) }
  const objetivo = sigue(0) ?? new THREE.Vector3(0, nivel - 0.2, caja.getCenter(_p).z)
  const lejos = mov.trayecto ? 1.5 : 1
  const vistaDe = (v: Vista) => VISTAS[v].clone().multiplyScalar(lejos)
  if (punta) {
    const linea = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(puntos),
      new THREE.LineBasicMaterial({ color: COLOR_ROL.impulsa, transparent: true, opacity: 0.5, depthTest: false }),
    )
    linea.renderOrder = 1
    escena.add(linea, marca)
  }

  // ── Cámara ──
  const camara = new THREE.PerspectiveCamera(35, 16 / 9, 0.05, 50)
  camara.position.copy(objetivo).add(vistaDe(mov.vista))
  const controles = new OrbitControls(camara, canvas)
  controles.target.copy(objetivo)
  controles.enablePan = false
  controles.minDistance = 1.5
  controles.maxDistance = 6
  controles.update()

  let cuadro = 0
  const dibujar = () => {
    if (cuadro) return
    cuadro = requestAnimationFrame(() => {
      cuadro = 0
      renderer.render(escena, camara)
    })
  }
  controles.addEventListener('change', dibujar)

  const medir = () => {
    const { width: w, height: h } = contenedor.getBoundingClientRect()
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camara.aspect = w / h
    camara.updateProjectionMatrix()
    dibujar()
  }
  const observador = new ResizeObserver(medir)
  observador.observe(contenedor)
  medir()

  return {
    pose(t) {
      aplicar(t)
      if (punta) punta.getWorldPosition(marca.position)
      const nuevo = sigue(t)
      if (nuevo) {
        const paso = nuevo.clone().sub(objetivo)
        objetivo.copy(nuevo)
        camara.position.add(paso)
        controles.target.add(paso)
        controles.update()
      }
      dibujar()
    },
    resaltar(roles) {
      base.forEach((color, cell) => pintar(cell, color))
      // De menor a mayor: si un músculo está en dos roles, gana el que más trabaja.
      const rolDe = new Map<number, Rol>()
      for (const rol of ORDEN_ROLES) {
        for (const id of roles[rol] ?? []) for (const cell of celdasDe(id)) rolDe.set(cell, rol)
      }
      // Regla de parches (INTEGRATION.md): la celda toma el rol más fuerte entre el que cubre y los de abajo.
      for (const p of meta.patches ?? []) {
        const celdas = [p.covering, ...p.deep].map((sid) => porId.get(sid)?.cell)
        for (const rol of ORDEN_ROLES) if (celdas.some((c) => c !== undefined && rolDe.get(c) === rol)) rolDe.set(p.cell, rol)
      }
      rolDe.forEach((rol, cell) => pintar(cell, RGB_ROL[rol]))
      paleta.needsUpdate = true
      dibujar()
    },
    vista(v) {
      camara.position.copy(objetivo).add(vistaDe(v))
      controles.target.copy(objetivo)
      controles.update()
      dibujar()
    },
    bajarResolucion() {
      if (renderer.getPixelRatio() <= 1) return false
      renderer.setPixelRatio(1)
      medir()
      return true
    },
    dispose() {
      cancelAnimationFrame(cuadro)
      observador.disconnect()
      controles.dispose()
      escena.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
          o.geometry.dispose()
          const m = o.material as THREE.Material | THREE.Material[]
          ;(Array.isArray(m) ? m : [m]).forEach((x) => x.dispose())
        }
      })
      paleta.dispose()
      renderer.dispose()
      renderer.forceContextLoss()     // los navegadores limitan los contextos WebGL abiertos
      canvas.remove()
    },
  }
}

// Pared del fondo con su T, borde de la piscina y, en las salidas, el poyete con su placa inclinada y el agarre de
// espalda. Medidas en BORDE (movimientos.ts), las mismas que usan los movimientos para apoyar pies y manos.
function bordePiscina(conPoyete: boolean): THREE.Group {
  const g = new THREE.Group()
  const caja = (ancho: number, alto: number, largo: number, color: string, x: number, y: number, z: number, padre: THREE.Object3D = g) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(ancho, alto, largo), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }))
    m.position.set(x, y, z)
    padre.add(m)
  }
  const { piso, fondo, poyete: p, placa, agarre } = BORDE
  caja(LADO_AGUA, piso - fondo, 3, '#2b3540', 0, (piso + fondo) / 2, -1.5)
  caja(0.25, piso - fondo, 0.01, '#0a0d10', 0, (piso + fondo) / 2, 0.006)          // la T de la pared
  caja(0.5, 0.25, 0.01, '#0a0d10', 0, -0.3, 0.006)
  if (!conPoyete) return g
  caja(0.4, p.alto - 0.05 - piso, 0.56, '#9aa3ab', 0, (p.alto - 0.05 + piso) / 2, -0.3)
  const plataforma = new THREE.Group()                // gira sobre el borde de adelante: atrás queda más alta
  plataforma.position.set(0, p.alto, 0)
  plataforma.rotation.x = THREE.MathUtils.degToRad(p.inclinacion)
  caja(p.ancho, 0.05, p.largo, '#cfd5db', 0, -0.025, -p.largo / 2, plataforma)
  const cuna = new THREE.Group()
  cuna.position.set(0, 0, -placa.desde)
  cuna.rotation.x = THREE.MathUtils.degToRad(placa.angulo)
  caja(p.ancho * 0.9, 0.025, placa.largo, '#cfd5db', 0, 0.0125, -placa.largo / 2, cuna)
  plataforma.add(cuna)
  g.add(plataforma)
  const barra = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45), new THREE.MeshStandardMaterial({ color: '#cfd5db' }))
  barra.rotation.z = Math.PI / 2
  barra.position.set(0, agarre.y, agarre.z)
  g.add(barra)
  return g
}

function mezclar(a: RGB, b: RGB, f: number): RGB {
  return [0, 1, 2].map((i) => Math.round(a[i] * (1 - f) + b[i] * f)) as RGB
}
