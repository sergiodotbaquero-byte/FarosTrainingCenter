// ============================================================
// FAROS — Zona Virtual · modelo 3D (human-muscle-rig) para la app
// Con la carpeta dist/ de un build del modelo: copia la versión liviana
// (GLB meshopt) y su aviso de licencia a public/media/cuerpo3d/, recorta
// la metadata del modelo a lo que usa el motor (cuerpo3d.json) y prueba
// cuerpo3d/rig.ts contra los datos de referencia del build (ports.json).
//
// Siempre revisa los movimientos de cuerpo3d/movimientos.ts contra esa
// metadata: que existan sus articulaciones, rotaciones y grupos
// musculares, y que los ángulos no pasen los límites del modelo en
// ningún instante del ciclo (más allá, la malla se rompe).
//
// Después calcula, con el mismo rig, la silueta lateral de los ejercicios
// que no tienen dibujo 2D hecho a mano (animaciones/siluetas.json): es su
// miniatura en la biblioteca y su respaldo si el equipo no muestra el 3D.
// Hay que correrlo cada vez que cambia un movimiento.
//
// Uso: node scripts/cuerpo3d.mjs [carpeta dist/ del modelo]
//      Sin carpeta solo revisa lo que ya está en public/media/cuerpo3d/.
// ============================================================

import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MathUtils, Vector3 } from 'three'
import { BORDE, MOVIMIENTOS, angulosEn, pelvisEn, separarLado } from '../src/components/virtual/animaciones/cuerpo3d/movimientos.ts'
import { Rig } from '../src/components/virtual/animaciones/cuerpo3d/rig.ts'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public/media/cuerpo3d')
const META = path.join(OUT, 'cuerpo3d.json')
const GLB = 'human-muscle-rig.lite.meshopt.glb'   // el mismo nombre que pide cuerpo3d/motor.ts
const SILUETAS = path.join(ROOT, 'src/components/virtual/animaciones/siluetas.json')
const CON_DIBUJO = new Set(['brazada-crol', 'patada-aleteo', 'respiracion-bilateral'])   // 2D a mano en escenas.tsx

const solo = (o, claves) => Object.fromEntries(claves.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]))
const kb = async (f) => `${Math.round((await stat(f)).size / 1024)} KB`

const dist = process.argv[2]
if (dist) {
  const full = JSON.parse(await readFile(path.join(dist, 'human-muscle-rig.json'), 'utf8'))
  const lite = full.variants?.lite
  if (lite?.files?.glbMeshopt !== GLB) throw new Error(`El build no trae ${GLB} (variants.lite)`)
  const meta = {
    name: full.name,
    version: full.version,
    attribution: full.attribution,
    palette: solo(full.palette, ['cells', 'cellPixels', 'rows', 'width', 'height', 'shadeMin']),
    layers: full.layers.map((l) => solo(l, ['id', 'defaultColor', 'cells'])),
    structures: full.structures.map((s) => solo(s, ['id', 'cell', 'side', 'group', 'surface'])),
    groups: full.groups.map((g) => solo(g, ['id', 'structures'])),
    patches: (full.patches ?? []).filter((p) => p.variants.includes('lite')).map((p) => solo(p, ['cell', 'covering', 'deep'])),
    joints: full.joints.map((j) => solo(j, ['name', 'parent', 'position', 'dof', 'limits', 'ease'])),
    drivers: full.drivers,
    chains: full.chains,
  }
  // El port de Rig.solve (cuerpo3d/rig.ts) contra los datos de referencia del
  // build, con esta misma metadata: cada pose a menos de 0.01° del pipeline.
  const ports = JSON.parse(await readFile(path.join(dist, full.files.ports), 'utf8'))
  const rig = new Rig(meta.joints, meta.drivers)
  let peor = { grados: 0 }
  for (const [pose, { angles, solved }] of Object.entries(ports.poses)) {
    rig.solve(angles).forEach((q, i) => {
      const e = solved[rig.nombres[i]] ?? [0, 0, 0, 1]
      const cos = Math.abs(q.x * e[0] + q.y * e[1] + q.z * e[2] + q.w * e[3]) / Math.hypot(...e) / q.length()
      const grados = MathUtils.radToDeg(2 * Math.acos(Math.min(1, cos)))
      if (grados > peor.grados) peor = { grados, donde: `${pose}: ${rig.nombres[i]}` }
    })
  }
  if (peor.grados >= 0.01) throw new Error(`rig.ts no da las rotaciones del modelo: ${peor.grados.toFixed(3)}° en ${peor.donde}`)
  console.log(`rig.ts OK contra ${full.files.ports}: ${Object.keys(ports.poses).length} poses, peor diferencia ${peor.grados.toExponential(1)}°`)

  await mkdir(OUT, { recursive: true })
  await writeFile(META, JSON.stringify(meta))
  await copyFile(path.join(dist, GLB), path.join(OUT, GLB))
  await copyFile(path.join(dist, full.files.notice), path.join(OUT, full.files.notice))
  console.log(`human-muscle-rig ${full.version} → public/media/cuerpo3d/: ${GLB} (${await kb(path.join(OUT, GLB))}), cuerpo3d.json (${await kb(META)})`)
}

// ── Revisión de los movimientos ──
const meta = JSON.parse(await readFile(META, 'utf8'))
const joints = new Map(meta.joints.map((j) => [j.name, j]))
const pares = new Set(meta.joints.map((j) => j.name).filter((n) => n.endsWith('_r') && joints.has(n.slice(0, -2) + '_l')).map((n) => n.slice(0, -2)))
const grupos = new Map(meta.groups.map((g) => [g.id, g.structures]))
const lado = new Map(meta.structures.map((s) => [s.id, s.side]))
const errores = []

for (const [id, mov] of Object.entries(MOVIMIENTOS)) {
  if (mov.estela && !joints.has(mov.estela)) errores.push(`${id}: la estela sigue a ${mov.estela}, que no es una articulación`)
  for (const g of mov.grupos) {
    for (const [joint, dofs] of Object.entries(g.pistas)) {
      const reales = meta.chains[joint] ?? (pares.has(joint) ? [`${joint}_r`, `${joint}_l`] : [joint])
      for (const j of reales) {
        for (const dof of Object.keys(dofs)) if (!joints.get(j)?.dof[dof]) errores.push(`${id}: ${j} no tiene la rotación ${dof}`)
      }
    }
  }
  for (const roles of mov.musculos) {
    for (const m of Object.values(roles).flat()) {
      const { grupo, lado: l } = separarLado(m)
      const hay = (grupos.get(grupo) ?? []).some((s) => !l || lado.get(s) === (l === '_r' ? 'right' : 'left'))
      if (!hay) errores.push(`${id}: el grupo muscular ${m} no existe en el modelo`)
    }
  }
  // El peor exceso de cada rotación en 2000 instantes del ciclo.
  const exceso = new Map()
  for (let k = 0; k < 2000; k++) {
    const t = k / 2000
    for (const [j, dofs] of Object.entries(angulosEn(mov, t, pares, meta.chains))) {
      for (const [dof, v] of Object.entries(dofs)) {
        const lim = joints.get(j)?.limits?.[dof]?.limit
        const fuera = lim ? Math.max(lim[0] - v, v - lim[1]) : 0
        if (fuera > 0.01 && fuera > (exceso.get(`${j}.${dof}`)?.fuera ?? 0)) exceso.set(`${j}.${dof}`, { fuera, v, lim, t })
      }
    }
  }
  for (const [rot, { v, lim, t }] of exceso) {
    errores.push(`${id}: ${rot} llega a ${v.toFixed(1)}° en t=${t.toFixed(3)} (límite ${lim[0]} a ${lim[1]})`)
  }
}

if (errores.length) {
  console.error(errores.join('\n'))
  process.exit(1)
}
console.log(`Movimientos OK contra human-muscle-rig ${meta.version}: ${Object.keys(MOVIMIENTOS).join(', ')}`)

// ── Siluetas 2D ──
// Vista lateral desde la cámara del 3D (-x): la cabeza a la derecha, el agua en y = 150 del lienzo de 640 × 360 y
// 215 px por metro en todos. Cada cuadro es una lista plana x, y de PUNTOS: tronco y cabeza, y después brazo y pierna
// del lado que se ve y del otro. `punta` es el punto que sigue la estela del 3D, y `estela` su recorrido en el ciclo.
const ESCALA = 215, CUADROS = 32, MUESTRAS = 64, AGUA_PX = 150
const TRONCO = [['pelvis'], ['spine_03'], ['spine_05'], ['neck_01'], ['head', [0, 0.09, 0.02]]]
const LADO = (l) => [[`upper_arm${l}`], [`forearm${l}`], [`middle_03${l}`, [0, -0.025, 0]], [`thigh${l}`], [`shin${l}`], [`foot${l}`], [`toes${l}`, [0, 0, 0.04]]]
const rig = new Rig(meta.joints, meta.drivers)
function mundo(mov, t) {
  const q = rig.solve(angulosEn(mov, t, pares, meta.chains)), wq = [], wp = []
  meta.joints.forEach((j, i) => {
    const p = new Vector3(...j.position)
    if (j.parent === null) { wq[i] = q[i].clone(); wp[i] = p; return }
    const pi = rig.index.get(j.parent)
    wp[i] = wp[pi].clone().add(p.sub(new Vector3(...meta.joints[pi].position)).applyQuaternion(wq[pi]))
    wq[i] = wq[pi].clone().multiply(q[i])
  })
  // Salidas y virajes: el cuerpo entero se corre para dejar la pelvis en su trayecto, como en cuerpo3d/motor.ts.
  const destino = pelvisEn(mov, t)
  const corre = destino ? new Vector3(0, destino.y, destino.z).sub(wp[rig.index.get('pelvis')]).setX(0) : new Vector3()
  return ([nombre, d]) => {
    const i = rig.index.get(nombre)
    return (d ? wp[i].clone().add(new Vector3(...d).applyQuaternion(wq[i])) : wp[i].clone()).add(corre)
  }
}
// Borde de la piscina en la vista lateral (y, z), con las medidas de BORDE: la pared y, en las salidas, el poyete.
function bordeLateral(conPoyete) {
  const { piso, fondo, poyete: p, placa, agarre } = BORDE
  const gira = (y, z, g) => { const r = MathUtils.degToRad(g); return [y * Math.cos(r) - z * Math.sin(r), y * Math.sin(r) + z * Math.cos(r)] }
  const plataforma = (y, z) => { const [a, b] = gira(y, z, p.inclinacion); return [p.alto + a, b] }
  const pared = [[piso, -3], [piso, 0], [fondo, 0], [fondo, -3]]
  if (!conPoyete) return [pared]
  const pie = [[p.alto - 0.05, -0.58], [p.alto - 0.05, -0.02], [piso, -0.02], [piso, -0.58]]
  const tabla = [[0, 0], [0, -p.largo], [-0.05, -p.largo], [-0.05, 0]].map(([y, z]) => plataforma(y, z))
  const cuna = [[0, 0], [0, -placa.largo], [0.025, -placa.largo], [0.025, 0]]
    .map(([y, z]) => gira(y, z, placa.angulo)).map(([y, z]) => plataforma(y, z - placa.desde))
  const r = 0.02, barra = Array.from({ length: 8 }, (_, k) => [agarre.y + r * Math.sin(k * Math.PI / 4), agarre.z + r * Math.cos(k * Math.PI / 4)])
  return [pared, pie, tabla, cuna, barra]
}
const siluetas = {}
for (const [id, mov] of Object.entries(MOVIMIENTOS)) {
  if (CON_DIBUJO.has(id)) continue
  const en0 = mundo(mov, 0)
  const cerca = en0(['upper_arm_r']).x < en0(['upper_arm_l']).x ? '_r' : '_l'
  const puntos = [...TRONCO, ...LADO(cerca), ...LADO(cerca === '_r' ? '_l' : '_r')]
  const punta = puntos.findIndex(([n]) => n === mov.estela)
  if (punta < 0) throw new Error(`${id}: la silueta no dibuja ${mov.estela}, el punto que sigue la estela`)
  // Un ciclo repite su primer cuadro al final; un trayecto (no se repite) guarda también el último instante y más cuadros.
  const unaVez = !!mov.trayecto
  const nC = unaVez ? 2 * CUADROS : CUADROS, nM = unaVez ? 2 * MUESTRAS : MUESTRAS
  const cuadros = [], recorrido = []
  for (let k = 0; k < nC + (unaVez ? 1 : 0); k++) cuadros.push(puntos.map(mundo(mov, k / nC)))
  for (let k = 0; k < nM + (unaVez ? 1 : 0); k++) recorrido.push(mundo(mov, k / nM)(puntos[punta]))
  const borde = mov.borde ? bordeLateral(mov.borde === 'poyete') : []
  // Lo que se mueve entra entero en el lienzo, con el borde a la vista: si no cabe a 215 px/m, se achica.
  const zs = [...cuadros.flat().map((p) => p.z), ...(mov.borde ? [-0.3] : [])], ys = cuadros.flat().map((p) => p.y)
  const escala = Math.min(ESCALA, 600 / (Math.max(...zs) - Math.min(...zs)), 300 / (Math.max(...ys) - Math.min(...ys)))
  const centro = (Math.min(...zs) + Math.max(...zs)) / 2
  const nivel = mov.agua?.nivel ?? 0.05
  const agua = unaVez ? Math.round(180 - ((Math.max(...ys) + Math.min(...ys)) / 2 - nivel) * escala) : AGUA_PX
  const px = (p) => [Math.round(320 + (p.z - centro) * escala), Math.round(agua - (p.y - nivel) * escala)]
  siluetas[id] = {
    punta, unaVez, escala: Math.round(escala), agua,
    cuadros: cuadros.map((c) => c.flatMap(px)), estela: recorrido.flatMap(px),
    borde: borde.map((pol) => pol.flatMap(([y, z]) => px({ y, z }))),
  }
}
await writeFile(SILUETAS, JSON.stringify(siluetas) + '\n')
console.log(`Siluetas 2D → src/components/virtual/animaciones/siluetas.json: ${Object.keys(siluetas).join(', ')} (${await kb(SILUETAS)})`)
