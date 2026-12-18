import { BufferAttribute, BufferGeometry, Mesh, MeshDepthMaterial, MeshDistanceMaterial, MeshStandardMaterial, type Material } from 'three'
import { EVO_NOISE, PARS_HERE, inAir, type Air, type Shader } from './evoAir'
import { PLACE, groundAt, hash2, ramp } from './evoLand'
import { BUMP, LIN } from './evoMaterials'
import type { TreeSpot } from './evoStreet'
import type { Beat, Part } from './evoWalk'

/**
 * The town between the thatch and the city: a mahalla of one-storey houses.
 *
 * What the huts become. Each family has a yard behind a plastered wall, with a
 * painted iron gate on the lane; the house stands along one side of the yard
 * with its windows turned inwards, a carved-post veranda (the ayvan) in front
 * of it, a vine on a frame, a wooden platform to sit on, and a fruit tree. The
 * lane is the track the village wore, and it runs on to be the city's street.
 *
 * All of it is one mesh: every surface carries what it is made of and when it
 * goes up, so a wall rises course by course in bare brick, the roof goes on
 * once the walls are there, and the plaster last.
 */

const TOWN = PLACE.town

/** What a surface is made of. */
export const MADE = { plaster: 0, sheet: 1, wood: 2, glass: 3, gate: 4, leaf: 5, earth: 6, cloth: 7, concrete: 8, brick: 9 } as const

type Tint = readonly [number, number, number]
type Point = readonly [number, number, number]

const hex = (value: number): Tint => [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255]
const pick = <T>(list: readonly T[], roll: number): T => list[Math.min(list.length - 1, Math.floor(roll * list.length))]!

/**
 * Surfaces in a pile, each put up in a yard's own coordinates: x along the
 * lane, y up from the yard's floor, z in from the lane. A yard on the other
 * side of the lane is the same one turned half round.
 */
export class Pile {
  readonly position: number[] = []
  readonly normal: number[] = []
  readonly tint: number[] = []
  /** What it is made of; metres along it and up it; a number of the surface's own. */
  readonly made: number[] = []
  /** The height it rises from, how far it rises, and from when to when. */
  readonly grow: number[] = []
  readonly index: number[] = []
  private at = { x: 0, y: 0, z: 0, turn: 1 }
  private rises = { base: 0, height: 1, from: 0, takes: 1 }

  yard(x: number, y: number, z: number, turn: 1 | -1): void {
    this.at = { x, y, z, turn }
  }

  /** Whatever is put up next rises out of `base`, `height` of it, between `from` and `from + takes`. */
  rising(base: number, height: number, from: number, takes: number): void {
    this.rises = { base, height, from, takes }
  }

  /** Four corners, anticlockwise from the front; `a` to `b` is the way along it. */
  quad(a: Point, b: Point, c: Point, d: Point, made: number, tint: Tint, seed = 0): void {
    const { x, y, z, turn } = this.at
    const { base, height, from, takes } = this.rises
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
    const long = Math.hypot(...e1) || 1
    const ux = e1[0] / long
    const uy = e1[1] / long
    const uz = e1[2] / long
    const e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const
    let nx = uy * e2[2] - uz * e2[1]
    let ny = uz * e2[0] - ux * e2[2]
    let nz = ux * e2[1] - uy * e2[0]
    const size = Math.hypot(nx, ny, nz) || 1
    nx /= size
    ny /= size
    nz /= size
    const vx = ny * uz - nz * uy
    const vy = nz * ux - nx * uz
    const vz = nx * uy - ny * ux
    // Up a wall is counted from the yard's floor, so a stain at the foot of one is at its foot.
    const lift = Math.abs(ny) < 0.1 ? a[1] : 0
    const first = this.position.length / 3
    for (const p of [a, b, c, d]) {
      const dx = p[0] - a[0]
      const dy = p[1] - a[1]
      const dz = p[2] - a[2]
      this.position.push(x + turn * p[0], y + p[1], z + turn * p[2])
      this.normal.push(turn * nx, ny, turn * nz)
      this.tint.push(tint[0], tint[1], tint[2])
      this.made.push(made, dx * ux + dy * uy + dz * uz, dx * vx + dy * vy + dz * vz + lift, seed)
      this.grow.push(y + base, height, from, takes)
    }
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }

  /** A box from one corner to the other, without its underside. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, made: number, tint: Tint, seed = 0): void {
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], made, tint, seed)
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], made, tint, seed)
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], made, tint, seed)
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], made, tint, seed)
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], made, tint, seed)
  }

  /** A square bar from one point to another. */
  bar(a: Point, b: Point, thick: number, made: number, tint: Tint): void {
    const along = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
    const long = Math.hypot(...along) || 1
    const [ax, ay, az] = [along[0] / long, along[1] / long, along[2] / long]
    // Any direction across the bar will do, and then the one square to both.
    const side: Point = Math.abs(ay) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    let px = ay * side[2] - az * side[1]
    let py = az * side[0] - ax * side[2]
    let pz = ax * side[1] - ay * side[0]
    const size = Math.hypot(px, py, pz) || 1
    const h = thick / 2
    px = (px / size) * h
    py = (py / size) * h
    pz = (pz / size) * h
    const qx = ay * pz - az * py
    const qy = az * px - ax * pz
    const qz = ax * py - ay * px
    const ring = (p: Point): Point[] => [
      [p[0] + px + qx, p[1] + py + qy, p[2] + pz + qz],
      [p[0] - px + qx, p[1] - py + qy, p[2] - pz + qz],
      [p[0] - px - qx, p[1] - py - qy, p[2] - pz - qz],
      [p[0] + px - qx, p[1] + py - qy, p[2] + pz - qz],
    ]
    const from = ring(a)
    const to = ring(b)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.quad(from[i]!, from[j]!, to[j]!, to[i]!, made, tint)
    }
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3))
    geometry.setAttribute('aTint', new BufferAttribute(new Float32Array(this.tint), 3))
    geometry.setAttribute('aMade', new BufferAttribute(new Float32Array(this.made), 4))
    geometry.setAttribute('aGrow', new BufferAttribute(new Float32Array(this.grow), 4))
    geometry.setIndex(new BufferAttribute(new Uint32Array(this.index), 1))
    geometry.computeBoundingSphere()
    return geometry
  }
}

// -------------------------------------------------------------------- plan

/** The middle of the lane: the village's track, straightening into the city's street. */
export const laneAt = (x: number): number => {
  const { village, city } = PLACE
  return village.z + 14 + (city.street - village.z - 14) * ramp(village.x - 10, city.from, x)
}
/** From the middle of the lane to a yard's front wall. */
export const LANE = 5

export interface Yard {
  /** The middle of its front wall, and the level of its floor. */
  x: number
  y: number
  z: number
  /** 1 where the yard runs towards +z from its front, -1 where it runs the other way. */
  turn: 1 | -1
  wide: number
  deep: number
  seed: number
  /** When it starts to be built, 0 to 1 of the town's own building. */
  from: number
}

/** The yards: a row north of the lane, and three south of it with alleys between. */
export function yards(): Yard[] {
  const out: Yard[] = []
  const row = (front: (x: number) => number, turn: 1 | -1, deep: number, salt: number): void => {
    let x = TOWN.x0 + hash2(salt, 1) * 5
    for (let n = 0; x < TOWN.x1 - 13; n++) {
      const wide = Math.min(13.5 + hash2(n, salt + 3) * 4.5, TOWN.x1 - x)
      const middle = x + wide / 2
      const z = front(middle)
      // The floor is as high as the highest ground under it: the walls reach down to the rest.
      let y = -Infinity
      for (const ex of [-0.5, 0, 0.5]) for (const ez of [0, 0.5, 1]) y = Math.max(y, groundAt(middle + ex * wide, z + turn * ez * deep))
      const east = (middle - TOWN.x0) / (TOWN.x1 - TOWN.x0)
      out.push({ x: middle, y: y + 0.06, z, turn, wide, deep, seed: hash2(n * 5 + salt, salt * 11 + 2), from: 0.3 * east + 0.14 * hash2(n, salt + 7) })
      // Some yards share a wall, and some have a passage between them.
      x += wide + (hash2(n, salt + 9) < 0.2 ? 3.2 : 0.35)
    }
  }
  row((x) => laneAt(x) - LANE, -1, 13.5, 1)
  row((x) => laneAt(x) + LANE, 1, 13, 2)
  row(() => 15.5, 1, 11.5, 3)
  row(() => 30.5, 1, 11, 4)
  return out
}

/** A fruit tree for most yards, and a row of young ones down the lane. */
export function townTrees(): TreeSpot[] {
  const out: TreeSpot[] = []
  yards().forEach((yard, i) => {
    if (hash2(i, 41) < 0.68) {
      const side = yard.seed < 0.5 ? 1 : -1
      out.push({ x: yard.x + yard.turn * side * yard.wide * 0.26, z: yard.z + yard.turn * yard.deep * 0.42, scale: 0.4 + hash2(i, 43) * 0.16, park: true })
    }
  })
  for (let x = TOWN.x0 + 8, n = 0; x < TOWN.x1 - 6; x += 15, n++) out.push({ x, z: laneAt(x) + LANE - 1.5, scale: 0.46 + hash2(n, 47) * 0.14, park: true })
  return out
}

// ------------------------------------------------------------------ houses

const WALLS = [0xe9e2d2, 0xd9c4a0, 0xc9ab84, 0xe4dccb, 0xc5d3d4, 0xd8cdb6, 0xb9a07d, 0xdfd0b4].map(hex)
const ROOFS = [0x8c8f8e, 0x9a9d9b, 0x7c8083, 0x7d4a3a, 0x8e5a44, 0x6f7f74, 0xa3a7a8].map(hex)
const FRAMES = [0xeeeeea, 0x4f86a8, 0xe6e3da, 0x7a4c2c, 0x5a9aa0].map(hex)
const GATES = [0x1f5c86, 0x2d6b4c, 0x6a3524, 0x23506b, 0x3d7a5c, 0x54402f].map(hex)
const TIMBER = hex(0x6d4a2e)
const PALE = hex(0xa58a66)
const STONE = hex(0x8d877c)
const GLASS = hex(0x1b242b)
const LEAF = hex(0x55702e)
const FLOOR = hex(0xa79474)
const BRICK = hex(0xa8714c)

/** How far down the walls go from the floor, to meet ground that falls away under them. */
export const UNDER = -2.4
/** Eaves, in metres from the yard's floor: one storey, and no more. */
const EAVES = 3.15

/** A window in a wall that faces +z (`facing` 1) or -z, its middle at `x`: frame, bars, glass and sill. */
function opening(m: Pile, x: number, y0: number, wide: number, high: number, z: number, facing: 1 | -1, frame: Tint, seed: number, door = false): void {
  const out = (t: number) => z + facing * t
  const slab = (x0: number, y: number, x1: number, y1: number, t: number, made: number, tint: Tint) =>
    m.box(x0, y, Math.min(z, out(t)), x1, y1, Math.max(z, out(t)), made, tint, seed)
  const x0 = x - wide / 2
  const x1 = x + wide / 2
  const y1 = y0 + high
  const b = 0.09
  const pane = out(0.02)
  const glassFrom = door ? y0 + high * 0.42 : y0
  if (facing > 0) m.quad([x0, glassFrom, pane], [x1, glassFrom, pane], [x1, y1, pane], [x0, y1, pane], MADE.glass, GLASS, seed)
  else m.quad([x1, glassFrom, pane], [x0, glassFrom, pane], [x0, y1, pane], [x1, y1, pane], MADE.glass, GLASS, seed)
  slab(x0 - b, y0 - (door ? 0 : b), x0, y1 + b, 0.08, MADE.wood, frame)
  slab(x1, y0 - (door ? 0 : b), x1 + b, y1 + b, 0.08, MADE.wood, frame)
  slab(x0, y1, x1, y1 + b, 0.08, MADE.wood, frame)
  slab(x - 0.035, glassFrom, x + 0.035, y1, 0.06, MADE.wood, frame)
  slab(x0, y0 + high * 0.68, x1, y0 + high * 0.68 + 0.06, 0.06, MADE.wood, frame)
  if (door) slab(x0, y0, x1, glassFrom, 0.05, MADE.wood, frame)
  else {
    slab(x0, y0 - b, x1, y0, 0.08, MADE.wood, frame)
    slab(x0 - 0.16, y0 - b - 0.06, x1 + 0.16, y0 - b, 0.17, MADE.concrete, STONE)
  }
}

/** A pitched roof over a rectangle, its ridge along x; `hip` draws the ridge in from each end. */
function pitched(m: Pile, x0: number, x1: number, z0: number, z1: number, y: number, rise: number, hip: number, tint: Tint, gable: Tint, seed: number): void {
  const zm = (z0 + z1) / 2
  const top = y + rise
  const r0 = x0 + hip
  const r1 = x1 - hip
  m.quad([x0, y, z1], [x1, y, z1], [r1, top, zm], [r0, top, zm], MADE.sheet, tint, seed)
  m.quad([x1, y, z0], [x0, y, z0], [r0, top, zm], [r1, top, zm], MADE.sheet, tint, seed)
  const end = hip > 0 ? MADE.sheet : MADE.wood
  const face = hip > 0 ? tint : gable
  m.quad([x1, y, z1], [x1, y, z0], [r1, top, zm], [r1, top, zm], end, face, seed)
  m.quad([x0, y, z0], [x0, y, z1], [r0, top, zm], [r0, top, zm], end, face, seed)
  // What is seen from below, the boards along the eaves, and the cap on the ridge.
  m.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], MADE.wood, PALE, seed)
  m.box(x0, y - 0.14, z1 - 0.05, x1, y + 0.02, z1 + 0.02, MADE.wood, PALE, seed)
  m.box(x0, y - 0.14, z0 - 0.02, x1, y + 0.02, z0 + 0.05, MADE.wood, PALE, seed)
  m.box(x0 - 0.02, y - 0.14, z0, x0 + 0.05, y + 0.02, z1, MADE.wood, PALE, seed)
  m.box(x1 - 0.05, y - 0.14, z0, x1 + 0.02, y + 0.02, z1, MADE.wood, PALE, seed)
  m.box(r0 - 0.05, top - 0.06, zm - 0.12, r1 + 0.05, top + 0.05, zm + 0.12, MADE.gate, tint, 9)
}

/** One family's yard, and everything in it. */
function homestead(m: Pile, yard: Yard): void {
  const { wide, deep, seed, from } = yard
  const roll = (n: number) => hash2(Math.round(seed * 9973) + n, n * 31 + 5)
  const half = wide / 2
  const wall = pick(WALLS, roll(1))
  const yardWall = pick(WALLS, roll(2))
  const roof = pick(ROOFS, roll(3))
  const frame = pick(FRAMES, roll(4))
  const gate = pick(GATES, roll(5))
  // The gate on one side of the front, the wing down the other.
  const side = roll(6) < 0.5 ? -1 : 1
  m.yard(yard.x, yard.y, yard.z, yard.turn)

  const walls = from
  const roofs = from + 0.24
  const trim = from + 0.3
  const last = from + 0.42

  // ---- the yard's wall, its gate, its floor ---------------------------------
  const T = 0.14
  const high = 2.05 + roll(7) * 0.35
  const gx = side * (half - 2.6)
  const gw = 1.55
  m.rising(UNDER, high + 0.2 - UNDER, walls, 0.2)
  const run = (x0: number, z0: number, x1: number, z1: number) => {
    m.box(x0, UNDER, z0, x1, high, z1, MADE.plaster, yardWall, seed)
    m.box(x0 - 0.06, high, z0 - 0.06, x1 + 0.06, high + 0.1, z1 + 0.06, MADE.brick, BRICK, seed)
  }
  run(-half, 0, gx - gw - 0.3, 2 * T)
  run(gx + gw + 0.3, 0, half, 2 * T)
  run(-half, deep - 2 * T, half, deep)
  run(-half, 0, -half + 2 * T, deep)
  run(half - 2 * T, 0, half, deep)
  // Piers, and a little roof over the gate.
  m.rising(UNDER, 3.1 - UNDER, walls, 0.22)
  for (const k of [-1, 1]) m.box(gx + k * (gw + 0.17) - 0.22, UNDER, -0.12, gx + k * (gw + 0.17) + 0.22, 2.75, 0.4, MADE.brick, BRICK, seed)
  m.rising(2.4, 1.2, roofs, 0.1)
  pitched(m, gx - gw - 0.65, gx + gw + 0.65, -0.5, 0.78, 2.75, 0.42, 0.45, roof, PALE, seed)
  m.rising(-0.1, 2.9, trim, 0.1)
  for (const k of [-1, 1]) m.box(gx + (k < 0 ? -gw : 0.015), 0.06, 0.08, gx + (k < 0 ? -0.015 : gw), 2.62, 0.16, MADE.gate, gate, k < 0 ? 1 : 2)
  m.rising(-1, 1, walls + 0.14, 0.06)
  m.quad([-half, 0, deep], [half, 0, deep], [half, 0, 0], [-half, 0, 0], MADE.earth, FLOOR, seed)

  // ---- the house ------------------------------------------------------------
  // Four walls and not a block: while they are going up there is a room between them.
  const room = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, own: number) => {
    const t = 0.32
    m.box(x0, y0, z0, x1, y1, z0 + t, MADE.plaster, wall, own)
    m.box(x0, y0, z1 - t, x1, y1, z1, MADE.plaster, wall, own)
    m.box(x0, y0, z0 + t, x0 + t, y1, z1 - t, MADE.plaster, wall, own)
    m.box(x1 - t, y0, z0 + t, x1, y1, z1 - t, MADE.plaster, wall, own)
  }
  // Along the back of the yard, or on the lane with the yard behind it.
  const onLane = roll(8) < 0.36
  const hd = 4.9 + roll(9) * 0.7
  const hx0 = onLane ? (side > 0 ? -half : gx + gw + 0.6) : -half
  const hx1 = onLane ? (side > 0 ? gx - gw - 0.6 : half) : half
  const hz0 = onLane ? -0.02 : deep - hd
  const hz1 = onLane ? hd : deep + 0.02
  // The side of the house that looks into the yard.
  const look: 1 | -1 = onLane ? 1 : -1
  const face = onLane ? hz1 : hz0
  m.rising(UNDER, EAVES - UNDER, walls, 0.25)
  m.box(hx0 - 0.07, UNDER, hz0 - 0.07, hx1 + 0.07, 0.42, hz1 + 0.07, MADE.concrete, STONE, seed)
  room(hx0, hz0, hx1, hz1, 0.42, EAVES, seed)
  const over = 0.5
  const tall = (hd / 2 + over) * (0.42 + roll(10) * 0.14)
  m.rising(EAVES - 0.2, tall + 0.4, roofs, 0.12)
  pitched(m, hx0 - over, hx1 + over, hz0 - over, hz1 + over, EAVES, tall, roll(11) < 0.45 ? hd * 0.46 : 0, roof, wall, seed)
  m.rising(EAVES, tall + 1.6, roofs + 0.08, 0.08)
  const chimney = hx0 + (hx1 - hx0) * (0.25 + roll(12) * 0.5)
  m.box(chimney - 0.24, EAVES, (hz0 + hz1) / 2 + 0.5, chimney + 0.24, EAVES + tall + 0.65, (hz0 + hz1) / 2 + 0.98, MADE.brick, BRICK, seed)
  m.bar([chimney + 1.6, EAVES, (hz0 + hz1) / 2], [chimney + 1.6, EAVES + tall + 1.9, (hz0 + hz1) / 2], 0.05, MADE.concrete, STONE)
  for (const k of [0, 0.22, 0.44]) m.bar([chimney + 1.1 + k * 0.5, EAVES + tall + 1.8 - k, (hz0 + hz1) / 2], [chimney + 2.1 - k * 0.5, EAVES + tall + 1.8 - k, (hz0 + hz1) / 2], 0.03, MADE.concrete, STONE)

  // ---- the wing, down the side away from the gate -----------------------------
  const wing = roll(13) < 0.62 && !onLane
  const wx0 = side > 0 ? -half : half - 3.5
  if (wing) {
    const wz0 = deep - hd - 4.6
    m.rising(UNDER, 2.75 - UNDER, walls + 0.06, 0.22)
    room(wx0, wz0, wx0 + 3.5, deep - hd, UNDER, 2.6, seed + 0.3)
    m.rising(2.3, 1.6, roofs + 0.04, 0.12)
    pitched(m, wx0 - 0.35, wx0 + 3.85, wz0 - 0.4, deep - hd + 0.2, 2.6, 0.85, 0, roof, wall, seed)
    m.rising(0, 2.7, trim, 0.12)
    opening(m, wx0 + 1.75, 0.75, 1.1, 1.25, wz0, -1, frame, roll(14))
  }

  // ---- the veranda, with the windows and the door behind it -------------------
  const ax0 = (wing && side > 0 ? wx0 + 3.6 : hx0) + 0.35
  const ax1 = (wing && side < 0 ? wx0 - 0.1 : hx1) - 0.35
  const reach = 2.3
  const edge = face + look * reach
  const near = Math.min(face, edge)
  const far = Math.max(face, edge)
  m.rising(UNDER, 0.4 - UNDER, walls + 0.12, 0.12)
  m.box(ax0, UNDER, near, ax1, 0.4, far, MADE.brick, BRICK, seed)
  m.rising(0.3, 2.6, trim, 0.14)
  const posts = Math.max(3, Math.round((ax1 - ax0) / 2.3))
  for (let i = 0; i < posts; i++) {
    const px = ax0 + 0.2 + ((ax1 - ax0 - 0.4) * i) / (posts - 1)
    const pz = edge - look * 0.2
    m.box(px - 0.15, 0.4, pz - 0.15, px + 0.15, 0.72, pz + 0.15, MADE.wood, TIMBER, roll(15))
    m.bar([px, 0.72, pz], [px, 2.42, pz], 0.15, MADE.wood, TIMBER)
    m.box(px - 0.32, 2.42, pz - 0.09, px + 0.32, 2.56, pz + 0.09, MADE.wood, TIMBER, roll(15))
    if (i > 0 && i !== Math.floor(posts / 2)) {
      const before = ax0 + 0.2 + ((ax1 - ax0 - 0.4) * (i - 1)) / (posts - 1)
      m.bar([before, 1.08, pz], [px, 1.08, pz], 0.07, MADE.wood, TIMBER)
      for (let k = 1; k < 8; k++) m.bar([before + ((px - before) * k) / 8, 0.42, pz], [before + ((px - before) * k) / 8, 1.06, pz], 0.045, MADE.wood, TIMBER)
    }
  }
  m.box(ax0, 2.56, Math.min(edge, edge - look * 0.32), ax1, 2.74, Math.max(edge, edge - look * 0.32), MADE.wood, TIMBER, seed)
  // Its roof, carried on down from the eaves.
  m.rising(2.5, 0.8, roofs + 0.1, 0.1)
  const lip = edge + look * 0.35
  const hang = face + look * (over - 0.04)
  if (look > 0) {
    m.quad([ax0 - 0.2, 2.74, lip], [ax1 + 0.2, 2.74, lip], [ax1 + 0.2, EAVES - 0.03, hang], [ax0 - 0.2, EAVES - 0.03, hang], MADE.sheet, roof, seed)
    m.quad([ax1 + 0.2, 2.72, lip], [ax0 - 0.2, 2.72, lip], [ax0 - 0.2, EAVES - 0.07, hang], [ax1 + 0.2, EAVES - 0.07, hang], MADE.wood, PALE, seed)
  } else {
    m.quad([ax1 + 0.2, 2.74, lip], [ax0 - 0.2, 2.74, lip], [ax0 - 0.2, EAVES - 0.03, hang], [ax1 + 0.2, EAVES - 0.03, hang], MADE.sheet, roof, seed)
    m.quad([ax0 - 0.2, 2.72, lip], [ax1 + 0.2, 2.72, lip], [ax1 + 0.2, EAVES - 0.07, hang], [ax0 - 0.2, EAVES - 0.07, hang], MADE.wood, PALE, seed)
  }
  m.rising(0.3, 2.6, trim, 0.12)
  const bays = Math.max(3, Math.floor((ax1 - ax0) / 2.4))
  for (let i = 0; i < bays; i++) {
    const x = ax0 + ((ax1 - ax0) * (i + 0.5)) / bays
    if (i === Math.floor(bays / 2)) opening(m, x, 0.42, 1.0, 2.05, face, look, frame, roll(20 + i), true)
    else opening(m, x, 1.12, 1.35, 1.4, face, look, frame, roll(20 + i))
  }
  // A house on the lane has a pair of windows on it as well.
  if (onLane) for (const k of [0.28, 0.72]) opening(m, hx0 + (hx1 - hx0) * k, 1.25, 1.15, 1.25, hz0, -1, frame, roll(30 + k * 10))

  // ---- the yard's own things ---------------------------------------------------
  const yz0 = onLane ? hz1 + reach + 0.6 : 0.8
  const yz1 = onLane ? deep - 0.8 : face - reach - 0.6
  const middle = (yz0 + yz1) / 2
  // The vine on its frame, over the way from the gate to the door.
  if (roll(16) < 0.75) {
    const vx0 = side > 0 ? Math.max(gx - 2, -half + 4.2) : -half + 0.6
    const vx1 = side > 0 ? half - 0.6 : Math.min(gx + 2, half - 4.2)
    m.rising(0, 2.5, last, 0.12)
    for (const x of [vx0, vx1]) for (const z of [yz0 + 0.2, yz1]) m.bar([x, -0.1, z], [x, 2.4, z], 0.08, MADE.concrete, STONE)
    for (let k = 0; k <= 4; k++) m.bar([vx0, 2.4, yz0 + 0.2 + ((yz1 - yz0 - 0.2) * k) / 4], [vx1, 2.4, yz0 + 0.2 + ((yz1 - yz0 - 0.2) * k) / 4], 0.05, MADE.concrete, STONE)
    for (const y of [2.46, 2.6, 2.76]) m.quad([vx0 - 0.3, y, yz1 + 0.2], [vx1 + 0.3, y, yz1 + 0.2], [vx1 + 0.3, y, yz0], [vx0 - 0.3, y, yz0], MADE.leaf, LEAF, y)
    m.quad([vx0 - 0.1, 1.3, yz1 + 0.15], [vx1 + 0.1, 1.3, yz1 + 0.15], [vx1 + 0.1, 2.6, yz1 + 0.15], [vx0 - 0.1, 2.6, yz1 + 0.15], MADE.leaf, LEAF, 7)
  }
  // The platform to sit on, with its quilts.
  const sx = -side * (half - (wing ? 5.4 : 2.6))
  m.rising(-0.1, 1.3, last, 0.1)
  for (const ex of [-1, 1]) for (const ez of [-1, 1]) m.bar([sx + ex * 1.05, 0, middle + ez * 0.95], [sx + ex * 1.05, 0.95, middle + ez * 0.95], 0.09, MADE.wood, TIMBER)
  m.box(sx - 1.15, 0.42, middle - 1.05, sx + 1.15, 0.5, middle + 1.05, MADE.wood, TIMBER, seed)
  m.box(sx - 1.05, 0.5, middle - 0.95, sx + 1.05, 0.58, middle + 0.95, MADE.cloth, pick([hex(0x8e2430), hex(0x7a2a52), hex(0x2c5a7a)], roll(17)), seed)
  for (const ez of [-1, 1]) m.bar([sx - 1.05, 0.9, middle + ez * 0.95], [sx + 1.05, 0.9, middle + ez * 0.95], 0.06, MADE.wood, TIMBER)
  // A bed of something green along the wall.
  m.rising(-0.2, 0.9, last + 0.04, 0.1)
  const bed = side * (half - 0.9)
  for (let k = 0; k < 5; k++) {
    const z = yz0 + 1.6 + ((yz1 - yz0 - 2) * k) / 5
    m.quad([bed - 0.6, 0.02, z], [bed + 0.6, 0.02, z], [bed + 0.6, 0.55, z], [bed - 0.6, 0.55, z], MADE.leaf, LEAF, k + 11)
    m.quad([bed + 0.6, 0.02, z - 0.01], [bed - 0.6, 0.02, z - 0.01], [bed - 0.6, 0.55, z - 0.01], [bed + 0.6, 0.55, z - 0.01], MADE.leaf, LEAF, k + 11)
  }
}

/** The whole town in one pile: the yards, and the poles that bring the lane its light. */
export function buildTown(): Pile {
  const m = new Pile()
  for (const yard of yards()) homestead(m, yard)
  const POLE = 7.6
  const reach = 22
  const poleAt = (n: number): Point => {
    const x = TOWN.x0 + 4 + n * reach
    const z = laneAt(x) - LANE + 1.1
    return [x, groundAt(x, z), z]
  }
  const count = Math.floor((TOWN.x1 - TOWN.x0 - 4) / reach) + 1
  m.yard(0, 0, 0, 1)
  for (let n = 0; n < count; n++) {
    const [x, y, z] = poleAt(n)
    m.rising(y - 1, POLE + 2, 0.62 + n * 0.02, 0.1)
    m.bar([x, y - 1, z], [x, y + POLE, z], 0.22, MADE.concrete, STONE)
    m.bar([x, y + POLE - 0.5, z - 0.8], [x, y + POLE - 0.5, z + 0.8], 0.1, MADE.wood, TIMBER)
    if (n === 0) continue
    const [bx, by, bz] = poleAt(n - 1)
    m.rising(y - 1, POLE + 2, 0.8, 0.1)
    for (const off of [-0.7, 0, 0.7]) {
      let last: Point = [bx, by + POLE - 0.4, bz + off]
      for (let k = 1; k <= 6; k++) {
        const t = k / 6
        const next: Point = [bx + (x - bx) * t, by + (y - by) * t + POLE - 0.4 - 4 * 0.55 * t * (1 - t), bz + (z - bz) * t + off]
        m.bar(last, next, 0.035, MADE.concrete, hex(0x26262a))
        last = next
      }
    }
  }
  return m
}

// ----------------------------------------------------------------- shaders

const RISE_PARS = /* glsl */ `
  attribute vec4 aGrow;
  uniform float uBuilt;
  uniform float uCleared;
`
/** Walls go up course by course: nothing of a surface is drawn above where it has got to. */
const RISE_VERT = /* glsl */ `
  float evoK = clamp((uBuilt - aGrow.z) / aGrow.w, 0.0, 1.0);
  evoK = evoK * evoK * (3.0 - 2.0 * evoK);
  vec3 transformed = vec3(position.x, min(position.y, aGrow.x + aGrow.y * evoK) - uCleared * 6.0, position.z);
  if (evoK < 0.0005) transformed.y = -60.0;
`

const TOWN_FRAG = /* glsl */ `
  uniform float uLamps;
  uniform float uBump;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  varying vec3 vTint;
  varying vec4 vMade;
  varying vec3 vOut;
  varying float vDone;
  ${EVO_NOISE}
  ${LIN}
  ${BUMP}

  float evoTownRough;
  float evoTownHeight;
  vec3 evoTownGlow;

  // Two octaves: on a wall or a roof the other two of evoFbm are finer than a pixel, and cost as much.
  float evoPatch(vec2 p) {
    return evoNoise(p) * 0.64 + evoNoise(p * 2.3 + 7.7) * 0.36;
  }

  // Courses of brick: what each is, and the mortar between them.
  vec3 evoCourses(vec2 p, vec3 tint, float aa) {
    vec2 b = p / vec2(0.26, 0.085);
    b.x += 0.5 * mod(floor(b.y), 2.0);
    vec2 f = fract(b);
    float each = evoHash(floor(b));
    float near = 1.0 - smoothstep(0.03, 0.12, aa);
    float joint = max(step(f.x, 0.06), step(f.y, 0.16)) * near;
    evoTownHeight = (1.0 - joint) * 0.5;
    return mix(tint * (0.72 + 0.5 * each * near + 0.25 * (1.0 - near)), vec3(0.42, 0.38, 0.33), joint * 0.75);
  }

  vec3 evoTown() {
    vec3 tint = evoLin(vTint);
    float kind = vMade.x;
    vec2 p = vMade.yz;
    float seed = vMade.w;
    vec3 w = vEvoWorld;
    float aa = fwidth(p.x) + fwidth(p.y);
    float n1 = evoPatch(w.xz * 0.45 + w.y * 0.6);
    float n2 = evoNoise(vec2(p.x * 3.1 + seed * 40.0, p.y * 3.1));
    float n3 = evoNoise(p * 17.0 + seed * 13.0);
    evoTownRough = 0.94;
    evoTownHeight = 0.0;
    evoTownGlow = vec3(0.0);

    if (kind < 0.5) {
      // Plaster over brick: limewashed unevenly, dark and splashed at the foot,
      // streaked under the eaves, and gone in patches low down.
      vec3 raw = evoCourses(p, evoLin(vec3(0.66, 0.46, 0.32)), aa);
      float rough = evoTownHeight;
      vec3 coat = tint * (0.82 + 0.2 * n1 + 0.1 * n2);
      float splash = (1.0 - smoothstep(0.05, 0.85, p.y + (n2 - 0.5) * 0.7));
      coat = mix(coat, evoLin(vec3(0.42, 0.34, 0.25)), splash * 0.55);
      float streak = evoNoise(vec2(p.x * 5.0 + seed * 9.0, p.y * 0.35));
      coat *= 1.0 - 0.2 * smoothstep(0.55, 0.9, streak) * smoothstep(1.2, 3.0, p.y);
      float crack = abs(evoNoise(p * 0.9 + seed * 31.0) - 0.5);
      coat *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.012 + aa * 0.4, crack)) * step(0.55, fract(seed * 7.7));
      float gone = smoothstep(0.7, 0.78, evoPatch(p * vec2(0.55, 0.9) + seed * 17.0) + (1.0 - smoothstep(0.2, 1.4, p.y)) * 0.16);
      float coated = vDone * (1.0 - gone);
      evoTownHeight = mix(rough, 0.55 + n3 * 0.12 + n2 * 0.16, coated);
      return mix(raw, coat, coated);
    }
    if (kind < 1.5) {
      // Corrugated sheet: wave after wave of it, one row lapped over the next.
      float wave = p.x / 0.17;
      float near = 1.0 - smoothstep(0.02, 0.1, aa);
      evoTownHeight = (0.5 + 0.5 * sin(wave * 6.2831853)) * 0.9 * near;
      float row = p.y / 1.55;
      float lap = smoothstep(0.0, 0.05, fract(row));
      float sheet = evoHash(vec2(floor(p.x / 1.02), floor(row)) + seed * 50.0);
      vec3 c = tint * (0.74 + 0.3 * sheet) * (0.84 + 0.24 * n1);
      c *= mix(1.0, 0.72 + 0.4 * (0.5 + 0.5 * sin(wave * 6.2831853)), near);
      c *= 0.7 + 0.3 * lap;
      // Rain has run down it, and moss has got into the shaded end.
      c = mix(c, evoLin(vec3(0.36, 0.25, 0.17)), 0.4 * smoothstep(0.6, 0.85, evoNoise(vec2(p.x * 2.3 + seed * 7.0, p.y * 0.4))));
      c = mix(c, evoLin(vec3(0.3, 0.33, 0.2)), 0.35 * smoothstep(0.62, 0.8, n1));
      evoTownRough = 0.72;
      return c;
    }
    if (kind < 2.5) {
      float grain = evoNoise(vec2(min(p.x, p.y) * 46.0, max(p.x, p.y) * 2.2) + seed * 30.0);
      evoTownRough = 0.7;
      return tint * (0.78 + 0.3 * grain) * (0.9 + 0.2 * n2);
    }
    if (kind < 3.5) {
      // Panes: net curtains drawn part of the way, the sky over them, a lamp behind after dark.
      float curtain = smoothstep(0.35, 0.6, evoNoise(vec2(p.x * 9.0 + seed * 60.0, 1.0))) * step(0.3, fract(seed * 5.3));
      vec3 c = mix(tint * 0.6, vec3(0.5, 0.48, 0.44), curtain * 0.5);
      vec3 view = normalize(w - cameraPosition);
      vec3 up = reflect(view, vOut);
      float fresnel = 0.08 + 0.9 * pow(1.0 - clamp(dot(-view, vOut), 0.0, 1.0), 4.0);
      evoTownGlow = mix(uHorizon, uZenith, clamp(up.y * 1.3 + 0.2, 0.0, 1.0)) * fresnel * 0.8;
      float lit = step(evoHash(vec2(seed * 91.0, 3.0)), 0.66) * smoothstep(0.1, 0.5, uLamps);
      evoTownGlow += vec3(1.0, 0.68, 0.34) * lit * (0.9 + 0.8 * curtain) * 1.3;
      evoTownRough = 0.08;
      return c;
    }
    if (kind < 4.5) {
      // Painted iron: a frame, panels, and a row of studs — worn at its foot.
      vec2 cell = fract(vec2(p.x / 0.76, (p.y - 0.06) / 0.86)) - 0.5;
      float rim = smoothstep(0.38, 0.42, max(abs(cell.x), abs(cell.y)));
      float star = smoothstep(0.02, 0.0, abs(abs(cell.x) + abs(cell.y) - 0.24) - 0.02);
      evoTownHeight = rim * 0.6 + star * 0.5;
      vec3 c = tint * (0.8 + 0.3 * rim + 0.25 * star) * (0.88 + 0.2 * n2);
      c = mix(c, evoLin(vec3(0.34, 0.2, 0.12)), smoothstep(0.62, 0.82, n2 + (1.0 - smoothstep(0.0, 0.5, p.y)) * 0.3) * 0.7);
      evoTownRough = 0.46;
      return c;
    }
    if (kind < 5.5) {
      // Leaves: cut out of the sheet, in three shades.
      vec2 q = p * 5.5 + seed * 3.7;
      vec2 id = floor(q);
      vec2 at = fract(q) - 0.5 + (vec2(evoHash(id), evoHash(id + 5.0)) - 0.5) * 0.5;
      float there = evoHash(id + 9.0) * 0.55 + evoNoise(p * 0.8 + seed) * 0.75;
      if (length(at * vec2(1.0, 1.35)) > 0.47 || there < 0.42) discard;
      evoTownHeight = 0.5 - length(at);
      return tint * (0.55 + 0.9 * evoHash(id + 2.0)) * (0.8 + 0.5 * n1);
    }
    if (kind < 6.5) {
      // The yard's floor: earth swept and watered every morning, brick laid by the house.
      vec3 earth = tint * (0.72 + 0.35 * n1 + 0.14 * n2);
      evoTownHeight = n2 * 0.25 + n3 * 0.1;
      float wet = smoothstep(0.6, 0.75, evoPatch(w.xz * 0.35 + 9.0));
      evoTownRough = 0.96 - 0.3 * wet;
      return earth * (1.0 - 0.34 * wet);
    }
    if (kind < 7.5) {
      float band = step(0.5, fract(p.x * 1.9)) * 0.5 + step(0.72, fract(p.y * 2.6 + 0.2)) * 0.5;
      return mix(tint, evoLin(vec3(0.86, 0.66, 0.3)), band * 0.55) * (0.85 + 0.25 * n3);
    }
    if (kind < 8.5) return tint * (0.78 + 0.26 * n1 + 0.14 * n3);
    return evoCourses(p, tint, aa);
  }
`

const FINISHED = /* glsl */ `vDone = smoothstep(aGrow.z + aGrow.w * 1.15, aGrow.z + aGrow.w * 1.9, uBuilt);`

/** Gives a shadow's material the same rising, so a wall throws the shadow of as much of it as there is. */
function alsoRising<T extends Material>(material: T, shared: TownUniforms, key: string): T {
  material.onBeforeCompile = (shader: Shader) => {
    Object.assign(shader.uniforms, { uBuilt: shared.uBuilt, uCleared: shared.uCleared })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${RISE_PARS}`).replace('#include <begin_vertex>', RISE_VERT)
  }
  material.customProgramCacheKey = () => `evo:town-${key}`
  return material
}

interface TownUniforms {
  /** How much of it is up, 0 to 1. */
  uBuilt: { value: number }
  /** And how much of it has been cleared away again: a site's fences, not a town. */
  uCleared: { value: number }
  uLamps: { value: number }
}

export interface Raised {
  mesh: Mesh
  shared: TownUniforms
  dispose(): void
}

/** A pile made into something to look at: one mesh, one program whatever is in it. */
export function raise(pile: Pile, air: Air, options: { bump: number; shadows: boolean }): Raised {
  const shared: TownUniforms = { uBuilt: { value: 0 }, uCleared: { value: 0 }, uLamps: { value: 0 } }
  const material = inAir(new MeshStandardMaterial({ color: '#ffffff', roughness: 0.94, metalness: 0 }), air, 'town', (shader) => {
    Object.assign(shader.uniforms, shared, { uBump: { value: options.bump }, uZenith: air.uZenith, uHorizon: air.uHorizon })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${RISE_PARS}\nattribute vec3 aTint;\nattribute vec4 aMade;\nvarying vec3 vTint;\nvarying vec4 vMade;\nvarying vec3 vOut;\nvarying float vDone;`)
      .replace('#include <begin_vertex>', `${RISE_VERT}\nvTint = aTint;\nvMade = aMade;\nvOut = normal;\n${FINISHED}`)
    shader.fragmentShader = shader.fragmentShader
      .replace(PARS_HERE, `${PARS_HERE}\n${TOWN_FRAG}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = evoTown();')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = evoTownRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = evoBump(-vViewPosition, normal, evoTownHeight, uBump * (1.0 - smoothstep(14.0, 60.0, length(vViewPosition))));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += evoTownGlow;')
  })
  const geometry = pile.geometry()
  const mesh = new Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  mesh.castShadow = options.shadows
  mesh.receiveShadow = options.shadows
  const depth = alsoRising(new MeshDepthMaterial(), shared, 'depth')
  const distance = alsoRising(new MeshDistanceMaterial(), shared, 'distance')
  mesh.customDepthMaterial = depth
  mesh.customDistanceMaterial = distance
  return {
    mesh,
    shared,
    dispose() {
      geometry.dispose()
      material.dispose()
      depth.dispose()
      distance.dispose()
    },
  }
}

/** The town. It stands until the camera has gone by it into the street. */
export function createTown(air: Air, options: { bump: number; shadows: boolean }): Part {
  const town = raise(buildTown(), air, options)
  return {
    object: town.mesh,
    update(beat: Beat) {
      const seen = beat.stage.houses > 0.001 && beat.p < 0.665
      town.mesh.visible = seen
      if (!seen) return
      town.shared.uBuilt.value = beat.stage.houses
      town.shared.uLamps.value = beat.lamps
    },
    dispose: town.dispose,
  }
}
