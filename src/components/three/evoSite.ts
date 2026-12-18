import { BufferAttribute, BufferGeometry, Group, InstancedMesh, MeshStandardMaterial, Object3D } from 'three'
import { inAir, ownShadow, type Air } from './evoAir'
import { towers } from './evoCity'
import { hash2, ramp } from './evoLand'
import { FRONT_FAR, FRONT_NEAR, STREET_Z } from './evoStreet'
import { MADE, Pile, raise } from './evoTown'
import type { Beat, Part } from './evoWalk'

/**
 * The building of the city: what stands round a block while it goes up.
 *
 * Tower cranes, each beside its own block, climbing a little ahead of it and
 * taken down once its walls are on; and along the pavement the blue sheet
 * fence, the pallets of brick, the sand and the cabins, cleared away before
 * the street is opened. The blocks themselves are the city's (`evoFrame` in
 * `evoCity.ts`): this is only the men's half of it.
 */

export interface Crane {
  x: number
  z: number
  /** How high its jib stands over the ground when its block is finished. */
  top: number
  /** When it goes up and when it comes down, as `stage.city` times 1.32 — the blocks' own clock. */
  from: number
  until: number
  turn: number
}

const MAST = 64

/** A crane for the taller blocks at this end of the street, none so near another that their jibs meet. */
export function cranes(): Crane[] {
  const out: Crane[] = []
  towers().forEach((block, i) => {
    if (block.h < 17 || block.x > 450 || block.part === 'hotel' || out.length >= 9) return
    const away = block.z < STREET_Z ? -1 : 1
    const x = block.x + block.w / 2 - 2.4
    const z = block.z + away * (block.d / 2 + 2.2)
    if (out.some((crane) => Math.hypot(crane.x - x, crane.z - z) < 34)) return
    out.push({ x, z, top: Math.min(MAST - 8, block.h + 9), from: block.delay - 0.07, until: block.delay + 0.42, turn: hash2(i, 61) * Math.PI * 2 })
  })
  return out
}

/** How much of a crane is up at a point of the city's building. */
export const craneUp = (crane: Pick<Crane, 'from' | 'until'>, city: number): number => {
  const at = city * 1.32
  // All of them are gone by the time the city is done, the last block's with the rest.
  return Math.min(ramp(crane.from, crane.from + 0.16, at), 1 - ramp(crane.until, crane.until + 0.1, at), 1 - ramp(1.2, 1.31, at))
}

/** Thin bars welded into a lattice, as one geometry with a colour to each. */
class Lattice {
  private readonly pile = new Pile()

  bar(a: readonly [number, number, number], b: readonly [number, number, number], thick: number, tint: readonly [number, number, number]): void {
    this.pile.bar(a, b, thick, 0, tint)
  }

  box(...args: [number, number, number, number, number, number, readonly [number, number, number]]): void {
    const [x0, y0, z0, x1, y1, z1, tint] = args
    this.pile.box(x0, y0, z0, x1, y1, z1, 0, tint)
    this.pile.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, tint)
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.pile.position), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.pile.normal), 3))
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.pile.tint), 3))
    geometry.setIndex(this.pile.index)
    return geometry
  }
}

const YELLOW = [0.72, 0.4, 0.03] as const
const GREY = [0.3, 0.3, 0.3] as const
const PALE = [0.62, 0.62, 0.6] as const
const CABLE = [0.05, 0.05, 0.05] as const

/** The mast, from its top down into the ground: what is not needed yet is below it. */
function mast(): BufferGeometry {
  const l = new Lattice()
  const h = 0.85
  for (const [x, z] of [[-h, -h], [h, -h], [h, h], [-h, h]] as const) l.bar([x, -MAST, z], [x, 0, z], 0.19, YELLOW)
  for (let y = -MAST, n = 0; y < -0.1; y += 2, n++) {
    const s = n % 2 ? 1 : -1
    l.bar([-h * s, y, -h], [h * s, y + 2, -h], 0.1, YELLOW)
    l.bar([-h * s, y, h], [h * s, y + 2, h], 0.1, YELLOW)
    l.bar([-h, y, -h * s], [-h, y + 2, h * s], 0.1, YELLOW)
    l.bar([h, y, -h * s], [h, y + 2, h * s], 0.1, YELLOW)
  }
  return l.geometry()
}

/** What turns on top of it: the jib and its ties, the counterweights, the cab, and a load on the hook. */
function jib(): BufferGeometry {
  const l = new Lattice()
  const REACH = 36
  const BACK = 12
  const HEAD = 7
  l.box(-1.1, 0, -1.1, 1.1, 0.9, 1.1, GREY)
  for (const z of [-0.7, 0.7]) l.bar([-BACK, 1.1, z], [REACH, 1.1, z], 0.15, YELLOW)
  l.bar([0, 2.3, 0], [REACH - 1, 2.3, 0], 0.15, YELLOW)
  for (let x = 0; x < REACH - 1; x += 2) {
    for (const z of [-0.7, 0.7]) {
      l.bar([x, 1.1, z], [x + 1, 2.3, 0], 0.07, YELLOW)
      l.bar([x + 1, 2.3, 0], [x + 2, 1.1, z], 0.07, YELLOW)
    }
    l.bar([x, 1.1, -0.7], [x, 1.1, 0.7], 0.07, YELLOW)
  }
  for (const [x, z] of [[-0.8, -0.6], [0.8, -0.6], [-0.8, 0.6], [0.8, 0.6]] as const) l.bar([x, 0.9, z], [0, HEAD, 0], 0.14, YELLOW)
  l.bar([0, HEAD, 0], [REACH * 0.66, 2.3, 0], 0.07, GREY)
  l.bar([0, HEAD, 0], [REACH * 0.3, 2.3, 0], 0.07, GREY)
  l.bar([0, HEAD, 0], [-BACK + 1, 1.2, 0], 0.07, GREY)
  l.box(-BACK, 1.15, -0.75, 0, 1.22, 0.75, GREY)
  for (const x of [-BACK + 0.3, -BACK + 1.5, -BACK + 2.7]) l.box(x, -1.1, -0.8, x + 1, 1.5, 0.8, PALE)
  l.box(1.2, -1.5, 0.8, 2.7, 0.5, 2.1, PALE)
  l.box(1.3, -0.9, 0.74, 2.8, 0.3, 2.16, CABLE)
  const hook = 23
  const drop = -13
  l.box(hook - 0.7, 0.8, -0.8, hook + 0.7, 1.05, 0.8, GREY)
  for (const z of [-0.25, 0.25]) l.bar([hook, 0.9, z], [hook, drop, z * 0.5], 0.05, CABLE)
  l.box(hook - 0.25, drop - 0.7, -0.2, hook + 0.25, drop, 0.2, YELLOW)
  for (const x of [-1.6, 1.6]) l.bar([hook, drop - 0.6, 0], [hook + x, drop - 2.6, 0], 0.04, CABLE)
  l.box(hook - 1.9, drop - 4.9, -0.12, hook + 1.9, drop - 2.6, 0.12, PALE)
  return l.geometry()
}

const BLUE = [0.16, 0.36, 0.58] as const
const RUST = [0.66, 0.36, 0.24] as const
const SAND = [0.74, 0.63, 0.45] as const
const CABIN = [0.82, 0.8, 0.74] as const
const DARK = [0.09, 0.11, 0.13] as const
const STEEL = [0.36, 0.24, 0.17] as const

/** Along the pavement, at the foot of the blocks: the fence, and what is stacked inside it. */
export function buildSite(): Pile {
  const m = new Pile()
  let n = 0
  for (const block of towers()) {
    if (!block.shops || block.x > 400) continue
    const far = block.z < STREET_Z
    const front = far ? FRONT_FAR : FRONT_NEAR
    n++
    // Read from the street: +z is in towards the block.
    m.yard(block.x, 0.03, front, far ? -1 : 1)
    const half = block.w / 2 + 0.3
    m.rising(-0.2, 2.6, block.delay * 0.5, 0.05)
    const open = (hash2(n, 71) - 0.5) * half
    for (const [x0, x1] of [[-half, open - 2.4], [open + 2.4, half]] as const) {
      if (x1 - x0 < 0.8) continue
      m.box(x0, 0, -2.75, x1, 2.2, -2.69, MADE.sheet, BLUE, n)
      m.box(x0, 2.16, -2.79, x1, 2.26, -2.65, MADE.concrete, CABIN, n)
    }
    for (const s of [-1, 1]) m.box(s * half - 0.03, 0, -2.72, s * half + 0.03, 2.2, -0.2, MADE.sheet, BLUE, n)
    m.rising(-0.2, 3, block.delay * 0.5 + 0.03, 0.05)
    for (let k = 0; k < 5; k++) {
      const x = -half + 1.6 + ((half * 2 - 3) * k) / 4 + (hash2(n, k + 73) - 0.5)
      const roll = hash2(n * 7 + k, 79)
      if (Math.abs(x - open) < 1.8) continue
      if (roll < 0.5) {
        // Pallets of brick, two high in places.
        m.box(x - 0.6, 0, -2.2, x + 0.6, 0.12, -1.1, MADE.wood, STEEL, k)
        m.box(x - 0.55, 0.12, -2.15, x + 0.55, roll < 0.2 ? 2.1 : 1.1, -1.15, MADE.brick, RUST, k)
      } else if (roll < 0.75) {
        // Sand, tipped off the back of a lorry.
        const r = 1 + roll * 0.5
        const top = [x, 0.95, -1.5] as const
        for (let a = 0; a < 9; a++) {
          const at = (t: number) => [x + Math.cos((t / 9) * Math.PI * 2) * r, -0.02, -1.5 - Math.sin((t / 9) * Math.PI * 2) * r * 0.75] as const
          m.quad(at(a), at(a + 1), top, top, MADE.earth, SAND, k)
        }
      } else {
        for (let b = 0; b < 7; b++) m.bar([x - 1.9, 0.1 + (b % 3) * 0.06, -1.9 + b * 0.09], [x + 1.9, 0.12 + (b % 3) * 0.06, -1.95 + b * 0.1], 0.05, MADE.concrete, STEEL)
      }
    }
  }
  // Two cabins at the end of the street the walk comes in by.
  for (const [x, z, turn] of [[251, STREET_Z - 13, -1], [249, STREET_Z + 13.5, 1]] as const) {
    m.yard(x, 0.2, z, turn)
    m.rising(-0.3, 3.4, 0.01, 0.05)
    for (const y of [0, 2.55]) {
      m.box(-3, y, 0, 3, y + 2.45, 2.4, MADE.sheet, y > 0 ? BLUE : CABIN, 3)
      for (const k of [-1.6, 0.4]) m.box(k, y + 0.95, -0.04, k + 1.1, y + 1.85, 0, MADE.glass, DARK, k + y)
    }
  }
  return m
}

/** The cranes, and the sites under them. */
export function createSite(air: Air, options: { bump: number; shadows: boolean }): Part {
  const root = new Group()
  const all = cranes()
  const material = inAir(new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 }), air, 'crane')
  const disposers: (() => void)[] = [() => material.dispose()]
  const instanced = (geometry: BufferGeometry): InstancedMesh => {
    const mesh = new InstancedMesh(geometry, material, all.length)
    mesh.frustumCulled = false
    mesh.castShadow = options.shadows
    if (options.shadows) disposers.push(ownShadow(mesh))
    disposers.push(() => geometry.dispose())
    root.add(mesh)
    return mesh
  }
  const masts = instanced(mast())
  const jibs = instanced(jib())
  const site = raise(buildSite(), air, options)
  root.add(site.mesh)
  disposers.push(site.dispose)

  const dummy = new Object3D()
  return {
    object: root,
    update(beat: Beat) {
      const city = beat.stage.city
      const seen = city > 0.001 && city < 0.999
      root.visible = seen
      if (!seen) return
      site.shared.uBuilt.value = city
      site.shared.uCleared.value = ramp(0.6, 0.74, city)
      site.shared.uLamps.value = beat.lamps
      all.forEach((crane, i) => {
        const up = craneUp(crane, city)
        // Down through the ground when it is not wanted: the ground hides what is below it.
        dummy.position.set(crane.x, -16 + (crane.top + 16) * up, crane.z)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.setScalar(1)
        dummy.updateMatrix()
        masts.setMatrixAt(i, dummy.matrix)
        // Folded away before it is down among the roofs.
        dummy.scale.setScalar(Math.max(1e-4, ramp(0.3, 0.6, up)))
        dummy.rotation.y = crane.turn + Math.sin(beat.t * 0.11 + i * 1.7) * 0.9
        dummy.updateMatrix()
        jibs.setMatrixAt(i, dummy.matrix)
      })
      masts.instanceMatrix.needsUpdate = true
      jibs.instanceMatrix.needsUpdate = true
    },
    dispose() {
      for (const dispose of disposers) dispose()
    },
  }
}
