// ============================================================
// FAROS — Zona Virtual · posar el cuerpo 3D por ángulos
// Adaptado de human-muscle-rig, viewer/src/engine/rig.ts (solo `solve`)
// Copyright (c) 2026 Robin Neubauer · Licencia MIT (texto completo en
// public/media/cuerpo3d/LICENCIAS.md).
//
// Recibe ángulos con nombre (`upper_arm_r: { abduction: 165 }`) y
// devuelve la rotación local de cada articulación con las reglas que el
// modelo pide: articulaciones intermedias (`_ease`), ritmo del hombro
// (la escápula acompaña al brazo que sube) y la clavícula que sigue a la
// escápula. Sin `hang` ni apoyos: el nadador flota.
// ============================================================

import { MathUtils, Quaternion, Vector3 } from 'three'

type Vec3 = [number, number, number]

/** Grados por articulación y por rotación con nombre. */
export type Angulos = Record<string, Record<string, number>>

/** Lo que el rig lee de la metadata del modelo (human-muscle-rig.json). */
export interface ArticulacionMeta {
  name: string
  parent: string | null
  position: Vec3
  dof: Record<string, Vec3>
  limits?: Record<string, { limit: [number, number]; easy: [number, number] }>
  ease?: { of: string; share: number }
}

export interface DriversMeta {
  shoulder_rhythm?: { arm: string; from: number; share: number; limit: number; split: Record<string, number> }
  follow?: { joint: string; of: string; point: Vec3 }[]
}

interface Articulacion {
  index: number
  parent: number
  position: Vector3
  dof: [string, Vector3][]
  ease?: { of: number; share: number }
}

interface Brazo {
  arm: number
  bone: Vector3
  girdle: { joint: number; dof: string; part: number }[]
}

const IDENTIDAD = new Quaternion()
const _q = new Quaternion()
const _v = new Vector3()

export class Rig {
  readonly nombres: string[]
  readonly index: Map<string, number>
  private readonly joints: Articulacion[]
  private readonly rhythm?: { from: number; share: number; limit: number }
  private readonly arms: Brazo[] = []
  private readonly follows: { joint: number; leader: number; point: Vector3 }[] = []

  constructor(joints: ArticulacionMeta[], drivers: DriversMeta = {}) {
    this.nombres = joints.map((j) => j.name)
    this.index = new Map(joints.map((j, i) => [j.name, i]))
    this.joints = joints.map((j, i) => {
      const parent = j.parent === null ? -1 : this.index.get(j.parent)!
      if (parent >= i) throw new Error(`la articulación ${j.name} va antes que su padre`)
      return {
        index: i,
        parent,
        position: new Vector3(...j.position),
        dof: Object.entries(j.dof).map(([name, axis]) => [name, new Vector3(...axis).normalize()] as [string, Vector3]),
        ease: j.ease && { of: this.index.get(j.ease.of)!, share: j.ease.share },
      }
    })

    const rule = drivers.shoulder_rhythm
    if (rule) {
      this.rhythm = rule
      for (const side of ['_r', '_l']) {
        const arm = this.index.get(rule.arm + side)!
        const bone = this.joints[this.child(arm)].position.clone().sub(this.joints[arm].position).normalize()
        const girdle = Object.entries(rule.split).map(([target, part]) => {
          const [joint, dof] = target.split('.')
          return { joint: this.index.get(joint + side)!, dof, part }
        })
        this.arms.push({ arm, bone, girdle })
      }
    }
    for (const f of drivers.follow ?? []) {
      for (const [side, flip] of [['_r', 1], ['_l', -1]] as const) {
        const joint = this.index.get(f.joint + side)!
        const leader = this.index.get(f.of + side)!
        this.follows.push({ joint, leader, point: new Vector3(f.point[0] * flip, f.point[1], f.point[2]) })
      }
    }
  }

  /** Rotación de una articulación: las de cada eje multiplicadas, la primera la más externa. */
  compose(joint: number, angles?: Record<string, number>, out = new Quaternion()): Quaternion {
    out.identity()
    for (const [name, axis] of this.joints[joint].dof) {
      const a = angles?.[name]
      if (a) out.multiply(_q.setFromAxisAngle(axis, MathUtils.degToRad(a)))
    }
    return out
  }

  /** Rotaciones locales de todas las articulaciones para una pose en ángulos con nombre. */
  solve(angles: Angulos): Quaternion[] {
    const q = this.joints.map((j) => this.compose(j.index, angles[this.nombres[j.index]]))
    if (this.rhythm) {
      for (const arm of this.arms) {
        const turn = this.turn(arm, q[arm.arm])
        const carried = new Quaternion()
        for (const g of [...arm.girdle].sort((a, b) => a.joint - b.joint)) {
          const driven = { ...angles[this.nombres[g.joint]] }
          driven[g.dof] = (driven[g.dof] ?? 0) + turn * g.part
          this.compose(g.joint, driven, q[g.joint])
          carried.multiply(q[g.joint])
        }
        q[arm.arm].premultiply(carried.invert())
      }
    }
    for (const { joint, leader, point } of this.follows) {
      const pivot = this.joints[leader].position
      const moved = point.clone().sub(pivot).applyQuaternion(q[leader]).add(pivot)
      const origin = this.joints[joint].position
      q[joint].setFromUnitVectors(point.clone().sub(origin).normalize(), moved.sub(origin).normalize())
    }
    for (const j of this.joints) {
      if (j.ease) q[j.index].slerpQuaternions(IDENTIDAD, q[j.ease.of], j.ease.share)
    }
    return q
  }

  private child(joint: number): number {
    return this.joints.findIndex((j) => j.parent === joint && !j.ease)
  }

  // Grados que la escápula gira hacia arriba (abajo si es negativo) para un brazo movido desde que cuelga.
  private turn(arm: Brazo, armRotation: Quaternion): number {
    const { from, share, limit } = this.rhythm!
    const rhythm = (degrees: number) => MathUtils.clamp((degrees - from) * share, 0, limit)
    const direction = _v.copy(arm.bone).applyQuaternion(armRotation)
    const lifted = MathUtils.radToDeg(Math.acos(MathUtils.clamp(arm.bone.dot(direction), -1, 1)))
    const behind = MathUtils.radToDeg(Math.asin(MathUtils.clamp(-direction.z, 0, 1)))
    return rhythm(lifted) - 2 * rhythm(behind)
  }
}
