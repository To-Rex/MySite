import type { MenChoice } from '@/lib/men'
import type { Combed } from './menStrands'
import { MIDDLE, own, type Round, type Shoulders, type Vec } from './menMath'

/**
 * A hand in the hair of `/men`. It takes the locks it goes over along and lays
 * them the way it went, no hair any longer or shorter for it, and none of them
 * in the head; to and fro it messes up what one way only combs. What stands
 * off afterwards falls, as the hair of that cut does. Free of three.js.
 */

const { sqrt, abs, min, max, floor, atan2, asin, exp, sign } = Math
const [CX, CY, CZ] = MIDDLE

/** How far out the skull is, asked thousands of times a frame: the same numbers on a square, without an angle to work out. */
const SIDE = 64
function unfolded(skull: Round): Float32Array {
  const far = new Float32Array((SIDE + 1) ** 2)
  for (let j = 0; j <= SIDE; j++) {
    for (let i = 0; i <= SIDE; i++) {
      let [x, y] = [(i / SIDE) * 2 - 1, (j / SIDE) * 2 - 1]
      const z = 1 - abs(x) - abs(y)
      const over = max(0, -z)
      x -= sign(x || 1) * over
      y -= sign(y || 1) * over
      far[j * (SIDE + 1) + i] = skull.reach(atan2(x, z), asin(y / sqrt(x * x + y * y + z * z)))
    }
  }
  return far
}
function out(far: Float32Array, x: number, y: number, z: number): number {
  const s = 1 / (abs(x) + abs(y) + abs(z) + 1e-9)
  let u = x * s
  let v = y * s
  if (z < 0) {
    const a = (1 - abs(v)) * (u < 0 ? -1 : 1)
    v = (1 - abs(u)) * (v < 0 ? -1 : 1)
    u = a
  }
  const a = (u * 0.5 + 0.5) * SIDE
  const b = (v * 0.5 + 0.5) * SIDE
  const i = min(SIDE - 1, a | 0)
  const j = min(SIDE - 1, b | 0)
  const f = a - i
  const g = b - j
  const o = j * (SIDE + 1) + i
  return (far[o]! * (1 - f) + far[o + 1]! * f) * (1 - g) + (far[o + SIDE + 1]! * (1 - f) + far[o + SIDE + 2]! * f) * g
}

/** How hair of a cut takes a hand. */
export interface Feel {
  /** How much of the way it goes along. */
  give: number
  /** How much it turns the way of the hand, a centimetre. */
  lay: number
  /** How much of all that is left when the hand is off it. */
  stays: number
  /** How much what stands off falls. */
  fall: number
  /** How fast it comes to rest, a second. */
  spring: number
}
const feel = (give: number, lay: number, stays: number, fall: number, spring: number): Feel => ({ give, lay, stays, fall, spring })
export const FEEL: Record<Exclude<MenChoice['hair'], 'bald'>, Feel> = {
  own: feel(0.95, 0.55, 0.75, 0, 20),
  buzz: feel(0.25, 0.1, 0, 0, 30),
  crew: feel(0.8, 0.4, 0.6, 0, 24),
  caesar: feel(0.95, 0.55, 0.8, 0, 20),
  crop: feel(0.95, 0.55, 0.8, 0, 20),
  side: feel(0.95, 0.55, 0.95, 1.2, 14),
  slick: feel(0.95, 0.6, 1, 0.8, 14),
  quiff: feel(0.95, 0.55, 0.85, 0.6, 18),
  spiky: feel(0.9, 0.5, 0.85, 0, 24),
  curtains: feel(0.95, 0.5, 1, 1.2, 11),
  bowl: feel(0.95, 0.4, 0.9, 1.2, 12),
  flow: feel(0.95, 0.45, 1, 1.2, 10),
  mullet: feel(0.95, 0.45, 1, 1.2, 11),
  long: feel(0.95, 0.5, 1, 1.2, 8),
  wavy: feel(0.95, 0.35, 1, 1.2, 8),
  half: feel(0.9, 0.4, 1, 1.2, 8),
  bun: feel(0.2, 0, 0, 0, 24),
  tail: feel(0.5, 0, 0, 0, 10),
  curly: feel(0.6, 0.06, 0.55, 0.2, 16),
  afro: feel(0.6, 0.02, 0.45, 0, 18),
  hightop: feel(0.5, 0.02, 0.4, 0, 20),
  dreads: feel(0.95, 0.35, 1, 1, 7),
  braids: feel(0.2, 0, 0, 0, 30),
  mohawk: feel(0.9, 0.4, 0.6, 0, 22),
}

/** How straight a strand goes on at a point of it: 1, and it does not turn there at all. */
function bend(at: Float32Array, p: number): number {
  const [x, y, z] = [at[p]! - at[p - 3]!, at[p + 1]! - at[p - 2]!, at[p + 2]! - at[p - 1]!]
  const [u, v, w] = [at[p + 3]! - at[p]!, at[p + 4]! - at[p + 1]!, at[p + 5]! - at[p + 2]!]
  return (x * u + y * v + z * w) / (sqrt((x * x + y * y + z * z) * (u * u + v * v + w * w)) + 1e-9)
}

/** As far round a hand as it reaches: centimetres. */
const REACH = 4.5
/** Of so many strands, in one frame of many: a hand off a head of curls lets go of thousands. */
const AT_ONCE = 1200
/** So high over the skin the hand goes. */
const HIGH = 1.2
/** What is `kept` is so many steps to a centimetre. */
const FINE = 100

export class Comb {
  /** What is seen: the table the strands are drawn from. */
  readonly seen: Float32Array
  readonly knots: number
  readonly count: number
  /** As the barber left it; as hands have; and where that comes to rest, as far as it is worked out. */
  private cut: Float32Array
  private comb: Float32Array
  /** As the owner of the portrait has it, if that is not as it was cut. */
  private theirs: Float32Array | null
  readonly goal: Float32Array
  /** Whether it is worked out for all of it. */
  known = true
  private speed: Float32Array
  /** What `comb` was when the hand came. */
  private before: Float32Array
  private far: Float32Array
  /** How near to the skin each point may come, in hundredths of a centimetre. */
  private least: Uint8Array
  /** Strands lock by lock, where each lock begins, and which strand is in the middle of it. */
  private members: Int32Array
  private first: Int32Array
  private middle: Int32Array
  private lot: Float32Array
  /** Still to be worked out where it falls to; still moving; moved by this hand. */
  private stale: Uint8Array
  private awake: Uint8Array
  private mine: Uint8Array
  private push: Float32Array
  private turn: Float32Array
  /** Where the hand is; from there to the hair it was put on, which can hang far off the head. */
  private last: Vec = [0, 0, 0]
  private deep: Vec = [0, 0, 0]
  /** Which way it went over the last centimetre, where that ended, and how much it has gone to and fro. */
  private way: Vec | null = null
  private from: Vec = [0, 0, 0]
  private mess = 0
  /** Whose turn it is to have worked out where it falls to. */
  private next = 0

  constructor(
    groom: { at: Float32Array; knots: number; from?: Combed },
    locks: Int32Array,
    private readonly feel: Feel,
    skull: Round,
    private readonly shoulders: Shoulders | null,
  ) {
    const { at, knots, from } = groom
    this.seen = at
    this.knots = knots
    this.count = at.length / 3 / knots
    this.far = unfolded(skull)
    const cut = (this.cut = (from?.cut ?? at).slice())
    this.comb = (from?.comb ?? at).slice()
    this.theirs = from ? this.comb.slice() : null
    this.goal = at.slice()
    this.before = at.slice()
    this.speed = new Float32Array(at.length)
    // As low as it lies in the cut, and no lower than three quarters of its height above that: a hand does not iron hair flat.
    this.least = new Uint8Array(at.length / 3)
    for (let i = 0; i < this.least.length; i++) {
      const [x, y, z] = [cut[i * 3]! - CX, cut[i * 3 + 1]! - CY, cut[i * 3 + 2]! - CZ]
      const high = sqrt(x * x + y * y + z * z) - out(this.far, x, y, z)
      this.least[i] = 100 * max(0, max(min(0.1, high), min(2.2, 0.75 * high)))
    }
    const by = new Map<number, number[]>()
    locks.forEach((lock, i) => {
      const those = by.get(lock)
      if (those) those.push(i)
      else by.set(lock, [i])
    })
    this.members = Int32Array.from([...by.values()].flat())
    this.middle = Int32Array.from(by.keys())
    this.first = new Int32Array(by.size + 1)
    let n = 0
    ;[...by.values()].forEach((those, lock) => (this.first[lock + 1] = n += those.length))
    this.lot = Float32Array.from({ length: this.count * 2 }, (_, i) => own(i >> 1, 61 + (i & 1)))
    this.stale = new Uint8Array(this.count)
    this.awake = new Uint8Array(this.count)
    this.mine = new Uint8Array(this.count)
    this.push = new Float32Array(knots)
    this.turn = new Float32Array(knots)
  }

  /** From the root out: every piece as long as it was cut, turned so much towards the stroke, and out of the head and what is worn. */
  private hold(at: Float32Array, i: number, turn: Float32Array | null, wx: number, wy: number, wz: number, push: Float32Array | null, mx: number, my: number, mz: number) {
    const { cut, far, least, knots, shoulders } = this
    const o = i * knots
    const folds = this.feel.fall > 0
    let p = o * 3
    let [px, py, pz] = [at[p]!, at[p + 1]!, at[p + 2]!]
    // Which way the piece before this one goes, and went when it was cut.
    let [bx, by, bz, ex, ey, ez] = [0, 0, 0, 0, 0, 0]
    // How far the point before this one has gone: what hangs from it goes with it.
    let [gx, gy, gz] = [0, 0, 0]
    for (let k = 1; k < knots; k++) {
      p += 3
      const ox = at[p]!
      const oy = at[p + 1]!
      const oz = at[p + 2]!
      let x = ox - px
      let y = oy - py
      let z = oz - pz
      if (push) {
        const w = push[k]!
        const c = folds ? 1 - w : 0
        x += mx * w + gx * c
        y += my * w + gy * c
        z += mz * w + gz * c
      }
      const cx = cut[p]! - cut[p - 3]!
      const cy = cut[p + 1]! - cut[p - 2]!
      const cz = cut[p + 2]! - cut[p - 1]!
      const long = sqrt(cx * cx + cy * cy + cz * cz)
      let s = 1 / (sqrt(x * x + y * y + z * z) + 1e-9)
      if (turn && turn[k]! > 0) {
        const c = turn[k]!
        x = x * s + (wx - x * s) * c
        y = y * s + (wy - y * s) * c
        z = z * s + (wz - z * s) * c
        s = 1 / (sqrt(x * x + y * y + z * z) + 1e-9)
      }
      if (folds) {
        // It does not kink where it did not when it was cut.
        const straight = min(0.3, (cx * ex + cy * ey + cz * ez) / (long + 1e-9))
        const is = (x * bx + y * by + z * bz) * s
        if (push && k > 1 && is < straight) {
          const f = straight - is
          x = x * s + bx * f * 1.3
          y = y * s + by * f * 1.3
          z = z * s + bz * f * 1.3
          s = 1 / (sqrt(x * x + y * y + z * z) + 1e-9)
        }
        const q = 1 / (long + 1e-9)
        ex = cx * q
        ey = cy * q
        ez = cz * q
      }
      s *= long
      x *= s
      y *= s
      z *= s
      const low = least[o + k]! / 100
      for (let pass = 0; pass < 2; pass++) {
        let hit = false
        const qx = px + x - CX
        const qy = py + y - CY
        const qz = pz + z - CZ
        const r2 = qx * qx + qy * qy + qz * qz
        if (r2 < 361 && py + y > -9) {
          const r = sqrt(r2)
          const need = out(far, qx, qy, qz) + low
          if (r < need) {
            const f = need / r
            x = CX + qx * f - px
            y = CY + qy * f - py
            z = CZ + qz * f - pz
            hit = true
          }
        }
        const Y = py + y
        const X = px + x
        const side = X < 0 ? -1 : 1
        if (Y < 6 && Y > -8 && X * side > 5 && X * side < 10.5) {
          // An ear, as where hair falls over it (menHair.ts).
          const ear = exp(-(((Y - 1.4) / 4.4) ** 2) - ((pz + z + 0.2) / 3.4) ** 2)
          const need = 7.1 + 2.5 * ear + low * 0.5 * ear
          if (ear > 0.1 && X * side < need) {
            x = side * need - px
            hit = true
          }
        }
        if (Y < 2) {
          // The neck.
          const nx = (px + x) / 7.3
          const nz = (pz + z + 1.6) / (pz + z > -1.6 ? 6.4 : 7.6)
          const neck = sqrt(nx * nx + nz * nz)
          const t = min(1, (2 - Y) / 5)
          const wide = t * t * (3 - 2 * t)
          if (neck < wide && neck > 1e-3) {
            x = ((px + x) * wide) / neck - px
            z = -1.6 + ((pz + z + 1.6) * wide) / neck - pz
            hit = true
          }
        }
        if (Y < -4 && shoulders) {
          const [X, Z] = [px + x, pz + z]
          const deep = shoulders.at(X, Z) + 0.55 + low * 0.5 - (py + y)
          if (deep > 0) {
            const sx = min(4, max(-4, (shoulders.at(X - 1, Z) - shoulders.at(X + 1, Z)) / 2))
            const sz = min(4, max(-4, (shoulders.at(X, Z - 1) - shoulders.at(X, Z + 1)) / 2))
            const slope = 1 + sx * sx + sz * sz
            const f = deep / slope
            x += sx * f
            y += f
            z += sz * f
            // What points into it has next to nothing left of its way: it goes on along the cloth as the piece before it does, or down it.
            const lost = long - sqrt(x * x + y * y + z * z)
            if (folds && lost > 0) {
              const into = (bx * sx + by + bz * sz) / slope
              const [tx, ty, tz] = [bx - sx * into + 0.2 * sx, by - into + 0.2 * (1 - slope), bz - sz * into + 0.2 * sz]
              const g = lost / (sqrt(tx * tx + ty * ty + tz * tz) + 1e-9)
              x += tx * g
              y += ty * g
              z += tz * g
            }
            hit = true
          }
        }
        if (!hit) break
        s = long / (sqrt(x * x + y * y + z * z) + 1e-9)
        x *= s
        y *= s
        z *= s
      }
      at[p] = px += x
      at[p + 1] = py += y
      at[p + 2] = pz += z
      gx = px - ox
      gy = py - oy
      gz = pz - oz
      if (folds) {
        const q = 1 / (long + 1e-9)
        bx = x * q
        by = y * q
        bz = z * q
      }
    }
  }

  /** Whether anything is left of what a hand does. */
  get keeps() {
    return this.feel.stays > 0
  }

  /** The hand comes, there, in the head's own space, to the hair that is seen `on` its way. */
  take(at: Vec, on: Vec = at) {
    this.last = [...at]
    this.deep = [on[0] - at[0], on[1] - at[1], on[2] - at[2]]
    this.way = null
    this.from = [...at]
    this.mess = 0.15
    this.before.set(this.comb)
    this.mine.fill(0)
  }

  /** And goes on to there. In short steps, or it would jump over hair. */
  stroke(to: Vec) {
    const { last } = this
    const [x, y, z] = [to[0] - last[0], to[1] - last[1], to[2] - last[2]]
    const long = sqrt(x * x + y * y + z * z)
    if (!(long > 0.02)) return false
    // By whole centimetres: a hand that trembles has not turned round.
    this.mess = max(0.15, this.mess * 0.985 ** (long / 0.5))
    const [dx, dy, dz] = [to[0] - this.from[0], to[1] - this.from[1], to[2] - this.from[2]]
    const gone = sqrt(dx * dx + dy * dy + dz * dz)
    if (gone >= 1) {
      const way: Vec = [dx / gone, dy / gone, dz / gone]
      if (this.way) this.mess = min(1, this.mess + 0.5 * max(0, -(way[0] * this.way[0] + way[1] * this.way[1] + way[2] * this.way[2])))
      this.way = way
      this.from = [...to]
    }
    const n = Math.ceil(long / (REACH / 3))
    for (let j = 0; j < n; j++) {
      this.brush(last, [x / n, y / n, z / n])
      last[0] += x / n
      last[1] += y / n
      last[2] += z / n
    }
    return true
  }

  /** Where a hand is that is seen on that line: a little over the skin, and where the line misses the head as far off as it was. `null`: the first time, and no head there. */
  hand(from: Vec, way: Vec, held: boolean): Vec | null {
    const { far, last } = this
    const at = (t: number): Vec => [from[0] + way[0] * t, from[1] + way[1] * t, from[2] + way[2] * t]
    const over = (t: number) => {
      const [x, y, z] = [from[0] + way[0] * t - CX, from[1] + way[1] * t - CY, from[2] + way[2] * t - CZ]
      return sqrt(x * x + y * y + z * z) - out(far, x, y, z) - HIGH
    }
    const along = (p: Vec) => (p[0] - from[0]) * way[0] + (p[1] - from[1]) * way[1] + (p[2] - from[2]) * way[2]
    const middle = along(MIDDLE)
    let t = middle - 16
    while (t < middle + 1 && over(t) > 0) t += 0.5
    const met = t < middle + 1
    if (met) {
      let low = t - 0.5
      for (let i = 0; i < 6; i++) {
        const half = (low + t) / 2
        if (over(half) > 0) low = half
        else t = half
      }
    }
    // Under the chin and the ears there is no head to follow: the hand stays as deep as it was.
    if (held && (!met || at(t)[1] < -7)) return at(along(last))
    return met ? at(t) : null
  }

  /** One movement of the hand, from `b` by `m`. */
  private brush(b: Vec, m: Vec) {
    const { knots, comb, seen, push, turn, first, members, middle, mine, awake, stale, lot } = this
    const { give, lay } = this.feel
    const R2 = REACH * REACH
    const long = sqrt(m[0] ** 2 + m[1] ** 2 + m[2] ** 2)
    let [nx, ny, nz] = [b[0] - CX, b[1] - CY, b[2] - CZ]
    const n = 1 / (sqrt(nx * nx + ny * ny + nz * nz) + 1e-9)
    nx *= n
    ny *= n
    nz *= n
    // Aside, along the head.
    const [ax, ay, az] = [ny * m[2] - nz * m[1], nz * m[0] - nx * m[2], nx * m[1] - ny * m[0]]
    // It reaches as far from all of the way between it and the hair it was put on.
    const [ux, uy, uz] = this.deep
    const all = 1 / (ux * ux + uy * uy + uz * uz + 1e-9)
    for (let g = 0; g < middle.length; g++) {
      const lead = middle[g]!
      let on = false
      for (let k = 1, p = lead * knots * 3 + 3; k < knots; k++, p += 3) {
        const x = seen[p]! - b[0]
        const y = seen[p + 1]! - b[1]
        const z = seen[p + 2]! - b[2]
        const s = min(1, max(0, (x * ux + y * uy + z * uz) * all))
        const d2 = (x - ux * s) ** 2 + (y - uy * s) ** 2 + (z - uz * s) ** 2
        push[k] = turn[k] = 0
        if (d2 > R2) continue
        const f = 1 - d2 / R2
        const w = f * f * (3 - 2 * f) * give
        push[k] = w * (0.3 + (0.7 * k) / (knots - 1))
        turn[k] = min(0.9, w * long * lay)
        on = true
      }
      if (!on) continue
      const swing = this.mess * 1.7 * (lot[lead * 2]! - 0.5)
      const up = this.mess * 0.5 * lot[lead * 2 + 1]!
      for (let q = first[g]!; q < first[g + 1]!; q++) {
        const i = members[q]!
        const its = swing + this.mess * 0.4 * (lot[i * 2]! - 0.5)
        const lift = (up + 0.12 * lot[i * 2 + 1]!) * long
        const wx = m[0] + ax * its + nx * lift
        const wy = m[1] + ay * its + ny * lift
        const wz = m[2] + az * its + nz * lift
        const s = 1 / (sqrt(wx * wx + wy * wy + wz * wz) + 1e-9)
        this.hold(comb, i, turn, wx * s, wy * s, wz * s, push, wx, wy, wz)
        awake[i] = stale[i] = mine[i] = 1
      }
    }
  }

  /**
   * What stands off the head falls, the longer the more: over to where its tip is, down along the head and then
   * straight, and off the face to the nearer side of it. Always out of how it was combed, so that it never falls twice.
   */
  private drop(i: number) {
    const { knots, comb, goal, cut, far } = this
    const { fall } = this.feel
    const o = i * knots * 3
    const last = o + knots * 3 - 3
    let same = true
    for (let p = o; same && p < last + 3; p++) same = comb[p] === cut[p]
    // Short hair stands by itself, and so does what no hand has moved.
    if (!fall || same) return void goal.set(comb.subarray(o, last + 3), o)
    let long = 0
    for (let k = 1, p = o + 3; k < knots; k++, p += 3) long += sqrt((cut[p]! - cut[p - 3]!) ** 2 + (cut[p + 1]! - cut[p - 2]!) ** 2 + (cut[p + 2]! - cut[p - 1]!) ** 2)
    const size = min(3, long / 10)
    const heavy = min(1, max(0, (long - 8) / 12))
    const aside = (comb[last]! - comb[o]!) / (long + 1e-9)
    // What a hand has only grazed stands as it was cut: it falls as far as it has been taken out of that.
    const half = o + (knots >> 1) * 3
    const from = (p: number) => sqrt((comb[p]! - cut[p]!) ** 2 + (comb[p + 1]! - cut[p + 1]!) ** 2 + (comb[p + 2]! - cut[p + 2]!) ** 2)
    const gone = min(1, (from(last) + from(half)) / 3)
    let px = (goal[o] = comb[o]!)
    let py = (goal[o + 1] = comb[o + 1]!)
    let pz = (goal[o + 2] = comb[o + 2]!)
    for (let k = 1, p = o + 3; k < knots; k++, p += 3) {
      let dx = comb[p]! - comb[p - 3]!
      let dy = comb[p + 1]! - comb[p - 2]!
      let dz = comb[p + 2]! - comb[p - 1]!
      const one = sqrt(dx * dx + dy * dy + dz * dz) + 1e-9
      const [x, y, z] = [comb[p]! - CX, comb[p + 1]! - CY, comb[p + 2]! - CZ]
      const off = sqrt(x * x + y * y + z * z) - out(far, x, y, z)
      const air = min(1, max(0, (off - 0.7) / 1.6))
      const t = k / (knots - 1)
      const much = gone * fall * size * (t + (1 - t) * heavy) * air
      const w = much / (1 + much)
      if (w > 0.01) {
        // As long as it is near the head along it: the way to its tip, without what of that goes out or in.
        const [qx, qy, qz] = [px - CX, py - CY, pz - CZ]
        const r = sqrt(qx * qx + qy * qy + qz * qz)
        const near = min(1, max(0, (4 - (r - out(far, qx, qy, qz))) / 2.5))
        let tx = comb[last]! - comb[p - 3]!
        let ty = comb[last + 1]! - comb[p - 2]!
        let tz = comb[last + 2]! - comb[p - 1]!
        const on = (tx * qx + ty * qy + tz * qz) / r / r
        tx -= qx * on
        ty -= qy * on
        tz -= qz * on
        const q = near / (sqrt(tx * tx + ty * ty + tz * tz) + 1e-3)
        let vx = tx * q
        const vy = ty * q - 1
        const vz = tz * q
        const face = min(1, max(0, (pz - 2) / 3)) * min(1, max(0, (9 - py) / 3)) * min(1, max(0, (py + 9) / 2)) * min(1, max(0, 7.4 - abs(px)))
        if (face > 0) vx += (px + 4 * aside < 0 ? -1 : 1) * face
        const v = w / (sqrt(vx * vx + vy * vy + vz * vz) + 1e-9)
        const u = (1 - w) / one
        dx = dx * u + vx * v
        dy = dy * u + vy * v
        dz = dz * u + vz * v
        const f = one / (sqrt(dx * dx + dy * dy + dz * dz) + 1e-9)
        dx *= f
        dy *= f
        dz *= f
      }
      px += dx
      py += dy
      pz += dz
      if (size > 1.2 && py > 6) {
        // Long hair does not stand up on a head, nor in loops.
        const [qx, qy, qz] = [px - CX, py - CY, pz - CZ]
        const r = sqrt(qx * qx + qy * qy + qz * qz)
        const most = out(far, qx, qy, qz) + 2.4
        if (r > most) {
          const f = most / r
          px = CX + qx * f
          py = CY + qy * f
          pz = CZ + qz * f
        }
      }
      goal[p] = px
      goal[p + 1] = py
      goal[p + 2] = pz
    }
    // Hair bends and does not break: a corner sharper than any it was cut with is shared with what is beside it.
    for (let pass = 0; pass < 4; pass++) {
      for (let p = o + 3; p < last; p += 3) {
        const [a, b] = [bend(goal, p), bend(cut, p)]
        const sharp = min(1, max(0, (min(0.92, b - 0.04) - a) * 3))
        if (sharp > 0) for (let c = 0; c < 3; c++) goal[p + c]! += sharp * 0.5 * ((goal[p + c - 3]! + goal[p + c + 3]!) / 2 - goal[p + c]!)
      }
    }
    this.hold(goal, i, null, 0, 0, 0, null, 0, 0, 0)
  }

  /** The hand is off it. Some of what it did goes back by the spring that is in the cut; and all, if it `never` meant to. */
  leave(never = false) {
    const stays = never ? 0 : this.feel.stays
    if (stays === 1) return
    const { knots, comb, before, mine, stale, awake } = this
    for (let i = 0; i < this.count; i++) {
      if (!mine[i]) continue
      const o = i * knots * 3
      for (let p = o; p < o + knots * 3; p++) comb[p] = before[p]! + (comb[p]! - before[p]!) * stays
      if (stays) this.hold(comb, i, null, 0, 0, 0, null, 0, 0, 0)
      stale[i] = awake[i] = 1
    }
  }

  /**
   * What hands have done to it, for whoever has as many strands of the same cut or half as many: where each lock begins
   * and ends as it was cut, and how far every point of it has been taken from there. Two bytes to a number, one kind of
   * number after another, which packs well.
   */
  kept(): Uint8Array<ArrayBuffer> | null {
    const { knots, cut, comb, middle } = this
    if (!comb.some((v, p) => v !== cut[p])) return null
    const [n, last] = [middle.length, (knots - 1) * 3]
    const numbers = new Int16Array(2 + n * (knots + 1) * 3)
    numbers.set([knots, n])
    middle.forEach((strand, lock) => {
      const o = strand * knots * 3
      for (let c = 0; c < 3; c++) {
        numbers[2 + n * c + lock] = cut[o + c]! * FINE
        numbers[2 + n * (3 + c) + lock] = cut[o + last + c]! * FINE
      }
      for (let c = 3; c < last + 3; c++) numbers[2 + n * (3 + c) + lock] = (comb[o + c]! - cut[o + c]!) * FINE
    })
    return new Uint8Array(numbers.buffer)
  }

  /** Does to it what was `kept`: to every lock what was done to the one most like it. Says whether that was of this cut. */
  again(kept: Uint8Array): boolean {
    const { knots, cut, comb, members, first, middle, stale, awake } = this
    const numbers = new Int16Array(kept.slice(0, kept.length & ~1).buffer)
    const n = numbers[1]!
    if (numbers[0] !== knots || !(n > 0) || numbers.length !== 2 + n * (knots + 1) * 3) return false
    const last = (knots - 1) * 3
    middle.forEach((strand, lock) => {
      const o = strand * knots * 3
      let [most, best] = [Infinity, 0]
      for (let other = 0; other < n; other++) {
        let off = 0
        // Where it ends says less: a third of that.
        for (let c = 0; c < 3; c++) off += (numbers[2 + n * c + other]! / FINE - cut[o + c]!) ** 2 + ((numbers[2 + n * (3 + c) + other]! / FINE - cut[o + last + c]!) / 3) ** 2
        if (off < most) [most, best] = [off, other]
      }
      const by = Float32Array.from({ length: last }, (_, c) => numbers[2 + n * (6 + c) + best]! / FINE)
      if (!by.some(Boolean)) return
      for (let q = first[lock]!; q < first[lock + 1]!; q++) {
        const i = members[q]!
        const p = i * knots * 3 + 3
        for (let c = 0; c < last; c++) comb[p + c] = cut[p + c]! + by[c]!
        this.hold(comb, i, null, 0, 0, 0, null, 0, 0, 0)
        stale[i] = awake[i] = 1
      }
    })
    return true
  }

  /** What it was cut as, and as it is combed. */
  get combed(): Combed {
    return { cut: this.cut, comb: this.comb }
  }

  /** From now on the owner has it as it is. */
  stays() {
    this.theirs = this.comb.some((v, p) => v !== this.cut[p]) ? this.comb.slice() : null
  }

  /** Combed as it was cut, or as the owner has it. Says whether those are the same. */
  reset(theirs = false): boolean {
    if (theirs && this.theirs) {
      this.comb.set(this.theirs)
      this.stale.fill(1)
    } else {
      this.comb.set(this.cut)
      this.goal.set(this.cut)
      this.stale.fill(0)
    }
    this.awake.fill(1)
    return theirs || !this.theirs
  }

  /** So much later: a spring that does not swing, exactly, however long that is. `write` is told of every strand that has moved. Says whether any still does. `room`: of how many it may be worked out now where they fall to. */
  settle(time: number, write: (strand: number) => void, room = AT_ONCE): boolean {
    const { knots, count, seen, goal, speed, awake, stale } = this
    const { spring: w, fall } = this.feel
    const e = exp(-w * time)
    let moving = false
    this.known = true
    // On from where the last frame left off: a hand that goes on makes the same strands stale again and again.
    const from = this.next
    for (let j = 0; j < count; j++) {
      const i = from + j < count ? from + j : from + j - count
      if (!awake[i]) continue
      // What does not fall is only copied, and costs nothing.
      if (stale[i] && (!fall || room > 0)) {
        this.drop(i)
        stale[i] = 0
        if (--room === 0) this.next = i + 1 < count ? i + 1 : 0
      } else if (stale[i]) this.known = false
      const o = i * knots * 3
      let off = 0
      for (let p = o; p < o + knots * 3; p++) {
        const d = seen[p]! - goal[p]!
        const c = (speed[p]! + w * d) * time
        speed[p] = (speed[p]! - w * c) * e
        seen[p] = goal[p]! + (d + c) * e
        off = max(off, abs(seen[p]! - goal[p]!))
      }
      if (off < 0.002 && !stale[i]) {
        seen.set(goal.subarray(o, o + knots * 3), o)
        speed.fill(0, o, o + knots * 3)
        awake[i] = 0
      } else moving = true
      write(i)
    }
    return moving
  }

  /** How far along a line there is hair within `wide` of it, or Infinity. `on` says whether hair is seen there at all. */
  met(from: Vec, way: Vec, wide: number, on: (x: number, y: number, z: number) => boolean): number {
    const { seen, knots } = this
    const step = 3 * max(1, floor(knots / 4))
    let best = Infinity
    for (let p = 0; p < seen.length; p += step) {
      const x = seen[p]! - from[0]
      const y = seen[p + 1]! - from[1]
      const z = seen[p + 2]! - from[2]
      const t = x * way[0] + y * way[1] + z * way[2]
      if (t < best && x * x + y * y + z * z - t * t < wide * wide && on(seen[p]!, seen[p + 1]!, seen[p + 2]!)) best = t
    }
    return best
  }
}
