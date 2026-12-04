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
// Uso: node scripts/cuerpo3d.mjs [carpeta dist/ del modelo]
//      Sin carpeta solo revisa lo que ya está en public/media/cuerpo3d/.
// ============================================================

import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MathUtils } from 'three'
import { MOVIMIENTOS, angulosEn, separarLado } from '../src/components/virtual/animaciones/cuerpo3d/movimientos.ts'
import { Rig } from '../src/components/virtual/animaciones/cuerpo3d/rig.ts'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public/media/cuerpo3d')
const META = path.join(OUT, 'cuerpo3d.json')
const GLB = 'human-muscle-rig.lite.meshopt.glb'   // el mismo nombre que pide cuerpo3d/motor.ts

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
