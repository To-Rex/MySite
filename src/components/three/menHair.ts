import type { MenChoice } from '@/lib/men'
import { MIDDLE, clamp, hills, hypot, lerp, own, smoothstep, type Round, type Shoulders, type Vec } from './menMath'
import type { Groom, Ribbons } from './menStrands'

/**
 * The hair of `/men`: as it was measured, only fuller, and every other way it can be worn. No
 * haircut is a file. Roots are strewn over the skin where hair grows on this head, each strand is
 * laid from there as a comb, its own weight, the head, the ears and the shoulders would have it,
 * and then they gather into locks. Free of three.js: it is done in a worker (menBarber.ts).
 */

export type Cut = MenChoice['hair']

const { sin, cos, sqrt, atan2, asin, floor, min, max, abs, PI } = Math
const [MX, MY, MZ] = MIDDLE

/** Where hairs stand, and which way is straight out of the skin there. */
export interface Roots {
  count: number
  at: Float32Array
  out: Float32Array
  /** How many of all that could stand there do: few along the edge. */
  much: Float32Array
  /** The three corners of the skin about each, and how much of it is at each of them. */
  corners: Uint16Array
  shares: Float32Array
}

/** Strews roots over the skin, so many to a square centimetre as `many` says of a place, evenly and yet not in rows. */
export function strew(rest: Float32Array, index: Uint16Array, normals: Float32Array, many: (x: number, y: number, z: number, corners: Vec, share: Vec) => number, most: number): Roots {
  const at: number[] = []
  const out: number[] = []
  const much: number[] = []
  const between: number[] = []
  const shares: number[] = []
  let due = 0.5
  let n = 0
  for (let t = 0; t < index.length; t += 3) {
    const corners: Vec = [index[t]!, index[t + 1]!, index[t + 2]!]
    const [a, b, c] = corners.map((i) => i * 3) as Vec
    const [ux, uy, uz] = [rest[b]! - rest[a]!, rest[b + 1]! - rest[a + 1]!, rest[b + 2]! - rest[a + 2]!]
    const [vx, vy, vz] = [rest[c]! - rest[a]!, rest[c + 1]! - rest[a + 1]!, rest[c + 2]! - rest[a + 2]!]
    due += (hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2) * most
    for (; due >= 1; due--) {
      // Each next one falls in the largest gap the ones before have left.
      n++
      let [p, q] = [(n * 0.7548776662) % 1, (n * 0.5698402909) % 1]
      if (p + q > 1) [p, q] = [1 - p, 1 - q]
      const share: Vec = [1 - p - q, p, q]
      const [x, y, z] = [0, 1, 2].map((i) => rest[a + i]! * share[0] + rest[b + i]! * share[1] + rest[c + i]! * share[2]) as Vec
      const here = many(x, y, z, corners, share)
      if (own(n, 11) * most > here) continue
      at.push(x, y, z)
      much.push(here / most)
      between.push(...corners)
      shares.push(...share)
      const normal = [0, 1, 2].map((i) => normals[a + i]! * share[0] + normals[b + i]! * share[1] + normals[c + i]! * share[2]) as Vec
      const size = hypot(...normal) || 1
      out.push(normal[0] / size, normal[1] / size, normal[2] / size)
    }
  }
  return { count: at.length / 3, at: Float32Array.from(at), out: Float32Array.from(out), much: Float32Array.from(much), corners: Uint16Array.from(between), shares: Float32Array.from(shares) }
}

/** Which way every corner of a surface faces. */
export function facing(at: Float32Array, index: Uint16Array): Float32Array {
  const out = new Float32Array(at.length)
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t]! * 3, index[t + 1]! * 3, index[t + 2]! * 3]
    const [ux, uy, uz] = [at[b]! - at[a]!, at[b + 1]! - at[a + 1]!, at[b + 2]! - at[a + 2]!]
    const [vx, vy, vz] = [at[c]! - at[a]!, at[c + 1]! - at[a + 1]!, at[c + 2]! - at[a + 2]!]
    const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    for (const i of [a, b, c]) {
      out[i]! += x
      out[i + 1]! += y
      out[i + 2]! += z
    }
  }
  return out
}

/** Who is near a place: things are put into cubes of one size, and asked for by it. */
export class Near {
  private cells = new Map<number, number[]>()

  constructor(
    private at: ArrayLike<number>,
    private stride: number,
    private size: number,
    which: Iterable<number> = [],
  ) {
    for (const i of which) this.add(i)
  }

  add(i: number) {
    const { at, stride, size } = this
    const key = this.key(floor(at[i * stride]! / size), floor(at[i * stride + 1]! / size), floor(at[i * stride + 2]! / size))
    const cell = this.cells.get(key)
    if (cell) cell.push(i)
    else this.cells.set(key, [i])
  }

  private key = (i: number, j: number, k: number) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512)

  /** All that are in the cubes round about. */
  about(x: number, y: number, z: number, meet: (it: number) => void) {
    const { size } = this
    const [i, j, k] = [floor(x / size), floor(y / size), floor(z / size)]
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (let c = k - 1; c <= k + 1; c++) this.cells.get(this.key(a, b, c))?.forEach(meet)
  }

  /** The nearest of those, or -1 where there is none. */
  to(x: number, y: number, z: number): number {
    const { at, stride } = this
    let [best, least] = [-1, Infinity]
    this.about(x, y, z, (it) => {
      const far = (at[it * stride]! - x) ** 2 + (at[it * stride + 1]! - y) ** 2 + (at[it * stride + 2]! - z) ** 2
      if (far < least) [least, best] = [far, it]
    })
    return best
  }
}

/** Moves a place that is in the shoulders out of them, the way they slope. */
export function clearOf(shoulders: Shoulders, at: Vec, high: number) {
  const [x, y, z] = at
  const deep = shoulders.at(x, z) + high - y
  if (deep <= 0) return
  let sx = clamp((shoulders.at(x - 1, z) - shoulders.at(x + 1, z)) / 2, -4, 4)
  let sz = clamp((shoulders.at(x, z - 1) - shoulders.at(x, z + 1)) / 2, -4, 4)
  // Off a collar outwards, and never in under it.
  const [ox, oz] = [x, z + 1.6]
  const inward = min(0, sx * ox + sz * oz) / (ox * ox + oz * oz || 1)
  sx -= ox * inward
  sz -= oz * inward
  const k = deep / (1 + sx * sx + sz * sz)
  at[0] += sx * k
  at[1] += k
  at[2] += sz * k
}

/** One strand while it is combed. */
interface Hair {
  /** What falls to its lot: another number from 0 to 1 for each k. */
  lot: (k: number) => number
  x: number
  y: number
  z: number
  out: Vec
  /** How far up from level it is, seen from the middle of the head. */
  up: number
  /** 0 at the sides and the nape, 1 on top. */
  top: number
  /** 0 on the edge of the hair, 1 from a centimetre and a half inside. */
  inside: number
}

/** The head as hair meets it. */
interface Ground {
  skull: Round
  shoulders: Shoulders | null
  /** Which cubes of the room are the person's, once it was asked. */
  body?: Uint8Array | null
}

/** Writes a strand that lies on the head: so far along the skin that way, `high(t)` over it. */
function lay(line: Float32Array, o: number, knots: number, { skull }: Ground, hair: Hair, way: Vec, length: number, high: (t: number) => number, turn = 0) {
  const [ox, oy, oz] = [hair.x - MX, hair.y - MY, hair.z - MZ]
  const radius = hypot(ox, oy, oz)
  const [nx, ny, nz] = [ox / radius, oy / radius, oz / radius]
  let [wx, wy, wz] = way
  const straight = wx * nx + wy * ny + wz * nz
  wx -= nx * straight
  wy -= ny * straight
  wz -= nz * straight
  const size = hypot(wx, wy, wz) || 1
  wx /= size
  wy /= size
  wz /= size
  // Square to both, for a strand that bends to the side on its way.
  const [sx, sy, sz] = [ny * wz - nz * wy, nz * wx - nx * wz, nx * wy - ny * wx]
  for (let k = 0; k < knots; k++) {
    const t = k / (knots - 1)
    const angle = (length * t) / radius
    const aside = turn * t * t
    const [c, s] = [cos(angle), sin(angle)]
    const [ca, sa] = [cos(aside), sin(aside)]
    const x = nx * c + (wx * ca + sx * sa) * s
    const y = ny * c + (wy * ca + sy * sa) * s
    const z = nz * c + (wz * ca + sz * sa) * s
    const far = k ? skull.reach(atan2(x, z), asin(clamp(y, -1, 1))) + high(t) : radius
    line[o + k * 3] = MX + x * far
    line[o + k * 3 + 1] = MY + y * far
    line[o + k * 3 + 2] = MZ + z * far
  }
}

interface Fall {
  /** In centimetres, or shorter where `end` says that it is over. */
  length: number
  /** Which way it leaves the skin. */
  first: Vec
  /** Which way a comb took it, for as long as it lies on the head. */
  way: Vec | ((x: number, y: number, z: number) => Vec)
  /** How much the comb holds, for how many centimetres, and how much it weighs. */
  comb: number
  hold?: number
  weight: number
  /** How slowly it bends: 0 at once, 1 never. */
  stiff: number
  /** How high it lies over the skin, for the hair under it. */
  high: number
  end?: (x: number, y: number, z: number) => boolean
}

const STEP = 0.7
const PATH = new Float32Array(3 * 100)

/** Writes a strand that falls: a step at a time, out of the head, over the ears and on to the shoulders. */
function fall(line: Float32Array, o: number, knots: number, { skull, shoulders }: Ground, hair: Hair, f: Fall) {
  let { x, y, z } = hair
  let [dx, dy, dz] = f.first
  PATH.set([x, y, z])
  let n = 1
  const { hold = 99 } = f
  const steps = min(99, max(2, Math.ceil(f.length / STEP)))
  const step = f.length / steps
  for (; n <= steps; n++) {
    let [wx, wy, wz] = typeof f.way === 'function' ? f.way(x, y, z) : f.way
    const [ox, oy, oz] = [x - MX, y - MY, z - MZ]
    const far = hypot(ox, oy, oz)
    // A comb goes along the head, and not off it.
    const off = max(0, (wx * ox + wy * oy + wz * oz) / far / far)
    wx -= ox * off
    wy -= oy * off
    wz -= oz * off
    const over = far - skull.reach(atan2(ox, oz), asin(oy / far))
    // The comb reaches as far as the hair is on the head, and lets go of it below.
    const held = f.comb * smoothstep(2.6 - over, 0, 1.6) * smoothstep(y, -4, 3) * (1 - smoothstep(n * step, hold * 0.6, hold * 1.4))
    const soft = 1 - f.stiff
    dx = dx * f.stiff + wx * held * soft
    dy = dy * f.stiff + (wy * held - f.weight * (1 - 0.55 * held)) * soft
    dz = dz * f.stiff + wz * held * soft
    const size = hypot(dx, dy, dz) || 1
    let [px, py, pz] = [x + (dx / size) * step, y + (dy / size) * step, z + (dz / size) * step]
    // Not into the head,
    const least = f.high * min(1, (n * step) / 1.8)
    const [hx, hy, hz] = [px - MX, py - MY, pz - MZ]
    const is = hypot(hx, hy, hz)
    const lack = skull.reach(atan2(hx, hz), asin(hy / is)) + least - is
    if (lack > 0 && py > -9) {
      const k = 1 + lack / is
      px = MX + hx * k
      py = MY + hy * k
      pz = MZ + hz * k
    }
    // nor through an ear,
    const side = px < 0 ? -1 : 1
    const ear = Math.exp(-(((py - 0.8) / 6.2) ** 2) - ((pz + 0.2) / 4) ** 2)
    if (ear > 0.06) px = side * max(px * side, 7.1 * smoothstep(ear, 0.06, 0.4) + 2.5 * ear + least * 0.5 * ear)
    // nor into the neck,
    if (py < 2) {
      const [ex, ez] = [px / 7.3, (pz + 1.6) / (pz > -1.6 ? 6.4 : 7.6)]
      const neck = hypot(ex, ez)
      const wide = smoothstep(2 - py, 0, 5)
      if (neck < wide && neck > 1e-3) {
        px *= wide / neck
        pz = -1.6 + ((pz + 1.6) * wide) / neck
      }
    }
    // nor into the shoulders, but along them.
    if (shoulders && py < 1) {
      const at: Vec = [px, py, pz]
      clearOf(shoulders, at, 0.55 + least * 0.5)
      // It gives way to them before it is there, or it would lie on them as on a step.
      let [gx, gz] = [0, 0]
      for (let below = 1; below < 7; below += 1.5) {
        const soon: Vec = [at[0], at[1] - below, at[2]]
        if (f.end?.(...soon)) break
        clearOf(shoulders, soon, 0.55 + least * 0.5)
        const give = 0.3 * (1 - below / 8)
        gx += (soon[0] - at[0]) * give
        gz += (soon[2] - at[2]) * give
      }
      const much = min(1, (0.6 * step) / (hypot(gx, gz) || 1))
      ;[px, py, pz] = [at[0] + gx * much, at[1], at[2] + gz * much]
    }
    dx = px - x
    dy = py - y
    dz = pz - z
    const went = hypot(dx, dy, dz) || 1
    dx /= went
    dy /= went
    dz /= went
    x = px
    y = py
    z = pz
    PATH[n * 3] = x
    PATH[n * 3 + 1] = y
    PATH[n * 3 + 2] = z
    if (f.end?.(x, y, z)) {
      n++
      break
    }
  }
  // As many points as it is to have, evenly along the way it went.
  for (let k = 0; k < knots; k++) {
    const s = (k / (knots - 1)) * (n - 1)
    const a = min(n - 2, floor(s))
    for (let c = 0; c < 3; c++) line[o + k * 3 + c] = lerp(PATH[a * 3 + c]!, PATH[(a + 1) * 3 + c]!, s - a)
  }
}

/** Hairs do not lie each for itself, they lie in locks: which strand is in the middle of the lock that each is in. */
function locks(at: Float32Array, knots: number, size: number, part: (x: number, y: number, z: number) => number = () => 0): Int32Array {
  const row = knots * 3
  const count = at.length / row
  // The first strand to stand so far from every other is in the middle of a lock.
  const middles: number[] = []
  const taken = new Set<string>()
  const apart = Array.from({ length: count }, (_, i) => part(at[i * row]!, at[i * row + 1]!, at[i * row + 2]!))
  for (let n = 0; n < count; n++) {
    const i = (n * 7919) % count
    const key = `${floor(at[i * row]! / size)},${floor(at[i * row + 1]! / size)},${floor(at[i * row + 2]! / size)},${apart[i]}`
    if (taken.has(key)) continue
    taken.add(key)
    middles.push(i)
  }
  const near = new Near(at, row, size * 1.3, middles)
  return Int32Array.from(apart, (mine, i) => {
    // Where one lock ends and the next begins is no straight line.
    const lock = near.to(at[i * row]! + (own(i, 21) - 0.5) * size * 0.5, at[i * row + 1]! + (own(i, 22) - 0.5) * size * 0.5, at[i * row + 2]! + (own(i, 23) - 0.5) * size * 0.5)
    return lock < 0 || apart[lock] !== mine ? i : lock
  })
}

/** Brings every strand so near to the middle one of its lock: `much(t, i)`. */
function gather(at: Float32Array, knots: number, of: Int32Array, much: (t: number, i: number) => number) {
  const row = knots * 3
  const from = at.slice()
  for (let i = 0; i < of.length; i++) {
    const lock = of[i]!
    if (lock === i) continue
    for (let k = 1; k < knots; k++) {
      const pull = much(k / (knots - 1), i)
      for (let c = 0; c < 3; c++) at[i * row + k * 3 + c] = lerp(from[i * row + k * 3 + c]!, from[lock * row + k * 3 + c]!, pull)
    }
  }
}

/** Two directions square to a line where it stands, the first of them out of the head. */
function across(line: Float32Array, knots: number, k: number, n: Float32Array, b: Float32Array): number {
  const [p, q, c] = [max(0, k - 1) * 3, min(knots - 1, k + 1) * 3, k * 3]
  const [tx, ty, tz] = [line[q]! - line[p]!, line[q + 1]! - line[p + 1]!, line[q + 2]! - line[p + 2]!]
  const long = hypot(tx, ty, tz) || 1
  let [nx, ny, nz] = [line[c]! - MX, (line[c + 1]! - MY) * 0.4, line[c + 2]! - MZ]
  const on = (nx * tx + ny * ty + nz * tz) / long / long
  nx -= tx * on
  ny -= ty * on
  nz -= tz * on
  const size = hypot(nx, ny, nz) || 1
  n[0] = nx / size
  n[1] = ny / size
  n[2] = nz / size
  b[0] = (ty * n[2] - tz * n[1]) / long
  b[1] = (tz * n[0] - tx * n[2]) / long
  b[2] = (tx * n[1] - ty * n[0]) / long
  return long / (q - p) * 3
}
const N = new Float32Array(3)
const B = new Float32Array(3)

/** Winds every strand about the way it goes, those that grow side by side in step: `wide(t, i)` is half as wide as a turn, `pitch` how long one is, `round` 0 for a wave to both sides and 1 for a corkscrew, `together` how many centimetres of roots go in step. */
export function curl(at: Float32Array, knots: number, wide: (t: number, i: number) => number, pitch: number, round: number, together: number) {
  const row = knots * 3
  const line = new Float32Array(row)
  for (let i = 0; i < at.length / row; i++) {
    line.set(at.subarray(i * row, (i + 1) * row))
    const [x, y, z] = [line[0]! / together, line[1]! / together, line[2]! / together]
    const phase = (hills(x, y, z, 31) * 1.4 + (own(i, 32) - 0.5) * 0.12) * PI * 2
    const turn = pitch * (1 + 0.25 * hills(x, y, z, 33))
    let gone = 0
    for (let k = 1; k < knots; k++) {
      gone += across(line, knots, k, N, B)
      const angle = phase + (gone / turn) * PI * 2
      const much = wide(k / (knots - 1), i)
      const [out, aside] = [(cos(angle) + round * 0.7) * round * much, sin(angle) * much]
      for (let c = 0; c < 3; c++) at[i * row + k * 3 + c] = line[k * 3 + c]! + N[c]! * out + B[c]! * aside
    }
  }
}

/** Of all the roots so many that none is nearer to another than that: from the middle of the forehead on, each beside the ones before, and the skin shows between them nowhere more than elsewhere. */
function spaced({ at, out, much, corners, shares, count }: Roots, apart: number): Roots {
  const near = new Near(at, 3, apart)
  const kept: number[] = []
  const first = (i: number) => hypot(at[i * 3]!, at[i * 3 + 1]! - 12.5, at[i * 3 + 2]! - 8.5)
  for (const i of Array.from({ length: count }, (_, i) => i).filter((i) => much[i]! > 0.35).sort((p, q) => first(p) - first(q))) {
    const [x, y, z] = [at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!]
    const next = near.to(x, y, z)
    if (next >= 0 && hypot(at[next * 3]! - x, at[next * 3 + 1]! - y, at[next * 3 + 2]! - z) < apart) continue
    near.add(i)
    kept.push(i)
  }
  const three = <T extends Float32Array | Uint16Array>(of: T) => of.filter((_, k) => kept.includes(floor(k / 3))) as T
  kept.sort((p, q) => p - q)
  return { count: kept.length, at: three(at), out: three(out), much: much.filter((_, i) => kept.includes(i)), corners: three(corners), shares: three(shares) }
}

/** Ropes of hair so thick lie on and beside one another, and not in one another. */
function pile(at: Float32Array, knots: number, thick: number, { skull }: Ground) {
  const points = at.length / 3
  for (let pass = 0; pass < 10; pass++) {
    const near = new Near(at, 3, thick, Array.from({ length: points }, (_, p) => p).filter((p) => p % knots > 1))
    for (let p = 0; p < points; p++) {
      if (p % knots < 2) continue
      const o = p * 3
      near.about(at[o]!, at[o + 1]!, at[o + 2]!, (q) => {
        if (q <= p || floor(q / knots) === floor(p / knots)) return
        const [x, y, z] = [at[q * 3]! - at[o]!, at[q * 3 + 1]! - at[o + 1]!, at[q * 3 + 2]! - at[o + 2]!]
        const far = hypot(x, y, z)
        if (far >= thick || far < 1e-3) return
        const push = (0.45 * (thick - far)) / far
        for (const [i, s] of [[o, -push], [q * 3, push]] as const) {
          at[i]! += x * s
          at[i + 1]! += y * s
          at[i + 2]! += z * s
        }
      })
    }
    for (let p = 0; p < points; p++) {
      const k = p % knots
      if (!k) continue
      const o = p * 3
      // Pushed aside it goes on as smoothly as it went,
      if (k < knots - 1) for (let c = 0; c < 3; c++) at[o + c] = at[o + c]! * 0.6 + (at[o + c - 3]! + at[o + c + 3]!) * 0.2
      // and lies on the head.
      const [x, y, z] = [at[o]! - MX, at[o + 1]! - MY, at[o + 2]! - MZ]
      const far = hypot(x, y, z)
      const lack = skull.reach(atan2(x, z), asin(y / far)) + thick * 0.5 * smoothstep(k, 0, 3) - far
      if (lack > 0 && y > -13) for (let c = 0; c < 3; c++) at[o + c]! += ([x, y, z][c]! / far) * lack
    }
  }
}

/** The room round the head in cubes, and in each how many centimetres of hair. */
const CELL = 0.9
const [CX, CY, CZ] = [72, 88, 72]
const [LX, LY, LZ] = [-32.4, -48, -32.4]
const CAP = 0.9

/** The cubes that are in the head, the neck or the shoulders, and no hair among them. */
function filled({ skull, shoulders }: Ground): Uint8Array {
  const body = new Uint8Array(CX * CY * CZ)
  for (let k = 0; k < CZ; k++) {
    for (let i = 0; i < CX; i++) {
      const [x, z] = [LX + (i + 0.5) * CELL, LZ + (k + 0.5) * CELL]
      const top = shoulders ? shoulders.at(x, z) - 1.4 : -60
      const neck = hypot(x / 5.6, (z + 1.6) / (z > -1.6 ? 4.8 : 5.4)) < 1
      for (let j = 0; j < CY; j++) {
        const y = LY + (j + 0.5) * CELL
        const [u, v, w] = [x - MX, y - MY, z - MZ]
        const far = hypot(u, v, w)
        if (y < top || (neck && y < 2) || (far < 14 && y > -9 && far < skull.reach(atan2(u, w), asin(v / far)) - 1.4)) body[(k * CY + j) * CX + i] = 1
      }
    }
  }
  return body
}

/** Between the middles of the eight cubes about a place. */
function among(cells: Float32Array, x: number, y: number, z: number): number {
  const [u, v, w] = [(x - LX) / CELL - 0.5, (y - LY) / CELL - 0.5, (z - LZ) / CELL - 0.5]
  const [i, j, k] = [floor(u), floor(v), floor(w)]
  if (i < 0 || j < 0 || k < 0 || i > CX - 2 || j > CY - 2 || k > CZ - 2) return 0
  const o = (k * CY + j) * CX + i
  const at = (q: number) => lerp(lerp(cells[q]!, cells[q + 1]!, u - i), lerp(cells[q + CX]!, cells[q + CX + 1]!, u - i), v - j)
  return lerp(at(o), at(o + CX * CY), w - k)
}

/**
 * How much hair lies over each point, out from the head and up, where the light
 * is; and how much at the least, whatever side it is looked at from. `thick`:
 * how many strands across one another leave next to nothing of either.
 */
export function bury(at: Float32Array, knots: number, thick: number, ground: Ground): Required<Pick<Groom, 'deep' | 'shut'>> {
  const points = at.length / 3
  let cells = new Float32Array(CX * CY * CZ)
  const key = (x: number, y: number, z: number) => clamp(floor((z - LZ) / CELL), 0, CZ - 1) * CX * CY + clamp(floor((y - LY) / CELL), 0, CY - 1) * CX + clamp(floor((x - LX) / CELL), 0, CX - 1)
  for (let p = 0; p < points; p++) {
    if (p % knots === 0) continue
    // A long step between two points is as much hair as several short ones.
    const [x, y, z, dx, dy, dz] = [at[p * 3]!, at[p * 3 + 1]!, at[p * 3 + 2]!, at[p * 3 - 3]! - at[p * 3]!, at[p * 3 - 2]! - at[p * 3 + 1]!, at[p * 3 - 1]! - at[p * 3 + 2]!]
    const long = hypot(dx, dy, dz)
    const parts = Math.ceil(long / CELL)
    for (let n = 0; n < parts; n++) cells[key(x + (dx * n) / parts, y + (dy * n) / parts, z + (dz * n) / parts)]! += long / parts
  }
  // However close it lies, one cube of hair does not shut out more than so much: the outermost of it is always seen.
  const most = CAP * thick * CELL * CELL
  for (let i = 0; i < cells.length; i++) if (cells[i]! > most) cells[i] = most
  for (const step of [1, CX, CX * CY]) {
    const next = new Float32Array(cells.length)
    for (let i = step; i < cells.length - step; i++) next[i] = cells[i]! / 2 + (cells[i - step]! + cells[i + step]!) / 4
    cells = next
  }
  // From each of six sides, all that is before a cube: whoever looks from there sees less of it the more there is.
  const body = (ground.body ??= filled(ground))
  const least = new Float32Array(cells.length).fill(Infinity)
  const before = new Float32Array(cells.length)
  for (const step of [1, CX, CX * CY]) {
    for (const way of [step, -step]) {
      before.fill(0)
      const [from, to] = way > 0 ? [way, cells.length] : [cells.length - 1 + way, -1]
      for (let i = from; i !== to; i += way > 0 ? 1 : -1) {
        before[i] = body[i - way] ? 1e6 : cells[i - way]! + 0.75 * before[i - way]!
        if (before[i]! < least[i]!) least[i] = before[i]!
      }
    }
  }
  const shade = (over: number) => 1 - Math.exp(-over / CELL / CELL / thick)
  // In the person there is no hair, nor anything to say of it to the cubes beside.
  for (let i = 0; i < least.length; i++) least[i] = body[i] ? 0 : shade(least[i]!)
  const deep = new Float32Array(points)
  const shut = new Float32Array(points)
  for (let p = 0; p < points; p++) {
    const [x, y, z] = [at[p * 3]!, at[p * 3 + 1]!, at[p * 3 + 2]!]
    let [nx, ny, nz] = [x, y - min(1.5, y + 3), z + 0.5]
    const size = hypot(nx, ny, nz) || 1
    nx /= size
    ny = ny / size + 0.35
    nz /= size
    let over = 0
    for (let s = 1.1; s < 6; s++) over += among(cells, x + nx * s * CELL, y + ny * s * CELL, z + nz * s * CELL)
    shut[p] = among(least, x, y, z)
    // Some light comes in from wherever it is open.
    deep[p] = lerp(shut[p]!, shade(over), 0.6)
  }
  return { deep, shut }
}

/** What holds hair together: a ring round it. */
export interface Tie {
  at: Vec
  /** The way the hair goes through it. */
  way: Vec
  radius: number
}

export interface Styled {
  groom: Groom
  ribbons: Partial<Ribbons>
  /** How dark the skin is under it: at each corner, 0 to 255; and how much of that: 1 the shade of hair cut short, 2 the dark under more of it. */
  scalp: Uint8Array<ArrayBuffer>
  shade: number
  tie?: Tie
}

/** What a haircut is made on. */
export interface Head extends Ground {
  rest: Float32Array
  index: Uint16Array
  normals: Float32Array
  /** How much hair grows at each corner of the skin, 0 to 255. */
  grown: Uint8Array<ArrayBuffer>
  /** The hair as it was measured: root, bend and tip of each. */
  own: Float32Array
  /** Of the cut it has now: none where that is as it was measured, which hides nothing. */
  lit?: Lit | null
}

interface Style {
  /** Strands to a square centimetre, and points to a strand. */
  dense: number
  knots: number
  shade: number
  ribbons?: Partial<Ribbons>
  /** How much of it grows there: 1 all, 0 none. */
  where?: (x: number, y: number, z: number) => number
  comb: (hair: Hair, line: Float32Array, o: number, knots: number, ground: Ground) => void
  /** How it lies together. `top` is each strand's own. */
  then?: (at: Float32Array, knots: number, top: Float32Array, ground: Ground) => void
  /** Its strands are ropes of hair, that grow so far from each other. */
  apart?: number
  /** How many strands across one another leave next to no light. */
  thick?: number
  /** How far a hair that keeps to no lock stands off: 1 as straight hair does. */
  loose?: number
  tie?: Tie
}

/** Where the hair of the crown turns round. */
const WHORL: Vec = [1.2, 13.4, -3.6]
/** How far a place is over the edge of the hair at the sides and the nape. */
const rise = (y: number, z: number) => y - lerp(-3.2, 4.6, smoothstep(z, -7, -0.5))
/** Clippers go up the sides by steps no eye can tell: how much they have left there. */
const faded = (y: number, z: number, from = 0, to = 5.2) => smoothstep(rise(y, z), from, to)
const fade = (least: number, from?: number, to?: number) => (_: number, y: number, z: number) => lerp(least, 1, faded(y, z, from, to))

/** Short sides and a short nape under a longer top, lying down and back. */
const sides = (hair: Hair, line: Float32Array, o: number, knots: number, ground: Ground, length: number, faded = 1) =>
  lay(line, o, knots, ground, hair, [0, -0.75, -0.6 + 0.3 * (hair.lot(12) - 0.5)], lerp(0.12, length, faded) * (0.7 + 0.5 * hair.lot(1)), (t) => (0.08 + 0.28 * hair.lot(2) * faded) * min(1, t * 3))
/** So short that it stands as it grows. */
function stubble({ x, y, z, out, lot, top }: Hair, line: Float32Array, o: number, knots: number, long: number) {
  for (let k = 0; k < knots; k++) {
    const s = (k / (knots - 1)) * long * (0.75 + 0.5 * lot(1))
    line.set([x + (out[0] + (lot(2) - 0.5) * 0.5) * s, y + (out[1] - 0.35 + (lot(4) - 0.5) * 0.3) * s, z + (out[2] + (lot(3) - 0.5) * 0.5 + 0.25 * top) * s], o + k * 3)
  }
}
/** Along the head to one place, where all of it is held together. Returns how far that was. */
function pull(line: Float32Array, o: number, knots: number, ground: Ground, hair: Hair, to: Vec, high: number): number {
  const [ax, ay, az] = [hair.x - MX, hair.y - MY, hair.z - MZ]
  const [bx, by, bz] = [to[0] - MX, to[1] - MY, to[2] - MZ]
  const radius = hypot(ax, ay, az)
  const length = Math.acos(clamp((ax * bx + ay * by + az * bz) / radius / hypot(bx, by, bz), -1, 1)) * radius
  lay(line, o, knots, ground, hair, [bx - ax, by - ay, bz - az], length, (t) => high * min(1, t * 4))
  return length
}

const long = (hair: Hair, line: Float32Array, o: number, knots: number, ground: Ground, to: number, high: number) => {
  const { x, z, out, up, lot } = hair
  const side = x < 0 ? -1 : 1
  const back = smoothstep(-z, -2.5, 3)
  const end = to + 4 * (lot(3) - 0.5) - 2 * back
  fall(line, o, knots, ground, hair, {
    length: 60,
    first: [out[0] * 0.6 + side * 0.4 * (1 - back), out[1] * 0.8, out[2] * 0.6],
    way: (_x, py, pz) => [side * (1 - back) + x * 0.04 * back, -0.2, lerp(-0.12, -0.8, back) - (pz > 4 && py > 3 ? 0.35 : 0)],
    comb: 0.75,
    weight: 1,
    stiff: 0.55,
    high: 0.25 + high * smoothstep(up, 0.1, 1.2) * (0.6 + 0.5 * lot(2)),
    end: (_x, py) => py < end,
  })
}
/** The two sides of a parting do not lie in the same lock. */
const halves = (x: number) => (x < 0 ? 0 : 1)
/** What of a mullet is left long, for the border of it is no line. */
const behind = (x: number, y: number, z: number) => smoothstep(-z + 0.1 * abs(x), -1, 3.4) > 0.5 + 0.4 * hills(x * 0.8, y * 0.8, z * 0.8, 78)
const FALLING: Partial<Ribbons> = { children: 3, bends: 14, early: 1.8, width: 0.02, spread: 0.28, gather: 0.75, stray: 0.05, uneven: 0.12 }

const KNOT: Vec = [0, 14.6, -4.6]
/** Points of a strand to there; with the rest of them it is wound into a bun. */
const WOUND = 9
/** A tail drawn high, and then over the shoulder: one that hangs down the back is not seen. */
const OVER: Vec[] = [[0, 13.4, -7.4], [0.3, 14.7, -9.7], [2, 13.8, -11.7], [5, 9.8, -12], [8.2, 4.1, -10], [9.9, -2.4, -6.4], [9.9, -8.6, -1.6], [9.2, -14.4, 4.2], [8.6, -20, 8], [8.2, -24.2, 10.2]]
/** Square to every part of that, or nearly. */
const ASTRIDE: Vec = [0.8, 0.5, 0.35]
/** The direction square to both of these. */
function square([ax, ay, az]: Vec, [bx, by, bz]: Vec): Vec {
  const [x, y, z] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]
  const size = hypot(x, y, z) || 1
  return [x / size, y / size, z / size]
}
const HIGH: Vec = [0, 13.4, -7.2]
/** One number of a place on a smooth line through points, so far along it from 0 to 1. */
function onward(line: Vec[], t: number, c: number): number {
  const s = t * (line.length - 1)
  const i = min(line.length - 2, floor(s))
  const f = s - i
  const [p, a, b, q] = [max(0, i - 1), i, i + 1, min(line.length - 1, i + 2)].map((k) => line[k]![c]!) as [number, number, number, number]
  return a + 0.5 * f * (b - p + f * (2 * p - 5 * a + 4 * b - q + f * (3 * (a - b) + q - p)))
}

const STYLES: Record<Exclude<Cut, 'own' | 'braids'>, Style> = {
  bald: { dense: 70, knots: 2, shade: 0.3, ribbons: { children: 1, bends: 2, width: 0.008 }, thick: 4000, comb: (hair, line, o, knots) => stubble(hair, line, o, knots, 0.05) },
  buzz: { dense: 95, knots: 3, shade: 0.9, ribbons: { children: 3, bends: 2 }, where: fade(0.25), thick: 900, comb: (hair, line, o, knots) => stubble(hair, line, o, knots, lerp(0.08, 0.5, faded(hair.y, hair.z)) + 0.15 * hair.top) },
  crew: {
    dense: 90,
    knots: 5,
    shade: 1.7,
    ribbons: { spread: 0.1, gather: 0.8, uneven: 0.12 },
    where: fade(0.35),
    comb: (hair, line, o, knots, ground) => {
      const { x, y, z, out, top, lot } = hair
      if (top < 0.08) return sides(hair, line, o, knots, ground, 0.8, faded(y, z))
      // Brushed up and to one side in front, shorter and shorter towards the crown.
      const front = smoothstep(z, -4, 8)
      const size = lerp(0.9, lerp(1.5, 3.6, front), top) * (0.84 + 0.28 * lot(1)) * (1 - 0.45 * smoothstep(abs(x), 4.5, 7.5))
      const aside = -0.45 * front * smoothstep(x, -7, -1) + 0.25 * hills(x * 1.1, y * 1.1, z * 1.1, 64)
      for (let k = 0; k < knots; k++) {
        const t = k / (knots - 1)
        line.set([x + (out[0] * 0.5 + aside * t) * size * t, y + (out[1] * 0.55 + 0.42 - 0.22 * t) * size * t, z + (out[2] * 0.55 + 0.15 * front - 0.12 - 0.2 * front * t) * size * t], o + k * 3)
      }
    },
    then: (at, knots, top) => gather(at, knots, locks(at, knots, 0.6), (t, i) => 0.45 * t * top[i]!),
  },
  caesar: {
    dense: 85,
    knots: 7,
    shade: 2,
    ribbons: { spread: 0.1, gather: 0.9, uneven: 0.04 },
    where: fade(0.55),
    comb: (hair, line, o, knots, ground) => {
      const { x, y, z, out, top, lot } = hair
      if (top < 0.08 || abs(x) > 6.9) return sides(hair, line, o, knots, ground, 1, faded(y, z))
      // Forward from the crown, and cut along one level line.
      const each = 0.22 * hills(x * 0.7, y * 0.7, z * 0.7, 65)
      fall(line, o, knots, ground, hair, { length: 3.4 * (0.9 + 0.2 * lot(1)) , first: [out[0] * 0.25 + each, out[1] * 0.5, out[2] * 0.3 + 0.6], way: [each + 0.03 * x, -0.9 * smoothstep(abs(x), 3.5, 6.5), 1], comb: 1, hold: 4, weight: 1, stiff: 0.35, high: 0.2 + 0.4 * lot(2) * top, end: (_x, py) => py < 8.7 + 0.2 * (lot(3) - 0.5) })
    },
    then: (at, knots, top) => gather(at, knots, locks(at, knots, 0.55), (t, i) => 0.25 * t * top[i]!),
  },
  crop: {
    dense: 75,
    knots: 6,
    shade: 1.5,
    ribbons: { spread: 0.1, gather: 0.7, uneven: 0.2 },
    where: fade(0.3),
    comb: (hair, line, o, knots, ground) => {
      const { x, y, z, top, lot } = hair
      if (top < 0.08) return sides(hair, line, o, knots, ground, 0.9, faded(y, z))
      const front = smoothstep(z, 2, 8)
      const each = hills(x * 0.9, y * 0.9, z * 0.9, 7)
      lay(line, o, knots, ground, hair, [each * 0.9 + 0.2, 0, 1], lerp(1, lerp(4.4, 3.1, front), top) * (0.7 + 0.45 * lot(1)), (t) => 0.1 + (0.5 + 0.9 * lot(2) + 0.5 * each) * top * sin(PI * min(1, 0.15 + t * 0.8)))
    },
    then: (at, knots, top) => gather(at, knots, locks(at, knots, 1), (t, i) => 0.68 * t * top[i]!),
  },
  side: {
    dense: 60,
    knots: 8,
    shade: 2,
    ribbons: { bends: 8 },
    comb: (hair, line, o, knots, ground) => {
      const { x, z, top, lot, inside } = hair
      if (top < 0.08) return sides(hair, line, o, knots, ground, 1.3)
      const over = x < 3.6 ? -1 : 1
      const crown = smoothstep(-z, -1, 5)
      const front = smoothstep(z, 3, 9)
      const near = 1 - smoothstep(abs(x - 3.6), 0, 3.5)
      const reach = lerp(1.4, over < 0 ? 8.5 : 3, top) * (0.8 + 0.3 * lot(1)) * lerp(1, 0.45, crown)
      const high = (over < 0 ? 0.6 + 0.8 * lot(2) + 1.7 * front + 0.6 * near : 0.25 + 0.4 * lot(2)) * top * (0.45 + 0.55 * inside)
      lay(line, o, knots, ground, hair, [over * lerp(1, 0.2, crown), -0.3 * crown, lerp(-0.35, -1, crown)], reach, (t) => 0.12 + high * sin(PI * min(1, t * 1.2 + 0.06) ** 0.7) + high * 0.3 * t, over * 0.45)
    },
    then: (at, knots, top) => {
      const part = (x: number) => (x < 3.6 ? 0 : 1)
      gather(at, knots, locks(at, knots, 1.3, part), (t, i) => 0.5 * t * top[i]!)
      gather(at, knots, locks(at, knots, 0.5, part), (t, i) => 0.7 * t ** 0.7 * top[i]!)
    },
  },
  slick: {
    dense: 70,
    knots: 9,
    shade: 2,
    ribbons: { bends: 9, shine: 0.09, stray: 0.015, spread: 0.12 },
    // Nothing but a shade at the sides: what is left on top is seen to end.
    where: (_, y, z) => (y + 0.12 * z > 8.4 ? 1 : 0.5 * faded(y, z) + 0.12),
    comb: (hair, line, o, knots, ground) => {
      const { x, y, z, lot } = hair
      if (y + 0.12 * z < 8.4) return stubble(hair, line, o, knots, lerp(0.06, 0.32, faded(y, z)))
      const [front, crown] = [smoothstep(z, 1, 8), smoothstep(-z, -1, 5)]
      const even = 0.5 + 0.5 * hills(x * 0.5, y * 0.5, z * 0.5, 77)
      const high = 0.3 + 0.3 * even + 0.12 * lot(2) + 1.35 * front * (0.7 + 0.3 * even)
      lay(line, o, knots, ground, hair, [x * 0.03, 0, -1], 11 * (0.85 + 0.2 * lot(1)) * lerp(1, 0.55, crown), (t) => 0.1 + high * sin(PI * min(1, 0.06 + t * 1.25)) ** 0.7 + 0.25 * min(1, t * 6) * (1 - t))
    },
    then: (at, knots, top) => {
      gather(at, knots, locks(at, knots, 1), (t, i) => 0.35 * min(1, t * 3) * top[i]!)
      gather(at, knots, locks(at, knots, 0.42), (t, i) => 0.9 * min(1, t * 4) * top[i]!)
    },
  },
  quiff: {
    dense: 60,
    knots: 8,
    shade: 2,
    ribbons: { bends: 8 },
    where: fade(0.4),
    comb: (hair, line, o, knots, ground) => {
      const { y, z, top, lot } = hair
      if (top < 0.08) return sides(hair, line, o, knots, ground, 0.8, faded(y, z))
      const front = smoothstep(z, 0, 8.5) * top
      const crown = smoothstep(-z, -1, 5)
      const high = lerp(0.6, 4.2, front ** 1.2) * (0.72 + 0.3 * lot(2))
      lay(line, o, knots, ground, hair, [-0.3 + 0.3 * (lot(3) - 0.5), 0, -1], lerp(1.2, 7.5, top) * (0.75 + 0.35 * lot(1)) * lerp(1, 0.4, crown), (t) => 0.1 + high * (1 - (1 - min(1, t * 2.3)) ** 2) * (1 - 0.55 * t * t))
    },
    then: (at, knots, top) => {
      gather(at, knots, locks(at, knots, 1.5), (t, i) => 0.5 * t * top[i]!)
      gather(at, knots, locks(at, knots, 0.5), (t, i) => 0.7 * t ** 0.7 * top[i]!)
    },
  },
  spiky: {
    dense: 70,
    knots: 6,
    shade: 2,
    ribbons: { spread: 0.1, gather: 0.5 },
    where: fade(0.45),
    comb: (hair, line, o, knots, ground) => {
      const { x, y, z, out, top, lot } = hair
      if (top < 0.08) return sides(hair, line, o, knots, ground, 1.1, faded(y, z))
      const front = smoothstep(z, 1, 8)
      const size = lerp(1.2, 3.1 + 0.6 * front, top) * (0.6 + 0.55 * lot(1)) * lerp(1, 0.75, smoothstep(-z, 0, 6))
      // Each tuft its own way, as fingers with a little wax leave them.
      const lean: Vec = [hills(x * 0.9, y * 0.9, z * 0.9, 61) * 1.3, 0.2, hills(x * 0.9, y * 0.9, z * 0.9, 62) * 1.3 + 0.45 * front - 0.1]
      for (let k = 0; k < knots; k++) {
        const t = k / (knots - 1)
        line.set([x + (out[0] * 0.4 + lean[0] * t) * size * t, y + (out[1] * 0.5 + 0.45 + (lean[1] - 0.25 * t) * t) * size * t, z + (out[2] * 0.4 + lean[2] * t) * size * t], o + k * 3)
      }
    },
    then: (at, knots, top) => {
      gather(at, knots, locks(at, knots, 1.2), (t, i) => 0.55 * t * top[i]!)
      gather(at, knots, locks(at, knots, 0.6), (t, i) => (0.45 + 0.4 * own(i, 9)) * t * top[i]!)
    },
  },
  curtains: {
    dense: 42,
    knots: 12,
    shade: 2,
    ribbons: { children: 4, bends: 11, spread: 0.2, gather: 0.7, stray: 0.05, uneven: 0.1 },
    comb: (hair, line, o, knots, ground) => {
      const { x, y, z, out, top, up, lot } = hair
      const side = x < 0 ? -1 : 1
      const back = smoothstep(-z, -7, 7)
      const end = lerp(0.6, -2, back) + 5 * lot(3) ** 2 + 1.8 * hills(x * 0.6, y * 0.6, z * 0.6, 71)
      // What grows lower than that is cut short, as it is under a bowl.
      if (y < end + 1) return sides(hair, line, o, knots, ground, 1.3)
      fall(line, o, knots, ground, hair, {
        length: lerp(4, 17, top),
        first: [out[0] * 0.5 + side * 0.35, out[1] + 0.35, out[2] * 0.7],
        way: [side * lerp(1, 0.55, back), 0, lerp(-0.1, -0.75, back) + 0.5 * (lot(13) - 0.5)],
        comb: 0.95,
        hold: lerp(6.5, 5, back),
        weight: 0.8,
        stiff: 0.66,
        high: 0.3 + 1.5 * smoothstep(up, 0.2, 1.1) * (0.5 + 0.6 * lot(2)),
        end: (_x, py) => py < end,
      })
    },
    then: (at, knots) => {
      gather(at, knots, locks(at, knots, 1.6, halves), (t) => 0.45 * t)
      gather(at, knots, locks(at, knots, 0.6, halves), (t) => 0.75 * t ** 0.8)
    },
  },
  bowl: {
    dense: 42,
    knots: 10,
    shade: 2,
    ribbons: { children: 4, bends: 10, spread: 0.2, gather: 0.7, stray: 0.03, uneven: 0.05 },
    comb: (hair, line, o, knots, ground) => {
      const { x, y, z, out, up, lot } = hair
      const from = [x - WHORL[0], z - WHORL[2] - 1.5] as const
      const far = hypot(...from) || 1
      const edge = (px: number, pz: number) => (pz > 0 ? lerp(3.4, 6.9, smoothstep(pz, 1, 7)) : lerp(3.4, -0.8, smoothstep(-pz, 0, 6))) + 0.7 * (lot(3) - 0.5) + 0.02 * px
      if (y < edge(x, z) + 1) return sides(hair, line, o, knots, ground, 0.9, faded(y, z))
      fall(line, o, knots, ground, hair, {
        length: 22,
        first: [out[0] + from[0] / far, out[1] * 0.6, out[2] + from[1] / far],
        way: [from[0] / far, 0, from[1] / far],
        comb: 0.85,
        hold: 5.5,
        weight: 0.85,
        stiff: 0.55,
        high: 0.35 + 1.1 * smoothstep(up, -0.2, 1) * (0.45 + 0.6 * lot(2)),
        end: (px, py, pz) => py < edge(px, pz),
      })
    },
    then: (at, knots) => {
      gather(at, knots, locks(at, knots, 1.2), (t) => 0.4 * t)
      gather(at, knots, locks(at, knots, 0.5), (t) => 0.75 * t ** 0.8)
    },
  },
  flow: {
    dense: 40,
    knots: 14,
    shade: 2,
    ribbons: { children: 4, bends: 17, early: 1.2, spread: 0.22, gather: 0.7, stray: 0.07, uneven: 0.15 },
    comb: (hair, line, o, knots, ground) => {
      const { x, y, z, out, up, lot } = hair
      const front = smoothstep(z, 1, 8)
      const end = -7 + 5 * lot(3) ** 2 + 2.4 * hills(x * 0.6, y * 0.6, z * 0.6, 72) - 1.5 * smoothstep(-z, 0, 6)
      fall(line, o, knots, ground, hair, {
        length: 26,
        first: [out[0] * 0.8 + x * 0.03, out[1] + 0.5 * front, out[2] * 0.8],
        way: (px, py, pz) => [clamp(px * 0.09, -0.5, 0.5), py < 3 && pz < -2 ? 0.1 : 0, -1],
        comb: 1.1,
        hold: 9 + 4 * front,
        weight: 0.75,
        stiff: 0.66,
        high: 0.3 + (1 + 1.1 * front) * smoothstep(up, 0, 1.1) * (0.5 + 0.6 * lot(2)),
        end: (_x, py) => py < end,
      })
    },
    then: (at, knots) => {
      gather(at, knots, locks(at, knots, 1.8), (t) => 0.5 * t)
      gather(at, knots, locks(at, knots, 0.7), (t) => 0.75 * t ** 0.8)
      curl(at, knots, (t) => 0.55 * t, 8, 0.4, 3)
    },
  },
  mullet: {
    dense: 52,
    knots: 12,
    shade: 2,
    ribbons: { children: 4, bends: 11, spread: 0.2, gather: 0.7, stray: 0.06, uneven: 0.15 },
    comb: (hair, line, o, knots, ground) => {
      const { x, y, z, out, top, up, lot } = hair
      const each = hills(x * 0.8, y * 0.8, z * 0.8, 7)
      if (!behind(x, y, z)) {
        if (top < 0.08) return sides(hair, line, o, knots, ground, 1.8)
        // Forward in front, and to where the long hair begins it lies back with that.
        const on = smoothstep(z, 0, 4.5)
        return lay(line, o, knots, ground, hair, [each * 0.8, -0.35 * (1 - on), lerp(-0.7, 0.8, on)], lerp(1.8, 5, top) * (0.7 + 0.45 * lot(1)), (t) => 0.1 + (0.7 + 0.9 * lot(2) + 0.4 * each) * top * sin(PI * min(1, 0.12 + t * 0.8)))
      }
      const end = -12 + 6 * lot(3) ** 2 + 2.4 * hills(x * 0.6, y * 0.6, z * 0.6, 73)
      fall(line, o, knots, ground, hair, { length: 30, first: [out[0], out[1] + 0.3, out[2]], way: [x * 0.05, 0, -1], comb: 0.7, hold: 5, weight: 0.95, stiff: 0.6, high: 0.3 + 1.2 * smoothstep(up, 0, 1.1) * (0.5 + 0.6 * lot(2)), end: (_x, py) => py < end })
    },
    then: (at, knots) => {
      const short = (i: number) => (at[i * knots * 3 + 2]! > -1 ? 0.6 : 1)
      const half = (x: number, y: number, z: number) => Number(behind(x, y, z))
      gather(at, knots, locks(at, knots, 1.3, half), (t, i) => 0.55 * t * short(i))
      gather(at, knots, locks(at, knots, 0.6, half), (t, i) => 0.75 * t ** 0.8 * short(i))
    },
  },
  long: {
    dense: 26,
    knots: 16,
    shade: 2,
    thick: 140,
    ribbons: FALLING,
    comb: (hair, line, o, knots, ground) => long(hair, line, o, knots, ground, -28, 1.1),
    then: (at, knots) => {
      gather(at, knots, locks(at, knots, 2, halves), (t) => 0.4 * t)
      gather(at, knots, locks(at, knots, 0.8, halves), (t) => 0.75 * t ** 0.8)
    },
  },
  wavy: {
    dense: 28,
    knots: 22,
    shade: 2,
    thick: 140,
    ribbons: { ...FALLING, bends: 36, early: 1.1, stray: 0.09 },
    comb: (hair, line, o, knots, ground) => long(hair, line, o, knots, ground, -20, 1.7),
    then: (at, knots) => {
      gather(at, knots, locks(at, knots, 2.2, halves), (t) => 0.55 * t)
      gather(at, knots, locks(at, knots, 0.9, halves), (t) => 0.8 * t ** 0.8)
      curl(at, knots, (t) => 1.6 * smoothstep(t, 0.06, 0.4), 8.5, 0.6, 5)
    },
  },
  bun: {
    dense: 44,
    knots: 28,
    shade: 2,
    // It turns most at the end.
    ribbons: { children: 3, bends: 28, early: 0.8, spread: 0.16, gather: 0.5, stray: 0.03 },
    comb: (hair, line, o, knots, ground) => {
      const { lot } = hair
      pull(line, o, WOUND, ground, hair, KNOT, 0.16 + 0.45 * lot(2))
      // Round and round, a lock at a time: each on a circle of its own, and all of the circles are a ball.
      const lock = floor(hair.x / 1.3) * 7 + floor(hair.y / 1.3) * 131 + floor(hair.z / 1.3) * 977
      const [up, tilt, aslant] = [lerp(-0.8, 0.95, clamp(own(lock, 51) + 0.12 * (lot(5) - 0.5), 0, 1)), (own(lock, 52) - 0.5) * 0.7, (own(lock, 53) - 0.5) * 0.7]
      const [start, far, wide] = [atan2(hair.x, hair.z) + PI, 2.15 + 0.45 * own(lock, 54) + 0.12 * lot(6), sqrt(1 - up * up)]
      const middle: Vec = [KNOT[0], KNOT[1] + 1.35, KNOT[2] - 0.5]
      for (let k = WOUND; k < knots; k++) {
        const angle = start + ((k - WOUND) / (knots - WOUND)) * PI * 2 * (1.15 + 0.5 * lot(7))
        const [u, w] = [sin(angle) * wide, cos(angle) * wide]
        line.set([middle[0] + u * far, middle[1] + (up + u * tilt + w * aslant) * far * 0.84, middle[2] + w * far], o + k * 3)
      }
    },
    then: (at, knots) => gather(at, knots, locks(at, knots, 0.6), (t) => 0.7 * smoothstep(t, 0, 0.3) * (1 - 0.5 * smoothstep(t, 0.4, 0.6))),
    thick: 1600,
    tie: { at: [KNOT[0], KNOT[1] + 0.1, KNOT[2] - 0.05], way: [0, 1, -0.35], radius: 1.5 },
  },
  half: {
    dense: 38,
    knots: 28,
    shade: 2,
    thick: 160,
    ribbons: { ...FALLING, bends: 32, early: 1, stray: 0.08 },
    comb: (hair, line, o, knots, ground) => {
      if (hair.y < 7.2 + 0.12 * hair.z) return long(hair, line, o, knots, ground, -14, 0.8)
      STYLES.bun.comb(hair, line, o, knots, ground)
      // Two thirds of a bun, for there is less in it.
      for (let i = o + WOUND * 3; i < o + knots * 3; i += 3) for (let c = 0; c < 3; c++) line[i + c] = KNOT[c]! + (line[i + c]! - KNOT[c]!) * 0.72
    },
    then: (at, knots) => {
      const up = (i: number) => (at[i * knots * 3 + 1]! > 7.2 + 0.12 * at[i * knots * 3 + 2]! ? 1 : 0)
      const tied = Uint8Array.from({ length: at.length / knots / 3 }, (_, i) => up(i))
      gather(at, knots, locks(at, knots, 0.6, (x, y, z) => (y > 7.2 + 0.12 * z ? 2 : halves(x))), (t, i) => (tied[i] ? 0.7 * smoothstep(t, 0, 0.3) * (1 - 0.5 * smoothstep(t, 0.4, 0.6)) : 0.75 * t ** 0.8))
      curl(at, knots, (t, i) => (tied[i] ? 0 : 1.2 * smoothstep(t, 0.1, 0.5)), 7.5, 0.75, 2.4)
    },
  },
  tail: {
    dense: 46,
    knots: 24,
    shade: 2,
    thick: 900,
    ribbons: { children: 4, bends: 23, spread: 0.18, gather: 0.7, stray: 0.06, uneven: 0.12 },
    comb: (hair, line, o, knots, ground) => {
      const { lot } = hair
      const half = 8
      // Over whatever is worn there: a lapel stands farther out than a jumper does.
      const path = OVER.map((p) => {
        const at: Vec = [...p]
        if (ground.shoulders && at[1] < 1) clearOf(ground.shoulders, at, 1.2)
        return at
      })
      pull(line, o, half, ground, hair, HIGH, 0.16 + 0.5 * lot(2))
      const [angle, far, reach] = [lot(5) * PI * 2, sqrt(lot(6)), 0.68 + 0.32 * sqrt(lot(7))]
      for (let k = half; k < knots; k++) {
        const t = ((k - half + 1) / (knots - half)) * reach
        // It is round: about the way it goes there, and no two hairs keep beside each other for all of it.
        const go = [0, 1, 2].map((c) => onward(path, min(1, t + 0.02), c) - onward(path, max(0, t - 0.02), c)) as Vec
        const u = square(go, ASTRIDE)
        const v = square(go, u)
        const wide = far * lerp(0.5, 2, smoothstep(t, 0, 0.22)) * (1 - 0.72 * smoothstep(t, 0.55, 1))
        const [a, b] = [cos(angle + 2.6 * (lot(8) - 0.5) * t) * wide, sin(angle + 2.6 * (lot(8) - 0.5) * t) * wide]
        for (let c = 0; c < 3; c++) line[o + k * 3 + c] = onward(path, t, c) + u[c]! * a + v[c]! * b
      }
    },
    then: (at, knots) => {
      gather(at, knots, locks(at, knots, 0.7), (t) => 0.55 * smoothstep(t, 0, 0.35))
      curl(at, knots, (t) => 0.35 * smoothstep(t, 0.4, 0.8), 9, 0.4, 1.5)
    },
    tie: { at: [HIGH[0], HIGH[1] + 0.35, HIGH[2] - 0.7], way: [0.05, 0.75, -0.9], radius: 0.95 },
  },
  curly: {
    dense: 42,
    knots: 22,
    shade: 2,
    ribbons: { children: 4, bends: 22, early: 1, width: 0.014, spread: 0.12, gather: 1.2, stray: 0.05 },
    where: fade(0.45),
    comb: (hair, line, o, knots, ground) => {
      const { x, y, z, out, top, lot } = hair
      if (top < 0.08) return sides(hair, line, o, knots, ground, 0.9, faded(y, z))
      fall(line, o, knots, ground, hair, { length: lerp(1.6, 5.4, top) * (0.55 + 0.6 * lot(1)), first: [out[0] * 0.35, out[1] + 0.4, out[2] * 0.6], way: [0.8 * hills(x * 0.5, y * 0.5, z * 0.5, 9), 0, 0.3 + 0.8 * hills(x * 0.5, y * 0.5, z * 0.5, 8)], comb: 0.6, hold: 4, weight: 0.8, stiff: 0.5, high: 0.4 + 2.3 * top * lot(2) })
    },
    then: (at, knots, top) => {
      const of = locks(at, knots, 0.85)
      curl(at, knots, (t, i) => 0.5 * min(1, t * 3) * top[i]!, 1.9, 0.9, 1.2)
      gather(at, knots, of, (t, i) => 0.86 * min(1, t * 2.5) * top[i]!)
    },
  },
  afro: {
    dense: 50,
    knots: 14,
    shade: 2,
    loose: 0.5,
    ribbons: { children: 4, bends: 11, width: 0.0135, spread: 0.3, gather: 1.6, stray: 0.16 },
    thick: 420,
    comb: ({ x, y, z, out, lot }, line, o, knots) => {
      // Shorn to a ball, whatever way it grew.
      const way: Vec = [out[0] * 0.6 + x * 0.05, out[1] * 0.6 + 0.1 + max(0, y - 2) * 0.03, out[2] * 0.6 + (z + 1.5) * 0.05]
      const size = hypot(...way)
      const [vx, vy, vz] = [way[0] / size, way[1] / size, way[2] / size]
      const [dx, dy, dz] = [x, y - 6.5, z + 1]
      const on = dx * vx + dy * vy + dz * vz
      const ball = 13.2
      const length = max(0.8, -on + sqrt(max(0, on * on - (dx * dx + dy * dy + dz * dz) + ball * ball))) * (0.55 + 0.45 * lot(1) ** 0.4)
      for (let k = 0; k < knots; k++) {
        const s = (k / (knots - 1)) * length
        line.set([x + vx * s, y + vy * s, z + vz * s], o + k * 3)
      }
    },
    then: (at, knots) => {
      gather(at, knots, locks(at, knots, 0.8), (t) => 0.5 * t)
      curl(at, knots, (t, i) => 0.3 * min(1, t * 4) * (0.7 + 0.6 * own(i, 41)), 1.5, 1, 0.5)
    },
  },
  hightop: {
    dense: 60,
    knots: 22,
    shade: 2,
    thick: 420,
    loose: 0.3,
    ribbons: { children: 3, bends: 18, early: 1, width: 0.0135, spread: 0.26, gather: 1.5, stray: 0.14 },
    where: fade(0.3),
    comb: (hair, line, o, knots) => {
      const { x, y, z, lot } = hair
      if (y + 0.1 * z + 0.3 * hills(x, y, z, 66) < 8.6) return stubble(hair, line, o, knots, lerp(0.08, 0.5, faded(y, z)))
      // Its walls stand upright, and it is shorn level above.
      const [ex, ez] = [clamp(x * 1.12, -7.7, 7.7), clamp(z * 1.08, -8.2, 6.8)]
      const ey = lerp(y, 18.8 - 0.018 * x * x - 0.2 * max(0, ez), 0.5 + 0.5 * lot(1) ** 0.35)
      for (let k = 0; k < knots; k++) {
        const t = k / (knots - 1)
        line.set([lerp(x, ex, min(1, t * 2.5)), lerp(y, ey, t), lerp(z, ez, min(1, t * 2.5))], o + k * 3)
      }
    },
    then: (at, knots) => {
      const tall = Float32Array.from({ length: at.length / knots / 3 }, (_, i) => smoothstep(at[(i * knots + knots - 1) * 3 + 1]! - at[i * knots * 3 + 1]!, 0.6, 2.5))
      gather(at, knots, locks(at, knots, 0.7), (t, i) => 0.4 * t * tall[i]!)
      curl(at, knots, (t, i) => 0.26 * min(1, t * 4) * (0.7 + 0.6 * own(i, 41)) * tall[i]!, 1.5, 1, 0.5)
    },
  },
  dreads: {
    dense: 14,
    apart: 1.7,
    knots: 34,
    shade: 0.9,
    thick: 2.6,
    // Each a rope a centimetre across, felted of so many hairs.
    ribbons: { rope: true, children: 480, bends: 6, width: 0.016, feeds: [0.4, 0, 1.2], spread: 0.5, gather: 0.55, stray: 1, uneven: 0.18, shine: 0.022, sheen: 0.004 },
    comb: (hair, line, o, knots, ground) => {
      const { x, y, z, out, up, lot } = hair
      const front = smoothstep(z, -3, 6)
      const end = -13.5 + 8 * (lot(3) - 0.5)
      const side = x < 0 ? -1 : 1
      // All of them back off the face, and over the ears.
      fall(line, o, knots, ground, hair, { length: 46, first: [out[0] * 0.8 + side * 0.4 * front, out[1] * 0.7 + 0.15, out[2] * 0.5], way: [side * 0.6 * front + 0.9 * hills(x * 0.4, y * 0.4, z * 0.4, 56) - x * 0.06 * (1 - front), 0.1, -1], comb: 1, hold: 8 + 5 * front, weight: 0.85, stiff: 0.66, high: 0.6 + 1.6 * smoothstep(up, 0, 1.1) * lot(2), end: (_x, py) => py < end })
      for (let k = 2; k < knots; k++) for (let c = 0; c < 3; c++) line[o + k * 3 + c]! += 0.55 * hills(k * 0.21, lot(31 + c) * 90, lot(34) * 90, 57) * smoothstep(k, 3, 9)
    },
    then: (at, knots, _top, ground) => pile(at, knots, 0.98, ground),
  },
  mohawk: {
    dense: 95,
    knots: 7,
    shade: 1,
    ribbons: { shine: 0.075, sheen: 0.005 },
    where: (x, y, z) => (abs(x) < 2.4 ? 1 : 0.3 + 0.3 * faded(y, z)),
    comb: (hair, line, o, knots) => {
      const { x, y, z, out, lot } = hair
      if (abs(x) > 2.4 + 0.5 * (lot(9) - 0.5) || y < -1) return stubble(hair, line, o, knots, 0.14)
      const front = smoothstep(z, 3, 8.5)
      const up = out[1] + 0.12
      // Low over the forehead and highest over the crown, and every tuft of it ends for itself.
      const tuft = floor((atan2(y - MY, z - MZ) * 9.5) / 1.1) * 2 + (x < 0 ? 0 : 1)
      const size = min(lerp(3, 5.4, smoothstep(y + 0.5 * z, 2, 13)) * (1 - 0.45 * front), (19.2 - 0.28 * max(0, z) - y) / max(0.3, up)) * (0.62 + 0.3 * own(tuft, 66) + 0.08 * lot(1))
      const fan = 0.36 * hills(x * 0.9, y * 0.8, z * 0.9, 63)
      for (let k = 0; k < knots; k++) {
        const t = k / (knots - 1)
        // Its two sides lean on each other.
        line.set([x * (1 - 0.85 * t ** 0.8) + fan * size * t * t, y + up * size * t, z + (out[2] * (1 - 0.5 * front) + 0.1) * size * t], o + k * 3)
      }
    },
    then: (at, knots) => gather(at, knots, locks(at, knots, 0.95, (x) => (abs(x) < 2.7 ? 0 : 1)), (t, i) => (abs(at[i * knots * 3]!) < 2.65 ? (0.55 + 0.4 * own(i, 9)) * t : 0)),
  },
}

/** The hair as it was measured, with more strewn between it, or the light skin of the head shows wherever it is parted. */
function measured(head: Head, share: number): Styled {
  const knots = 6
  const { own: rows, rest, index, normals, grown } = head
  // All of it, for whoever can draw that.
  const part = share > 0.7 ? 1 : share
  const count = floor((rows.length / 9) * part)
  const near = new Near(rows, 9, 0.5, Array.from({ length: rows.length / 9 }, (_, i) => i))
  const more = strew(rest, index, normals, (_x, y, z, corners, share) => {
    const hair = (grown[corners[0]]! * share[0] + grown[corners[1]]! * share[1] + grown[corners[2]]! * share[2]) / 255
    return smoothstep(hair, 0.15, 0.7) * (14 + 40 * smoothstep(y + 0.35 * z, 8.5, 12))
  }, 54 * share)
  const at = new Float32Array((count + more.count) * knots * 3)
  const deep = new Float32Array(at.length / 3)
  for (let i = 0; i < count + more.count; i++) {
    // One that was strewn is as its neighbour is, from where it stands.
    const as = i < count ? floor(i / part) : near.to(more.at[(i - count) * 3]!, more.at[(i - count) * 3 + 1]!, more.at[(i - count) * 3 + 2]!)
    const root = i < count ? rows.subarray(as * 9, as * 9 + 3) : more.at.subarray((i - count) * 3, (i - count) * 3 + 3)
    const long = i < count || as < 0 ? 1 : 0.8 + 0.45 * own(i, 3)
    for (let k = 0; k < knots; k++) {
      const t = k / (knots - 1)
      for (let c = 0; c < 3; c++) {
        const [bend, tip] = as < 0 ? [0, 0] : [rows[as * 9 + 3 + c]! - rows[as * 9 + c]!, rows[as * 9 + 6 + c]! - rows[as * 9 + c]!]
        at[(i * knots + k) * 3 + c] = root[c]! + long * (2 * (1 - t) * t * bend + t * t * tip)
      }
      deep[i * knots + k] = 0.83 * (1 - smoothstep(t, 0, 0.8))
    }
  }
  return { groom: { knots, at, deep }, ribbons: {}, scalp: grown.slice(), shade: 0.8 }
}

/** Rows of braids lie so far from each other, as parts of a turn about the middle of the head, so many to either side; and once round is so many centimetres of one. */
const ROW = 0.19
const ROWS = 7
const PLAIT = 2.1

/** Rows of braids, each of three ropes: from the first hair on its way over the head down to the nape, taking up what grows beside it, and there they hang. */
function plaited(head: Head): Styled {
  const { rest, index, normals, grown, skull, shoulders } = head
  const knots = 120
  const roots = strew(rest, index, normals, (_x, _y, _z, on, by) => (grown[on[0]]! * by[0] + grown[on[1]]! * by[1] + grown[on[2]]! * by[2] > 150 ? 8 : 0), 8).at
  const rows = Array.from({ length: 2 * ROWS + 1 }, (_, i) => i - ROWS)
  const at = new Float32Array(rows.length * 3 * knots * 3)
  rows.forEach((row, n) => {
    // Side by side over the head, and closer and closer behind the ears.
    const aside = (on: number) => row * ROW * (1 - 0.45 * smoothstep(on, 2.2, 3.7))
    let on = PI / 2
    for (let i = 0; i < roots.length; i += 3) {
      const [u, v, w] = [roots[i]! - MX, roots[i + 1]! - MY, roots[i + 2]! - MZ]
      const here = atan2(v, w)
      if (v > 0 && here < on && abs(asin(u / hypot(u, v, w)) - aside(here)) < ROW * 0.2) on = here
    }
    // The middle of it, a quarter of a centimetre at a time.
    const line: number[] = []
    const step = 0.25
    for (const nape = PI + 0.72; on < nape; ) {
      const [s, c] = [sin(aside(on)), cos(aside(on))]
      const far = skull.reach(atan2(s, c * cos(on)), asin(c * sin(on)))
      line.push(MX + s * far, MY + c * sin(on) * far, MZ + c * cos(on) * far)
      on += step / c / far
    }
    for (let k = 0, down = 0; k < (5 + 2 * own(n, 55)) / step; k++) {
      const [x, y, z] = line.slice(-3) as Vec
      down = min(1, down + 0.12)
      const next: Vec = [x + (x - line.at(-6)!) * (1 - down), y + lerp(y - line.at(-5)!, -step, down), z + (z - line.at(-4)!) * (1 - down)]
      // On the neck, and on what is worn about it.
      const [u, v, w] = [next[0] - MX, next[1] - MY, next[2] - MZ]
      const far = hypot(u, v, w)
      const lack = next[1] > -9 ? skull.reach(atan2(u, w), asin(v / far)) + 0.15 - far : 0
      if (lack > 0) [next[0], next[2]] = [next[0] + (u / far) * lack, next[2] + (w / far) * lack]
      if (shoulders && next[1] < shoulders.at(next[0], next[2]) + 0.5) break
      line.push(...next)
    }
    const path = Float32Array.from(line)
    const points = path.length / 3
    for (let rope = 0; rope < 3; rope++) {
      for (let k = 0; k < knots; k++) {
        const s = (k / (knots - 1)) * (points - 1)
        const p = min(points - 2, floor(s))
        across(path, points, p, N, B)
        const angle = ((s * step) / PLAIT + rope / 3) * PI * 2 + row
        // Each goes over the next to the middle, and under it back: a figure of eight. It begins with a few hairs, and ends with fewer.
        const full = lerp(0.3, 1, smoothstep(s * step, 0, 2.4)) * lerp(0.45, 1, smoothstep((points - 1 - s) * step, 0, 2))
        const [side, high] = [0.37 * sin(angle) * full, 0.05 + (0.1 + 0.14 * sin(2 * angle)) * full]
        for (let c = 0; c < 3; c++) at[((n * 3 + rope) * knots + k) * 3 + c] = lerp(path[p * 3 + c]!, path[p * 3 + 3 + c]!, s - p) + B[c]! * side + N[c]! * high
      }
    }
  })
  head.lit = { thick: 6, much: new Float32Array(rows.length * 3).fill(1) }
  return {
    groom: { knots, at, ...lit(at, knots, head.lit, head) },
    ribbons: { rope: true, solid: true, children: 420, bends: 12, width: 0.016, feeds: [0.45, 0.78, 0.9], spread: 0.225, gather: 0.45, stray: 0.25, uneven: 0.05, shine: 0.03, sheen: 0.004 },
    scalp: grown.slice(),
    shade: 0.6,
  }
}

/** How much a haircut has left before the ears, where a beard begins. */
export const sideburn = (name: Cut) => (name === 'own' ? 1 : name === 'bald' ? 0 : name === 'braids' ? 0.25 : (STYLES[name].where?.(7.8, 2, 2) ?? 1))

const strays = (i: number) => own(i, 61) < 0.035

/** The first hairs of all are short ones, each ending sooner on the way it was combed; and here and there one keeps to no lock. `much`: how many of all that could grow by the side of one do. */
function loosen(at: Float32Array, knots: number, count: number, out: Float32Array, loose: number, much: (i: number) => number) {
  for (let i = 0; i < count; i++) {
    const root = i * knots * 3
    const part = lerp(0.1 + 0.4 * own(i, 8), 1, min(1, much(i)))
    // From the tip down, for each point is made of two before it.
    if (part < 0.98) for (let k = knots - 1; k > 0; k--) for (let c = 0, a = min(knots - 2, floor(k * part)); c < 3; c++) at[root + k * 3 + c] = lerp(at[root + a * 3 + c]!, at[root + (a + 1) * 3 + c]!, k * part - a)
    if (!strays(i)) continue
    const tip = root + (knots - 1) * 3
    const long = hypot(at[tip]! - at[root]!, at[tip + 1]! - at[root + 1]!, at[tip + 2]! - at[root + 2]!)
    const far = loose * min(1.3, 0.16 * long) * own(i, 62) ** 1.5
    for (let k = 1; k < knots; k++) for (let c = 0; c < 3; c++) at[root + k * 3 + c] = min(c === 1 ? 19.4 : 99, at[root + k * 3 + c]! + (out[i * 3 + c]! + 1.6 * (own(i, 63 + c) - 0.5)) * far * (k / (knots - 1)) ** 1.5)
  }
}

/** Hair that falls gathers in broader locks than hair that stands, and ropes keep to themselves: centimetres. */
const LOCK: Partial<Record<Cut, number>> = { long: 0.9, wavy: 0.9, half: 0.9, dreads: 1.6 }
/** For a hand in it (menComb.ts): which strand is in the middle of the lock that each is in. */
export const locked = (name: Cut, at: Float32Array, knots: number): Int32Array => locks(at, knots, LOCK[name] ?? 0.7, halves)

/** What there is to know of a cut to say how hidden each point of it is, wherever a hand has put it since. */
export interface Lit {
  thick: number
  /** How many of all the hairs that could grow by the side of each strand do. */
  much: Float32Array
}
export function lit(at: Float32Array<ArrayBuffer>, knots: number, { thick, much }: Lit, ground: Ground): Required<Pick<Groom, 'deep' | 'shut'>> {
  const { deep, shut } = bury(at, knots, thick, ground)
  for (let p = 0; p < deep.length; p++) {
    const i = floor(p / knots)
    // The first hairs of all stand in the light, down to where they grow;
    deep[p]! *= lerp(smoothstep(much[i]!, 0.35, 0.95), 1, smoothstep((p % knots) / knots, 0.1, 0.6))
    // and one that keeps to no lock is a hair, and no part of the body of it.
    if (strays(i)) shut[p] = 0
  }
  return { deep, shut }
}

/** The head with its hair that way. `share` of the strands there would be, for whoever has less to draw them with. */
export function groom(name: Cut, head: Head, share = 1): Styled {
  head.lit = null
  if (name === 'own') return measured(head, share)
  if (name === 'braids') return plaited(head)
  const { rest, index, normals, grown } = head
  const { dense, knots, where = () => 1, comb, then, thick = 180, loose = 1, ribbons = {}, shade, tie, apart } = STYLES[name]
  // Ropes are as many on every card.
  if (apart) share = 1
  const strewn = strew(rest, index, normals, (x, y, z, corners, by) => {
    const hair = (grown[corners[0]]! * by[0] + grown[corners[1]]! * by[1] + grown[corners[2]]! * by[2]) / 255
    // Few hairs on the edge, and the edge no line.
    const edge = smoothstep(hair + 0.22 * hills(x * 0.45, y * 0.45, z * 0.45, 81) + 0.22 * hills(x * 1.7, y * 1.7, z * 1.7, 82), 0.2, 1.05)
    return (0.04 + 0.96 * edge ** 1.5) * smoothstep(hair, 0.05, 0.2) * dense * share * where(x, y, z)
  }, dense * share)
  const { count, at: from, out, much } = apart ? spaced(strewn, apart) : strewn
  const at = new Float32Array(count * knots * 3)
  const tops = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const [x, y, z] = from.subarray(i * 3, i * 3 + 3) as unknown as Vec
    const up = asin((y - MY) / hypot(x - MX, y - MY, z - MZ))
    const top = (tops[i] = smoothstep(y + 0.12 * z + 0.9 * hills(x, y, z, 5), 8.2, 10.6))
    comb({ lot: (k) => own(i, k), x, y, z, out: [out[i * 3]!, out[i * 3 + 1]!, out[i * 3 + 2]!], up, top, inside: smoothstep(y + 0.35 * z, 13.4, 15) }, at, i * knots * 3, knots, head)
  }
  then?.(at, knots, tops, head)
  if (!apart) loosen(at, knots, count, out, loose, (i) => much[i]! / max(0.01, where(from[i * 3]!, from[i * 3 + 1]!, from[i * 3 + 2]!)))
  const scalp = grown.map((v, i) => v * where(rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!))
  head.lit = { thick: thick * share, much }
  const { deep, shut } = lit(at, knots, head.lit, head)
  return { groom: { knots, at, deep, shut }, ribbons: { sheen: 0.0025, solid: true, ...ribbons }, scalp, shade, tie }
}

/** From where hair grows to a finger's breadth beyond: as far as it lies over the skin in the photographs. */
export function overlaid(grown: Uint8Array, rest: Float32Array, index: Uint16Array): Uint8Array<ArrayBuffer> {
  const much = Float32Array.from(grown, (v) => (v > 40 ? 1 : 0))
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < index.length; i++) {
      const [a, b] = [index[i]!, index[i % 3 === 2 ? i - 2 : i + 1]!]
      const less = hypot(rest[a * 3]! - rest[b * 3]!, rest[a * 3 + 1]! - rest[b * 3 + 1]!, rest[a * 3 + 2]! - rest[b * 3 + 2]!) / 2.4
      much[a] = max(much[a]!, much[b]! - less)
      much[b] = max(much[b]!, much[a]! - less)
    }
  }
  return Uint8Array.from(much, (v) => v * 255)
}

/** How much of a shade hair would leave on each corner of the skin if it were cut short: as much as grows there. */
export function shade(rows: Float32Array, places: Float32Array, skull: Round): Uint8Array<ArrayBuffer> {
  const [AROUND, UPWARD] = [72, 36]
  const cell = (x: number, y: number, z: number) => [((atan2(x, z) / PI + 1) / 2) * AROUND, (asin(clamp(y / hypot(x, y, z), -1, 1)) / PI + 0.5) * UPWARD] as const
  const grid = new Float32Array(AROUND * UPWARD)
  const put = (i: number, j: number) => clamp(j, 0, UPWARD - 1) * AROUND + ((i + AROUND) % AROUND)
  for (let i = 0; i < rows.length; i += 9) {
    const [x, y] = cell(rows[i]! - MX, rows[i + 1]! - MY, rows[i + 2]! - MZ)
    // Counted on a square centimetre of a head, whatever a cell of the grid has of it.
    const each = 1 / (0.58 * max(0.05, cos(((floor(y) + 0.5) / UPWARD - 0.5) * PI)))
    for (const [a, b, much] of [[0, 0, 0.36], [1, 0, 0.16], [-1, 0, 0.16], [0, 1, 0.16], [0, -1, 0.16]] as const) grid[put(floor(x) + a, floor(y) + b)]! += each * much
  }
  const out = new Uint8Array(places.length / 3)
  for (let i = 0; i < out.length; i++) {
    const [px, py, pz] = [places[i * 3]! - MX, places[i * 3 + 1]! - MY, places[i * 3 + 2]! - MZ]
    const far = hypot(px, py, pz)
    // An ear stands before the hair behind it.
    if (far > skull.reach(atan2(px, pz), asin(clamp(py / far, -1, 1))) + 0.45) continue
    const [x, y] = cell(px, py, pz)
    const [a, b] = [floor(x - 0.5), floor(y - 0.5)]
    const [u, v] = [x - 0.5 - a, y - 0.5 - b]
    const thick = lerp(lerp(grid[put(a, b)]!, grid[put(a + 1, b)]!, u), lerp(grid[put(a, b + 1)]!, grid[put(a + 1, b + 1)]!, u), v)
    out[i] = Math.round(smoothstep(thick, 14, 32) * 255)
  }
  return out
}
