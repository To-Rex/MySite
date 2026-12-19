import { FLOOD, GOLD, GRANITE, MARBLE, PAVING, ROOF, SURFACE, TURQUOISE, type Mass, type Point, type Profile, type Tint } from './evoMass'
import { MOSQUE } from './evoStreet'

/**
 * The white mosque at the back of the square.
 *
 * Built the way one is put together and not drawn on boxes: walls with
 * pointed niches cut into them, slender columns between the niches, mouldings
 * that stand out and throw a shadow, and a portal that is a room with one
 * side open — its vault stepping back in tiers of little stalactites to the
 * point of the arch. What is flat is drawn by the fragment shader
 * (`MOSQUE_GLSL`): tile, marble, the pierced screens, the carving of the door.
 */

/** Every arch here is the same shape: two arcs of this many times its half width, met in a point. */
const ARC = 1.45
/** How far the point of an arch is above where it springs, for one a metre either side of its middle. */
const POINT = Math.sqrt(ARC * ARC - (ARC - 1) ** 2)
/** Half the width of an arch `a` either side of its middle, `up` above where it springs. */
const archAt = (a: number, up: number): number => Math.max(0, a * (1 - ARC) + Math.sqrt(Math.max(0, (a * ARC) ** 2 - up * up)))

type Spot = readonly [number, number]

interface Arcade {
  /** How many arches, side by side. */
  bays: number
  /** Half the width of one, where its sill is, where it springs, and how far it goes in. */
  half: number
  sill: number
  spring: number
  depth: number
  /** What is at the back of it, if anything: without it one sees through. */
  back?: number
  /** Light coming from behind, 0 to 1: what the sides of the opening catch of it. */
  glow?: number
  /** Without the tile over it. */
  plain?: boolean
  /** What the wall round the arches is, if not marble. */
  face?: number
  segments?: number
}

/** An upright wall from one point of the ground to another, as `Mass.wall` has it, with pointed arches cut through its face. */
function arcade(m: Mass, [x0, z0]: Spot, [x1, z1]: Spot, y0: number, y1: number, { bays, half: a, sill, spring, depth, back, glow = 0, plain = false, face: kind = SURFACE.marble, segments = 6 }: Arcade): void {
  const length = Math.hypot(x1 - x0, z1 - z0)
  const ax = (x1 - x0) / length
  const az = (z1 - z0) / length
  const out: Point = [-az, 0, ax]
  const high = y1 - y0
  const at = (u: number, v: number, inward = 0): Point => [x0 + ax * u + az * inward, y0 + v, z0 + az * u - ax * inward]
  const face = (u0: number, u1: number, v0: number, v1: number): void =>
    m.quad([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], out, kind, MARBLE, glow, length, high)
  const bay = length / bays
  const point = spring + a * POINT
  // The tile over the arch stops at a frame a little above its point.
  const frame = Math.min(high, point + a * 0.16)
  // Round the opening, from the foot of one side to the foot of the other.
  const round: (readonly [number, number])[] = [[-a, sill], [-a, spring]]
  for (let i = 1; i <= segments * 2 - 1; i++) {
    const side = i <= segments ? -1 : 1
    const up = a * POINT * Math.sin(((i <= segments ? i : segments * 2 - i) / segments) * (Math.PI / 2))
    round.push([side * archAt(a, up), spring + up])
  }
  round[1 + segments] = [0, point]
  round.push([a, spring], [a, sill])

  for (let n = 0; n < bays; n++) {
    const mid = (n + 0.5) * bay
    for (const [u0, u1] of [[mid - bay / 2, mid - a], [mid + a, mid + bay / 2]] as const) {
      if (u1 - u0 < 1e-3) continue
      face(u0, u1, 0, spring)
      face(u0, u1, spring, high)
    }
    if (sill > 0) face(mid - a, mid + a, 0, sill)
    if (high - frame > 1e-3) face(mid - a, mid + a, frame, high)
    let along = 0
    for (let i = 0; i < round.length - 1; i++) {
      const [ua, va] = round[i]!
      const [ub, vb] = round[i + 1]!
      if (i > 0 && i < round.length - 2) {
        m.quad([at(mid + ua, va), at(mid + ub, vb), at(mid + ub, frame), at(mid + ua, frame)], [[ua, va], [ub, vb], [ub, frame], [ua, frame]], out, plain ? kind : SURFACE.spandrel, MARBLE, plain ? glow : spring, a, frame)
      }
      if (depth <= 0) continue
      // The side of the opening, going in.
      const step = Math.hypot(ub - ua, vb - va)
      const middle = at(mid, Math.min(spring, (va + vb) / 2), depth / 2)
      const here = at(mid + (ua + ub) / 2, (va + vb) / 2, depth / 2)
      m.quad(
        [at(mid + ua, va), at(mid + ub, vb), at(mid + ub, vb, depth), at(mid + ua, va, depth)],
        [[along, 0], [along + step, 0], [along + step, depth], [along, depth]],
        [middle[0] - here[0], middle[1] - here[1], middle[2] - here[2]],
        SURFACE.jamb,
        MARBLE,
        glow,
        step,
        depth,
      )
      along += step
    }
    if (depth > 0) m.quad([at(mid - a, sill), at(mid + a, sill), at(mid + a, sill, depth), at(mid - a, sill, depth)], [[0, 0], [a * 2, 0], [a * 2, depth], [0, depth]], [0, 1, 0], SURFACE.jamb, MARBLE, glow, a * 2, depth)
    if (back !== undefined) {
      m.quad([at(mid - a, sill, depth), at(mid + a, sill, depth), at(mid + a, point, depth), at(mid - a, point, depth)], [[-a, 0], [a, 0], [a, point - sill], [-a, point - sill]], out, back, MARBLE, spring - sill, a, point - sill)
    }
  }
}

/** A profile of `[out, up]` steps run right round a rectangle, mitred at its corners. */
function moulding(m: Mass, cx: number, cz: number, wide: number, deep: number, y: number, profile: Profile, kind: number, tint: Tint): void {
  const high = profile[profile.length - 1]![1] - profile[0]![1]
  for (let i = 0; i < profile.length - 1; i++) {
    const [a, ya] = profile[i]!
    const [b, yb] = profile[i + 1]!
    const steep = Math.hypot(b - a, yb - ya) || 1
    const lean = (yb - ya) / steep
    const rise = -(b - a) / steep
    const ring = (o: number): Spot[] => [[cx - wide / 2 - o, cz + deep / 2 + o], [cx + wide / 2 + o, cz + deep / 2 + o], [cx + wide / 2 + o, cz - deep / 2 - o], [cx - wide / 2 - o, cz - deep / 2 - o]]
    const lower = ring(a)
    const upper = ring(b)
    for (let s = 0; s < 4; s++) {
      const [p, q, r, t] = [lower[s]!, lower[(s + 1) % 4]!, upper[(s + 1) % 4]!, upper[s]!]
      const length = Math.hypot(q[0] - p[0], q[1] - p[1])
      const side = [[0, 1], [1, 0], [0, -1], [-1, 0]][s]!
      m.quad([[p[0], y + ya, p[1]], [q[0], y + ya, q[1]], [r[0], y + yb, r[1]], [t[0], y + yb, t[1]]], [[0, ya], [length, ya], [length, yb], [0, yb]], [side[0]! * lean, rise, side[1]! * lean], kind, tint, 0, length, high)
    }
  }
}

/** What stands out at the head of a wall: a bead, a row of little arches leaning out, a flat lip. Heights are down from the top. */
const CORNICE: Profile = [[0, -0.95], [0.1, -0.95], [0.1, -0.82], [0.14, -0.82], [0.42, -0.3], [0.5, -0.3], [0.5, 0], [0.2, 0]]
const COURSE: Profile = [[0, -0.16], [0.12, -0.12], [0.12, 0.06], [0, 0.12]]
const PLINTH: Profile = [[0.14, 0], [0.14, 0.7], [0, 0.82]]

/** A slender column, its foot at `y0`: a base, a shaft that swells a little, a capital. */
function column(m: Mass, x: number, z: number, y0: number, high: number, r: number): void {
  m.lathe(x, z, y0, [[r * 1.5, 0], [r * 1.5, r * 0.9], [r * 1.1, r * 1.5], [r * 1.22, r * 2.2], [r * 0.96, r * 2.9], [r, high * 0.4], [r * 0.82, high - r * 4], [r * 1.05, high - r * 3.7], [r * 0.9, high - r * 3.3], [r * 1.6, high - r * 0.8], [r * 1.6, high]], 10, SURFACE.column, MARBLE, { extra: r })
}

/** Corners of a regular figure of `sides`, in the order that turns a wall between two of them outwards. */
const corners = (cx: number, cz: number, r: number, sides: number): Spot[] =>
  Array.from({ length: sides + 1 }, (_, i) => {
    const a = -((i + 0.5) / sides) * Math.PI * 2
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r] as const
  })

/** A dome's outline, as shares of its radius and height: a little wider above its foot than at it, and drawn to a point. */
const DOME: Profile = [[0.93, 0], [0.97, 0.05], [0.995, 0.12], [1, 0.19], [0.985, 0.27], [0.95, 0.36], [0.9, 0.45], [0.83, 0.54], [0.74, 0.63], [0.63, 0.72], [0.5, 0.8], [0.36, 0.87], [0.22, 0.93], [0.09, 0.98], [0, 1]]
/** A minaret above its foot: a shaft that narrows between raised rings, and the three tiers that hold the gallery out. */
const MINARET: Profile = [
  [1.72, 3], [1.72, 3.2], [1.5, 3.5], [1.43, 8.3], [1.54, 8.4], [1.54, 8.6], [1.42, 8.7], [1.4, 9.9], [1.52, 10], [1.52, 10.2], [1.4, 10.3],
  [1.3, 16.5], [1.41, 16.6], [1.41, 16.8], [1.29, 16.9], [1.27, 18.1], [1.38, 18.2], [1.38, 18.4], [1.26, 18.5], [1.22, 22.4],
  [1.36, 22.5], [1.36, 22.8],
]
const CORBEL: Profile = [[1.36, 22.8], [1.4, 23.05], [1.62, 23.25], [1.62, 23.5], [1.84, 23.7], [1.84, 23.95], [2.06, 24.15], [2.06, 24.4]]
/** And the little dome on top of it. */
const MINARET_CAP: Profile = [[1.26, 28.8], [1.36, 29.15], [1.38, 29.5], [1.28, 29.95], [1.06, 30.4], [0.74, 30.8], [0.36, 31.15], [0, MOSQUE.minaret]]
const FINIAL: Profile = [[0.16, 0], [0.42, 0.25], [0.46, 0.45], [0.3, 0.75], [0.13, 0.9], [0.3, 1.12], [0.32, 1.25], [0.12, 1.5], [0.07, 1.6], [0.06, 2.1]]

/** A finial with a crescent on it, `size` of the one on the dome. */
function finial(m: Mass, x: number, z: number, y: number, size: number): void {
  m.lathe(x, z, y, FINIAL.map(([r, h]) => [r * size, h * size] as const), 10, SURFACE.stone, GOLD, { extra: 0.9 })
  const at = (i: number): Spot => {
    const a = (-0.5 - 0.82 + (i / 10) * 1.64) * Math.PI
    return [x + Math.cos(a) * 0.36 * size, y + (2.46 + Math.sin(a) * 0.36) * size]
  }
  const thick = (i: number) => (0.015 + 0.065 * Math.sin((i / 10) * Math.PI)) * size
  for (let i = 0; i < 10; i++) {
    const [ax, ay] = at(i)
    const [bx, by] = at(i + 1)
    m.tube(ax, ay, z, bx, by, z, thick(i), thick(i + 1), 6, GOLD, 0.9)
  }
}

/** The room behind the portal's arch: how wide and how deep, the height its vault springs from, and how much of each back corner is cut off. */
const IWAN = { half: 3, spring: 6.5, depth: 4.2, corner: 1.25 } as const

/** A minaret: a foot of eight sides, the shaft, the gallery, a lantern one sees through, a cap. */
function minaret(m: Mass, x: number, z: number): void {
  const foot = corners(x, z, 2.1, 8)
  for (let i = 0; i < 8; i++) arcade(m, foot[i]!, foot[i + 1]!, 0, 2.8, { bays: 1, half: 0.48, sill: 0.5, spring: 1.45, depth: 0.16, back: SURFACE.marble, segments: 4 })
  m.lathe(x, z, 0, [[2.12, 2.8], [2.12, 2.95], [1.7, 3.02]], 24, SURFACE.minaret, MARBLE, { crisp: true })
  m.lathe(x, z, 0, MINARET, 28, SURFACE.minaret, MARBLE, { crisp: true })
  m.lathe(x, z, 0, CORBEL, 64, SURFACE.minaret, MARBLE, { crisp: true, ribs: { count: 16, depth: 0.07 } })
  // The gallery: its edge, and a parapet pierced right through.
  m.lathe(x, z, 0, [[2.12, 24.4], [2.12, 24.56], [2.02, 24.56]], 24, SURFACE.minaret, MARBLE, { crisp: true })
  m.lathe(x, z, 0, [[2.02, 24.56], [2.02, 25.5]], 24, SURFACE.minaret, MARBLE, { crisp: true, extra: 1 })
  // The lantern: eight arches one sees the sky through, whitewashed inside, with a lamp in it.
  const outer = corners(x, z, 1.3, 8)
  const inner = corners(x, z, 1.1, 8)
  for (let i = 0; i < 8; i++) {
    arcade(m, outer[i]!, outer[i + 1]!, 24.5, 28.3, { bays: 1, half: 0.34, sill: 0.6, spring: 2.5, depth: 0.18, glow: 0.9, plain: true, segments: 4 })
    arcade(m, inner[i + 1]!, inner[i]!, 24.5, 28.3, { bays: 1, half: 0.34, sill: 0.6, spring: 2.5, depth: 0, glow: 1, plain: true, face: SURFACE.jamb, segments: 4 })
    m.lathe(outer[i]![0], outer[i]![1], 25, [[0.09, 0], [0.09, 3]], 6, SURFACE.column, MARBLE, { extra: 0.09 })
  }
  m.lathe(x, z, 25, [[0.3, 0], [0.3, 0.5], [0.16, 0.6], [0.16, 1.5], [0, 1.6]], 8, SURFACE.jamb, MARBLE, { crisp: true, extra: 1 })
  m.lathe(x, z, 0, [[1.3, 28.2], [1.62, 28.45], [1.62, 28.7], [1.26, 28.8]], 24, SURFACE.minaret, MARBLE, { crisp: true })
  m.lathe(x, z, 0, MINARET_CAP, 48, SURFACE.dome, TURQUOISE, { ribs: { count: 16, depth: 0.05 } })
  finial(m, x, z, MOSQUE.minaret - 0.1, 0.5)
}

/** The portal: frames within frames, and in the innermost an arch with a room behind it. */
function portalOf(m: Mass, x: number, front: number, step: number): void {
  const { portal } = MOSQUE
  const face = front + portal.depth
  const half = portal.width / 2
  const top = step + portal.height
  const { half: a, spring, depth, corner } = IWAN
  const s = step + spring

  // Its sides, with a tall niche in each, and the back that shows over the hall.
  for (const side of [1, -1] as const) {
    const near: Spot = [x + side * half, side > 0 ? face : front]
    const far: Spot = [x + side * half, side > 0 ? front : face]
    arcade(m, near, far, step, top, { bays: 1, half: 0.62, sill: 1.2, spring: 9.6, depth: 0.3, back: SURFACE.marble })
  }
  m.wall(x + half, front, x - half, front, step + MOSQUE.wall - 0.5, top, SURFACE.marble, MARBLE)
  m.slab(x - half, front, x + half, face, top, ROOF)
  moulding(m, x, front + portal.depth / 2, portal.width, portal.depth, top, CORNICE, SURFACE.cornice, MARBLE)
  // Its foot either side of the way in.
  for (const side of [1, -1]) {
    const wide = half - a - 0.24
    m.box(x + side * (half - wide / 2 + 0.07), face - 0.3, wide + 0.14, 0.9, step, step + 0.82, SURFACE.stone, GRANITE, GRANITE, SURFACE.stone, 0.3)
  }

  // The cornice takes the top metre of it: the frames begin under that.
  const crown = top - 0.95
  // Three frames, one inside another: marble, a band of tile set back from it, a raised bead. Each goes up one side, across and down the other.
  const frame = (outer: number, inner: number, z: number, kind: number, pattern: number): void => {
    const strips = [
      [x - half + outer, x - half + inner, step, crown - inner],
      [x + half - inner, x + half - outer, step, crown - inner],
      [x - half + outer, x + half - outer, crown - inner, crown - outer],
    ] as const
    strips.forEach(([xa, xb, ya, yb], i) => {
      // 'u' runs along the band and 'v' across it, whichever way the band goes.
      const uv: [Spot, Spot, Spot, Spot] = i < 2 ? [[0, 0], [0, xb - xa], [yb - ya, xb - xa], [yb - ya, 0]] : [[0, 0], [xb - xa, 0], [xb - xa, yb - ya], [0, yb - ya]]
      m.quad([[xa, ya, z], [xb, ya, z], [xb, yb, z], [xa, yb, z]], uv, [0, 0, 1], kind, MARBLE, pattern, i < 2 ? yb - ya : xb - xa, inner - outer)
    })
  }
  /** The edge between two frames that stand at different depths, all the way round: facing in where the outer one is nearer. */
  const edge = (at: number, near: number, far: number, inward: boolean): void => {
    const turn = inward ? 1 : -1
    for (const side of [1, -1]) {
      const ex = x + side * (half - at)
      m.quad([[ex, step, near], [ex, step, far], [ex, crown - at, far], [ex, crown - at, near]], [[0, 0], [0, near - far], [crown - at - step, near - far], [crown - at - step, 0]], [-side * turn, 0, 0], SURFACE.jamb, MARBLE, 0, 1, near - far)
    }
    m.quad([[x - half + at, crown - at, near], [x + half - at, crown - at, near], [x + half - at, crown - at, far], [x - half + at, crown - at, far]], [[0, 0], [1, 0], [1, near - far], [0, near - far]], [0, -turn, 0], SURFACE.jamb, MARBLE, 0, 1, near - far)
  }
  frame(0, 0.36, face, SURFACE.marble, 0)
  edge(0.36, face, face - 0.14, true)
  frame(0.36, 1.46, face - 0.14, SURFACE.tile, 1)
  edge(1.46, face - 0.04, face - 0.14, false)
  frame(1.46, 1.62, face - 0.04, SURFACE.marble, 0)
  edge(1.62, face - 0.04, face - 0.3, true)

  // The panel with the arch in it, a row of small blind arches over it.
  const back = face - 0.3
  const inside = half - 1.62
  const shelf = crown - 1.62 - 2.1
  arcade(m, [x - inside, back], [x + inside, back], step, shelf, { bays: 1, half: a, sill: 0, spring, depth: 0.55, segments: 10 })
  arcade(m, [x - inside, back], [x + inside, back], shelf, crown - 1.62, { bays: 7, half: 0.38, sill: 0.28, spring: 1.12, depth: 0.22, back: SURFACE.tile, segments: 4 })
  for (const side of [-1, 1]) column(m, x + side * (a + 0.16), back + 0.06, step, spring, 0.17)
  for (const side of [-1, 1]) column(m, x + side * (half - 0.04), face - 0.04, step, portal.height - 1, 0.24)

  // The room: straight sides, the back corners cut off. From the left of the opening round to the right.
  const mouth = back - 0.55
  const plan: Spot[] = [[-a, 0], [-a, depth - corner], [-a + corner, depth], [a - corner, depth], [a, depth - corner], [a, 0]]
  const spot = ([px, pz]: Spot): Spot => [x + px, mouth - pz]
  for (let i = 0; i < 5; i++) {
    const [p, q] = [spot(plan[i]!), spot(plan[i + 1]!)]
    const door = i === 2
    const wide = Math.hypot(q[0] - p[0], q[1] - p[1])
    arcade(m, p, q, step, step + 4.6, door ? { bays: 1, half: 1.2, sill: 0, spring: 2.75, depth: 0.5, back: SURFACE.door } : { bays: 1, half: wide * 0.3, sill: 0.82, spring: 3.1, depth: 0.22, back: SURFACE.window })
    m.wall(p[0], p[1], q[0], q[1], step + 4.6, step + 5.3, SURFACE.tile, MARBLE, 1)
    arcade(m, p, q, step + 5.3, s, { bays: door ? 3 : 1, half: 0.36, sill: 0.14, spring: 0.58, depth: 0.14, back: SURFACE.window, segments: 4 })
  }
  m.slab(x - a, mouth - depth, x + a, back, step + 0.01, PAVING, 0.35)

  // The vault: tiers that step in as they go up, each a ring of little pointed
  // cells, each hanging a little below the last, to the point of the arch.
  const tiers = 8
  const cells = 13
  const perimeter: number[] = [0]
  for (let i = 1; i < plan.length; i++) perimeter.push(perimeter[i - 1]! + Math.hypot(plan[i]![0] - plan[i - 1]![0], plan[i]![1] - plan[i - 1]![1]))
  const around = (t: number): Spot => {
    const want = t * perimeter[5]!
    let i = 1
    while (i < 5 && perimeter[i]! < want) i++
    const k = (want - perimeter[i - 1]!) / (perimeter[i]! - perimeter[i - 1]!)
    return [plan[i - 1]![0] + (plan[i]![0] - plan[i - 1]![0]) * k, plan[i - 1]![1] + (plan[i]![1] - plan[i - 1]![1]) * k]
  }
  const rise = a * POINT
  // Even steps in from the wall, not even steps up it: shallow tiers at the point, tall ones where the arch is nearly upright.
  const heightAt = (k: number): number => {
    const w = a * (1 - k / tiers)
    return Math.sqrt(Math.max(0, (a * ARC) ** 2 - (w - a * (1 - ARC)) ** 2))
  }
  const ring = (k: number, up: number, hang: number, flat = false): Point[] => {
    const share = archAt(a, heightAt(k)) / a
    return Array.from({ length: cells * 2 + 1 }, (_, j) => {
      const [px, pz] = around(j / (cells * 2))
      // Every other corner is drawn in; but not the two at the arch itself, which meet its edge.
      const out = flat || j % 2 || j === 0 || j === cells * 2
      return [x + px * share * (out ? 1 : 0.95), s + up - (out ? 0 : hang), mouth - pz * share * (out ? 1 : 0.9)] as const
    })
  }
  const level = (from: Point[], to: Point[], deep: number): void => {
    const gap = (j: number) => Math.hypot(from[j]![0] - to[j]![0], from[j]![2] - to[j]![2])
    for (let j = 0; j < cells * 2; j++) {
      if (gap(j) + gap(j + 1) < 1e-6) continue
      const u = j / 2
      m.quad([from[j]!, from[j + 1]!, to[j + 1]!, to[j]!], [[u, 0], [u + 0.5, 0], [u + 0.5, 1], [u, 1]], [0, -1, 0], SURFACE.vault, MARBLE, deep, 1, 0.3)
    }
  }
  level(ring(0, 0, 0, true), ring(0, 0, 0), 0)
  for (let k = 0; k < tiers; k++) {
    const foot = heightAt(k)
    const head = Math.min(rise, heightAt(k + 1))
    const hang = Math.min(0.2, (head - foot) * 0.4)
    const lower = ring(k, foot, k ? hang : 0)
    const upper = ring(k, head, 0)
    const next = ring(Math.min(k + 1, tiers - 0.02), head, Math.min(0.2, (heightAt(Math.min(tiers, k + 2)) - head) * 0.4))
    const deep = k / tiers
    for (let j = 0; j < cells * 2; j++) {
      const [p, q, r, t] = [lower[j]!, lower[j + 1]!, upper[j + 1]!, upper[j]!]
      const u = j / 2
      m.quad([p, q, r, t], [[u, 0], [u + 0.5, 0], [u + 0.5, 1], [u, 1]], [x - (p[0] + q[0]) / 2, -0.05, mouth + 0.6 - (p[2] + q[2]) / 2], SURFACE.vault, MARBLE, deep, 0, head - foot)
    }
    level(upper, next, deep)
  }
}

export function mosque(m: Mass): void {
  const { x, z, step, hall, wall, portal, wing, dome, minarets } = MOSQUE
  const front = z + hall / 2
  m.rising(0, MOSQUE.minaret + 2, 0.7, 0.26, FLOOD.mosque)
  // What it stands on: four steps, wider than all of it and out in front of the portal.
  const across = hall + wing.width * 2
  for (let i = 0; i < 4; i++) {
    m.box(x, z + 2.6 - i * 0.14, across + 6.4 - i * 0.7, hall + 11.2 - i * 0.7, (step * i) / 4, (step * (i + 1)) / 4, SURFACE.stone, GRANITE, PAVING, SURFACE.stone, 0.12)
  }

  const roof = step + wall
  const lower = step + wing.height
  // A low wing either side, set back a little from the hall's front.
  for (const side of [-1, 1]) {
    const cx = x + side * (hall / 2 + wing.width / 2)
    const cz = front - 2.4 - wing.depth / 2
    const [x0, x1, z0, z1] = [cx - wing.width / 2, cx + wing.width / 2, cz - wing.depth / 2, cz + wing.depth / 2]
    const niches = { half: 1.06, sill: 0.9, spring: 3.15, depth: 0.5, back: SURFACE.window }
    arcade(m, [x0, z1], [x1, z1], step, lower, { bays: 3, ...niches })
    if (side > 0) arcade(m, [x1, z1], [x1, z0], step, lower, { bays: 4, ...niches })
    else arcade(m, [x0, z0], [x0, z1], step, lower, { bays: 4, ...niches })
    m.wall(x1, z0, x0, z0, step, lower, SURFACE.marble, MARBLE)
    m.slab(x0, z0, x1, z1, lower - 0.02, ROOF)
    moulding(m, cx, cz, wing.width, wing.depth, lower, CORNICE, SURFACE.cornice, MARBLE)
    moulding(m, cx, cz, wing.width, wing.depth, step, PLINTH, SURFACE.stone, GRANITE)
    for (let i = 0; i <= 3; i++) column(m, x0 + (i / 3) * wing.width, z1 + 0.04, step + 0.82, wing.height - 1.75, 0.13)
    for (let i = 1; i <= 4; i++) column(m, side > 0 ? x1 + 0.04 : x0 - 0.04, z1 - (i / 4) * wing.depth, step + 0.82, wing.height - 1.75, 0.13)
  }

  // The hall: tall niches below, a row of windows over a string course, a frieze of tile under the cornice.
  const [hx0, hx1, hz0] = [x - hall / 2, x + hall / 2, z - hall / 2]
  const storey = step + 6.5
  const frieze = roof - 1.75
  const windows = { half: 0.62, sill: 0.45, spring: 1.35, depth: 0.4, back: SURFACE.window }
  for (const [xa, xb] of [[hx0, x - portal.width / 2], [x + portal.width / 2, hx1]] as const) {
    arcade(m, [xa, front], [xb, front], step, storey, { bays: 2, half: 1.02, sill: 0.9, spring: 3.7, depth: 0.55, back: SURFACE.window })
    arcade(m, [xa, front], [xb, front], storey, frieze, { bays: 2, ...windows })
    m.wall(xa, front, xb, front, frieze, roof - 0.95, SURFACE.tile, MARBLE, 0)
    for (let i = 0; i <= 2; i++) column(m, xa + (i / 2) * (xb - xa), front + 0.04, step + 0.82, 5.5, 0.15)
  }
  for (const [from, to] of [[[hx1, front], [hx1, hz0]], [[hx0, hz0], [hx0, front]]] as const) {
    m.wall(from[0], from[1], to[0], to[1], step, storey, SURFACE.marble, MARBLE)
    arcade(m, from, to, storey, frieze, { bays: 7, ...windows })
    m.wall(from[0], from[1], to[0], to[1], frieze, roof - 0.95, SURFACE.tile, MARBLE, 0)
  }
  m.wall(hx1, hz0, hx0, hz0, step, roof, SURFACE.marble, MARBLE)
  m.slab(hx0, hz0, hx1, front, roof - 0.02, ROOF)
  moulding(m, x, z, hall, hall, roof, CORNICE, SURFACE.cornice, MARBLE)
  moulding(m, x, z, hall, hall, storey, COURSE, SURFACE.stone, MARBLE)
  moulding(m, x, z, hall, hall, step, PLINTH, SURFACE.stone, GRANITE)

  portalOf(m, x, front, step)

  // The drum: sixteen sides with a window in each, a band of tile, a cornice of little arches; and the dome on it.
  const d = dome.drum
  const sides = corners(x, z, d + 0.15, 16)
  m.lathe(x, z, roof - 0.02, [[d + 0.75, 0], [d + 0.75, 0.4], [d, 0.5]], 32, SURFACE.stone, MARBLE, { crisp: true, extra: 0.2 })
  for (let i = 0; i < 16; i++) {
    arcade(m, sides[i]!, sides[i + 1]!, roof, roof + 2.95, { bays: 1, half: 0.62, sill: 0.8, spring: 1.8, depth: 0.45, back: SURFACE.window })
    m.wall(sides[i]![0], sides[i]![1], sides[i + 1]![0], sides[i + 1]![1], roof + 2.95, roof + 3.6, SURFACE.tile, MARBLE, 1)
    column(m, sides[i]![0], sides[i]![1], roof + 0.4, 2.55, 0.14)
  }
  m.lathe(x, z, roof, [[d, 3.6], [d + 0.2, 3.62], [d + 0.2, 3.72], [d + 0.62, 4.02], [d + 0.62, dome.drumHeight], [d - 0.2, dome.drumHeight]], 64, SURFACE.cornice, MARBLE, { crisp: true, extra: 1 })
  m.lathe(x, z, roof + dome.drumHeight, DOME.map(([r, y]) => [r * dome.r, y * dome.height] as const), 128, SURFACE.dome, TURQUOISE, { ribs: { count: 32, depth: 0.032 } })
  finial(m, x, z, roof + dome.drumHeight + dome.height - 0.15, 1)
  for (const [mx, mz] of minarets) minaret(m, mx, mz)
}

const near = MOSQUE.z + MOSQUE.hall / 2 + MOSQUE.portal.depth
/** The projectors on the ground that light it after dark: where each stands, and how strong it is. */
export const PROJECTORS = [
  [MOSQUE.x - 2.6, 0.5, near + 5, 1.1],
  [MOSQUE.x + 2.6, 0.5, near + 5, 1.1],
  [MOSQUE.x - 9, 0.5, near + 2.2, 0.8],
  [MOSQUE.x + 9, 0.5, near + 2.2, 0.8],
  [MOSQUE.x - 17.5, 0.5, near - 0.6, 0.62],
  [MOSQUE.x + 17.5, 0.5, near - 0.6, 0.62],
  [MOSQUE.x - 27, 0.5, MOSQUE.z, 0.5],
  [MOSQUE.x + 27, 0.5, MOSQUE.z, 0.5],
] as const

/** What the mosque's flat faces are drawn as, and how it is lit by night. Needs the square's palette and `WARM`, `COOL` before it. */
export const MOSQUE_GLSL = /* glsl */ `
  // Under a pointed arch, negative: 'p' from the middle of its sill, 'a' half
  // its width, 's' the height it springs from.
  float evoArch(vec2 p, float a, float s) {
    p.x = abs(p.x);
    float r = a * ${ARC.toFixed(2)};
    return p.y < s ? p.x - a : length(p - vec2(a - r, s)) - r;
  }

  // Strapwork: eight-pointed stars, the crosses left between them, and white
  // bands that bound both. 'p' in tiles; 'px' how much of a tile one pixel covers.
  vec3 evoTiles(vec2 p, float px) {
    vec2 q = abs(fract(p) - 0.5);
    float square = max(q.x, q.y);
    float diamond = (q.x + q.y) * 0.70710678;
    float star = min(square, diamond);
    float w = 0.02 + px;
    float strap = 1.0 - smoothstep(0.03, 0.03 + w, abs(star - 0.31));
    float thin = 1.0 - smoothstep(0.012, 0.012 + w, abs(max(square, diamond) - 0.24));
    float inside = 1.0 - smoothstep(0.31, 0.31 + w, star);
    vec3 c = mix(TURQ, COBALT, inside);
    c = mix(c, TURQ_PALE, (1.0 - smoothstep(0.15, 0.15 + w, max(square, diamond))) * inside);
    c = mix(c, OCHRE, (1.0 - smoothstep(0.07, 0.07 + w, length(q))) * 0.9);
    c = mix(c, WHITE, max(strap, thin * 0.8));
    // Each tile was fired by itself.
    c *= 0.9 + 0.2 * mix(evoHash(floor(p * 2.0)), 0.5, smoothstep(0.2, 0.6, px));
    // Too far off to be read: the one colour all of it comes to.
    return mix(c, mix(TURQ, COBALT, 0.4) * 1.15, smoothstep(0.3, 0.9, px));
  }

  // A scroll of stems and leaves on cobalt, between two lines: 'p.x' along the band, 'p.y' across it, 0 to 1.
  vec3 evoScroll(vec2 p, float px) {
    float w = 0.02 + px;
    float y = p.y - 0.5;
    float stem = sin(p.x * 3.14159265) * 0.26;
    float run = cos(p.x * 3.14159265) * 0.8;
    float line = 1.0 - smoothstep(0.022, 0.022 + w, abs(y - stem) / sqrt(1.0 + run * run));
    // A tendril curled into each bend of the stem, and a flower in the middle of the curl.
    float bend = floor(p.x) + 0.5;
    float side = mod(floor(p.x), 2.0) < 0.5 ? 1.0 : -1.0;
    vec2 c = vec2(p.x - bend, (y + side * 0.1) * 1.0);
    float r = length(c);
    float curl = abs(fract((atan(c.y * side, c.x) / 6.2831853) - r * 3.2) - 0.5) / 3.2;
    line = max(line, (1.0 - smoothstep(0.018, 0.018 + w, curl - 0.0)) * step(r, 0.34) * step(0.1, r));
    float petals = r - 0.085 * (0.75 + 0.25 * cos(atan(c.y, c.x) * 6.0));
    float flower = 1.0 - smoothstep(0.0, w, petals);
    vec2 leafAt = vec2(abs(fract(p.x + 0.5) - 0.5) - 0.16, y + side * 0.36 * sign(fract(p.x) - 0.5));
    float leaf = 1.0 - smoothstep(0.0, w, length(leafAt * vec2(1.0, 2.2)) - 0.1);
    vec3 col = mix(COBALT * 0.8, TURQ_PALE, leaf);
    col = mix(col, WHITE, clamp(line, 0.0, 1.0));
    col = mix(col, OCHRE, flower);
    float edge = min(p.y, 1.0 - p.y);
    col = mix(TURQ, col, smoothstep(0.07, 0.07 + w, edge));
    col = mix(WHITE, col, smoothstep(0.02, 0.02 + w, abs(edge - 0.075)));
    return mix(col, mix(COBALT, TURQ_PALE, 0.42), smoothstep(0.25, 0.8, px));
  }

  // Marble in courses: 'uv' in metres, 'px' the metres one pixel covers. Veined,
  // each slab a little its own shade, and streaked by years of rain.
  vec3 evoMarble(vec2 uv, float px, inout float gloss) {
    vec2 block = vec2(uv.x / 1.2 + 0.5 * floor(uv.y / 0.6), uv.y / 0.6);
    vec2 id = floor(block);
    float own = evoHash(id);
    float close = 1.0 - smoothstep(0.015, 0.09, px);
    vec2 slab = uv + own * 17.0;
    float cloud = evoFbm(slab * vec2(0.7, 1.3) + 3.0);
    float vein = abs(evoNoise(slab * vec2(1.1, 2.3) + cloud * 2.5) - 0.5);
    vec3 c = MARBLE * (0.9 + 0.12 * cloud);
    c = mix(c, vec3(0.42, 0.43, 0.46), 0.3 * close * (1.0 - smoothstep(0.0, 0.05, vein)));
    vec2 gap = min(fract(block), 1.0 - fract(block)) * vec2(1.2, 0.6);
    float joint = 1.0 - smoothstep(0.004, 0.012 + px, min(gap.x, gap.y));
    c *= (1.0 - 0.3 * joint * close) * (1.0 + 0.09 * (own - 0.5) * close);
    float streak = evoNoise(vec2(uv.x * 2.6, uv.y * 0.22 + 9.0));
    c *= 1.0 - 0.1 * smoothstep(0.55, 0.9, streak);
    gloss = 0.2 + 0.16 * own * close;
    return c;
  }

  // A pierced screen: how open it is at a point, 'p' in its cells.
  float evoLattice(vec2 p, float px) {
    vec2 q = abs(fract(p) - 0.5);
    float square = max(q.x, q.y);
    float diamond = (q.x + q.y) * 0.70710678;
    float bar = 1.0 - smoothstep(0.03, 0.045 + px * 0.6, abs(min(square, diamond) - 0.3));
    bar = max(bar, 1.0 - smoothstep(0.012, 0.028 + px * 0.6, abs(max(square, diamond) - 0.2)));
    return 1.0 - mix(bar, 0.36, smoothstep(0.25, 0.8, px));
  }

  // The back of a niche: a frame, a pierced screen, and through the screen a room with a chandelier in it.
  void evoWindow(vec2 uv, vec2 dim, float s, vec3 view, vec3 n, inout vec3 albedo, inout float gloss, inout vec3 emit, inout float occ) {
    float px = fwidth(uv.x) + fwidth(uv.y);
    float d = evoArch(uv, dim.x, s);
    albedo = evoMarble(uv, px, gloss);
    // Dark where the arch overhangs it, lighter towards the sill.
    occ = mix(0.42, 0.9, smoothstep(0.0, 0.5, -d)) * mix(1.0, 0.72, smoothstep(0.4, 1.0, uv.y / dim.y));
    float inner = evoArch(uv, dim.x - 0.16, s);
    if (inner < 0.0 && uv.y > 0.14) {
      float cell = min(0.36, dim.x * 0.4);
      float open = evoLattice(uv / cell, px / cell);
      float glass = open * smoothstep(0.0, 0.03 + px, -inner - 0.04);
      albedo = mix(WHITE * 0.72, GLASS * 0.6, glass);
      gloss = mix(gloss, 0.9, glass);
      vec2 deep = uv + view.xy / max(-dot(view, n), 0.2) * 1.6;
      float lamp = exp(-dot(deep - vec2(0.0, dim.y * 0.72), deep - vec2(0.0, dim.y * 0.72)) * 0.9);
      emit += WARM * vec3(1.0, 0.86, 0.66) * glass * uLamps * (0.75 + 2.2 * lamp);
    } else if (inner < 0.05 + px && uv.y > 0.1) {
      albedo = mix(TURQ, COBALT, step(0.02, inner));
      gloss = 0.6;
    }
  }

  // Two leaves of carved walnut under a lattice of light.
  void evoDoor(vec2 uv, vec2 dim, float s, inout vec3 albedo, inout float gloss, inout vec3 emit, inout float occ) {
    float px = fwidth(uv.x) + fwidth(uv.y);
    float d = evoArch(uv, dim.x, s);
    occ = mix(0.4, 0.95, smoothstep(0.0, 0.5, -d));
    if (uv.y > s + 0.12) {
      float open = evoLattice(uv / 0.3, px / 0.3);
      albedo = mix(WALNUT * 1.2, GLASS, open);
      emit += WARM * open * uLamps * 2.2;
      return;
    }
    float x = abs(uv.x);
    float fine = 1.0 - smoothstep(0.03, 0.2, px);
    vec2 panel = vec2(x / (dim.x * 0.96), uv.y / (s / 3.0));
    vec2 in0 = abs(fract(panel) - 0.5);
    float rim = max(in0.x * 1.0, in0.y);
    vec2 q = abs(fract(vec2(x * 4.0, uv.y * 4.0)) - 0.5);
    float star = min(max(q.x, q.y), (q.x + q.y) * 0.70710678);
    albedo = WALNUT * (0.7 + 0.55 * evoNoise(vec2(x * 26.0, uv.y * 1.7)));
    float carve = smoothstep(0.34, 0.3, star) - smoothstep(0.27, 0.23, star) * 0.7;
    albedo *= 1.0 + fine * (rim < 0.38 ? 0.8 * (carve - 0.4) : 0.25 - 0.9 * (1.0 - smoothstep(0.0, 0.03 + px, abs(rim - 0.4))));
    albedo *= 1.0 - 0.8 * (1.0 - smoothstep(0.008, 0.02 + px, x));
    // A ring handle on each leaf, and a kick plate, of brass.
    float ring = abs(length(vec2(x - 0.16, uv.y - 1.25)) - 0.085) - 0.016;
    float brass = max(1.0 - smoothstep(0.0, px, ring), step(uv.y, 0.22) * step(0.03, x));
    albedo = mix(albedo, OCHRE * 0.7, brass);
    gloss = mix(0.38, 0.8, brass);
  }

  // The dome: glazed brick in courses between its ribs, a girdle of tile round the foot.
  void evoDome(vec2 uv, vec2 dim, inout vec3 albedo, inout float gloss) {
    bool big = dim.x > 4.0;
    float t = (uv.y - (big ? 0.0 : 28.8)) / dim.y;
    float ribs = big ? 32.0 : 16.0;
    float across = abs(fract(uv.x * ribs) - 0.5) * 2.0;
    float far = smoothstep(0.35, 1.1, fwidth(uv.x) * ribs);
    albedo = mix(TURQ_PALE, TURQ_DEEP, mix(across * across, 0.4, far));
    // The joint in the valley between two ribs, and a fine white line up the crest.
    albedo *= 1.0 - 0.5 * smoothstep(0.86, 1.0, across) * (1.0 - far);
    vec2 brick = vec2(uv.x * ribs * 5.0, uv.y * (big ? 3.4 : 8.0));
    float coarse = smoothstep(0.3, 1.0, fwidth(brick.y) + fwidth(brick.x));
    float own = mix(evoHash(floor(brick)), 0.5, coarse);
    albedo *= 0.84 + 0.32 * own;
    vec2 gap = min(fract(brick), 1.0 - fract(brick));
    albedo *= 1.0 - 0.28 * (1.0 - smoothstep(0.03, 0.1, min(gap.x, gap.y))) * (1.0 - coarse);
    albedo = mix(albedo, vec3(0.24, 0.3, 0.3), 0.16 * smoothstep(0.45, 0.8, evoNoise(vec2(uv.x * 60.0, uv.y * 0.35))));
    gloss = 0.62 + 0.36 * own;
    if (big && uv.y < 1.25) {
      float round = uv.x * 6.2831853 * dim.x;
      float px = fwidth(round) + fwidth(uv.y);
      albedo = uv.y < 0.95 ? evoScroll(vec2(round / 0.95, uv.y / 0.95), px / 0.95) : evoTiles(vec2(round, uv.y - 0.95) / 0.3, px / 0.3);
      gloss = 0.75;
    }
  }

  // The tile over an arch: a scroll of leaves in each corner, bound by a line of blue along the arch and the frame.
  void evoSpandrel(vec2 uv, vec2 dim, float s, inout vec3 albedo, inout float gloss) {
    float px = fwidth(uv.x) + fwidth(uv.y);
    float d = evoArch(uv, dim.x, s);
    float edge = min(min(d, dim.y - uv.y), dim.x - abs(uv.x) + 0.02);
    float size = clamp(dim.x * 0.42, 0.22, 0.8);
    vec2 p = vec2(abs(uv.x) + uv.y, uv.y - abs(uv.x)) * 0.70710678 / size;
    albedo = evoScroll(vec2(p.x, fract(p.y)), px / size);
    float line = dim.x * 0.035 + 0.015;
    albedo = mix(albedo, WHITE, 1.0 - smoothstep(line, line + px, edge));
    albedo = mix(albedo, COBALT, (1.0 - smoothstep(line * 0.35, line * 0.35 + px, abs(edge - line * 1.4))) * 0.9);
    gloss = 0.65;
  }

  void evoMinaret(vec2 uv, float pierced, inout vec3 albedo, inout float gloss, inout float occ, inout float alpha) {
    float y = uv.y;
    float round = uv.x * 6.2831853 * 1.4;
    float px = fwidth(round) + fwidth(y);
    if (pierced > 0.5) {
      // The gallery's parapet: stars cut right through the marble, between two rails.
      albedo = MARBLE;
      float v = (y - 24.56) / 0.94;
      float cell = 6.2831853 * 2.02 / 22.0;
      vec2 p = vec2(uv.x * 22.0, (v - 0.5) * 0.94 / cell + 0.5);
      alpha = v > 0.86 || v < 0.1 ? 1.0 : 1.0 - evoLattice(p, px / cell);
      return;
    }
    albedo = evoMarble(vec2(round, y), px, gloss);
    // Two bands of tile on the shaft, each between two raised rings; and in between, a net of glazed brick laid into the marble.
    bool lower = y > 8.7 && y < 9.9;
    bool upper = y > 16.9 && y < 18.1;
    if (lower || upper) {
      float v = (y - (lower ? 8.7 : 16.9)) / 1.2;
      albedo = evoScroll(vec2(uv.x * 8.0, v), px / 1.2);
      gloss = 0.65;
    } else if ((y > 10.3 && y < 16.5) || (y > 3.5 && y < 8.3)) {
      vec2 q = abs(fract(vec2(uv.x * 8.0, y / 1.3)) - 0.5);
      float net = abs(q.x + q.y - 0.5);
      float line = 1.0 - smoothstep(0.022, 0.034 + px * 0.8, net);
      float knot = 1.0 - smoothstep(0.055, 0.07 + px * 0.8, min(max(q.x, q.y), max(abs(q.x - 0.5), abs(q.y - 0.5))));
      float fine = 1.0 - smoothstep(0.15, 0.5, px);
      albedo = mix(albedo, TURQ, line * 0.8 * fine + 0.1 * (1.0 - fine));
      albedo = mix(albedo, COBALT, knot * fine);
      gloss = mix(gloss, 0.6, line * fine);
    } else if (y > 22.8 && y < 24.4) {
      // The stalactites under the gallery: dark in the hollows, a blue edge on each tier.
      float tier = fract((y - 22.8) / 0.45);
      float cell = abs(fract(uv.x * 16.0) - 0.5) * 2.0;
      float far = smoothstep(0.3, 1.0, fwidth(uv.x) * 16.0);
      occ *= mix(mix(0.95, 0.45, smoothstep(0.5, 1.0, cell)), 0.7, far) * mix(0.75, 1.0, tier);
      albedo = mix(albedo, TURQ, step(0.8, tier) * 0.8);
    } else if (y > 18.5 && y < 22.4) {
      // Fluted up to the corbel.
      float flute = abs(fract(uv.x * 24.0) - 0.5) * 2.0;
      occ *= mix(0.72 + 0.28 * smoothstep(0.0, 0.5, flute), 0.9, smoothstep(0.3, 1.0, fwidth(uv.x) * 24.0));
    }
  }

  // The vault's stalactites: white, picked out along their edges in blue, darker the deeper in.
  void evoVault(vec2 uv, vec2 dim, float deep, vec3 n, inout vec3 albedo, inout float gloss, inout float occ) {
    float px = fwidth(uv.x) * 0.8 + fwidth(uv.y) * dim.y;
    float across = abs(fract(uv.x) - 0.5) * 2.0;
    bool under = dim.x > 0.5;
    albedo = WHITE * (under ? 0.82 : 0.96);
    float fine = 1.0 - smoothstep(0.12, 0.5, px);
    float edge = max(smoothstep(0.86, 0.96, across), under ? 0.0 : smoothstep(0.86, 0.97, uv.y));
    albedo = mix(albedo, COBALT, edge * 0.75 * fine);
    if (under) albedo = mix(albedo, TURQ, 0.55 * smoothstep(0.7, 0.2, across) * fine);
    else {
      // Each cell a little pointed hollow, its edge drawn in blue.
      float d = evoArch(vec2(across * 0.5, uv.y), 0.36, 0.3);
      albedo = mix(albedo, TURQ, (1.0 - smoothstep(0.025, 0.04 + px, abs(d))) * 0.8 * fine);
      albedo *= 1.0 - 0.28 * (1.0 - smoothstep(-0.05, 0.02, d)) * fine;
    }
    gloss = 0.3;
    occ = mix(0.5, 0.3, deep) * (under ? 0.8 : mix(1.0, 0.6, uv.y));
  }

  void evoColumn(vec2 uv, vec2 dim, float r, inout vec3 albedo, inout float gloss, inout float occ) {
    float v = uv.y;
    float px = fwidth(v);
    albedo = MARBLE * (0.94 + 0.1 * evoNoise(vec2(uv.x * 6.0, v * 2.0)));
    gloss = 0.45;
    // A carved spiral up the shaft, leaves on the capital.
    if (v > r * 3.0 && v < dim.y - r * 4.0) {
      float turn = abs(fract(uv.x * 3.0 + v / (r * 7.0)) - 0.5) * 2.0;
      albedo *= mix(0.72 + 0.34 * smoothstep(0.0, 0.5, turn), 0.94, smoothstep(0.2, 0.7, px / (r * 2.0)));
    } else if (v > dim.y - r * 3.4) {
      float leaf = abs(fract(uv.x * 10.0) - 0.5) * 2.0;
      albedo *= mix(0.6 + 0.4 * leaf, 0.85, smoothstep(0.2, 0.8, px / r));
    }
  }

  // A cornice: the leaning part of it a row of little pointed arches, each a hollow.
  void evoCornice(vec2 uv, vec2 dim, float turned, inout vec3 albedo, inout float gloss, inout float occ) {
    float v = turned > 0.5 ? (uv.y - 3.72) / 0.3 : (uv.y + 0.82) / 0.52;
    float along = turned > 0.5 ? uv.x * 6.2831853 * dim.x : uv.x;
    float px = fwidth(along) + fwidth(uv.y);
    albedo = evoMarble(vec2(along, uv.y), px, gloss);
    if (v > 0.0 && v < 1.0) {
      float cell = turned > 0.5 ? 0.42 : 0.5;
      vec2 p = vec2((fract(along / cell) - 0.5) * cell, v * 0.5);
      float d = evoArch(p, cell * 0.36, 0.14);
      float fine = 1.0 - smoothstep(0.1, 0.35, px);
      float hollow = 1.0 - smoothstep(-0.02, 0.02 + px, d);
      occ *= mix(0.62, mix(0.95, 0.4 + 0.3 * v, hollow), fine);
      albedo = mix(albedo, TURQ, hollow * 0.55 * fine + 0.14 * (1.0 - fine));
    } else if (v >= 1.0) {
      // The lip over it, and along that the line where the rain runs off.
      albedo *= 1.0 - 0.12 * evoNoise(vec2(along * 1.7, 4.0));
    }
  }

  // Two lamps high in the portal's room, either side, throwing up into the vault and down the walls.
  vec3 evoIwanLight(vec3 at, vec3 n) {
    vec3 in0 = at - vec3(${MOSQUE.x.toFixed(1)}, 0.0, ${(near - 0.3).toFixed(2)});
    if (abs(in0.x) > 3.2 || in0.z > 0.0 || in0.z < -6.0 || at.y > 13.0) return vec3(0.0);
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      vec3 to = vec3(i == 0 ? -1.9 : 1.9, 5.6, -1.6) - vec3(in0.x, at.y, in0.z);
      float d2 = dot(to, to);
      sum += max(dot(n, to / sqrt(d2)) + 0.2, 0.0) / (d2 + 4.0);
    }
    return vec3(1.0, 0.74, 0.42) * (sum * 4.2 + 0.1);
  }

  // What the ground's projectors, and the ones on the roof round the drum, put on a surface after dark.
  vec3 evoProjectors(vec3 at, vec3 n, float kind) {
    vec4 from[${PROJECTORS.length}];
    ${PROJECTORS.map(([px, py, pz, strong], i) => `from[${i}] = vec4(${px.toFixed(2)}, ${py.toFixed(2)}, ${pz.toFixed(2)}, ${strong.toFixed(2)});`).join('\n    ')}
    float roof = ${(MOSQUE.step + MOSQUE.wall).toFixed(2)};
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${PROJECTORS.length}; i++) {
      vec3 to = from[i].xyz - at;
      float d = length(to);
      // A narrow beam tilted up: it thins with the distance, not with its square.
      sum += vec3(1.0, 0.88, 0.7) * from[i].w * max(dot(n, to / d), 0.0) * 8.0 / (d * (1.0 + d * 0.05) + 5.5);
    }
    vec2 side = at.xz - vec2(${MOSQUE.x.toFixed(1)}, ${MOSQUE.z.toFixed(1)});
    if (at.y > roof && dot(side, side) < 130.0) {
      // Cool ones for the dome, on the four corners of the roof.
      for (int i = 0; i < 4; i++) {
        vec3 to = vec3(${MOSQUE.x.toFixed(1)} + (i < 2 ? -11.0 : 11.0), roof + 0.4, ${MOSQUE.z.toFixed(1)} + (i == 0 || i == 2 ? -11.0 : 11.0)) - at;
        float d = length(to);
        sum += vec3(0.74, 0.9, 1.0) * max(dot(n, to / d) + 0.15, 0.0) * 11.0 / (d + 7.0);
      }
    }
    if (kind > 4.5 && kind < 5.5 || at.y > 12.0 && abs(side.x) > 12.5) {
      // Four at the foot of each minaret, straight up it.
      vec2 foot = vec2(${MOSQUE.x.toFixed(1)} + (side.x < 0.0 ? ${(MOSQUE.minarets[0][0] - MOSQUE.x).toFixed(1)} : ${(MOSQUE.minarets[1][0] - MOSQUE.x).toFixed(1)}), ${MOSQUE.minarets[0][1].toFixed(1)});
      for (int i = 0; i < 4; i++) {
        vec3 to = vec3(foot.x + (i < 2 ? -3.6 : 3.6), 0.3, foot.y + (i == 0 || i == 2 ? -3.6 : 3.6)) - at;
        float d = length(to);
        sum += vec3(1.0, 0.88, 0.7) * max(dot(n, to / d) + 0.04, 0.0) * 8.5 / (d + 5.0);
      }
    }
    return sum;
  }
`
