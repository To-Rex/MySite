import type { Bearded } from './menBeard'
import { hypot, radians, type Vec } from './menMath'

const { sin, cos, sqrt, atan2, exp, abs, min, max } = Math

/** How far apart the patches of skin are that a face is told by, how far each reaches, and how far a hair looks for one. */
const [APART, PATCH, NEAR] = [0.8, 1.1, 1.5]
/** Under the lip the skin turns farther than hair that is held by the hair beside it does. */
const MOST = radians(28)

/**
 * Takes a beard along with the face it grows on. Each hair's own triangle would
 * throw it against its neighbours: it is the skin round about that turns it, a
 * patch of two centimetres at a time, and of those the four nearest.
 */
export class Follower {
  /** Two rows of four numbers to a strand: how far its root has gone, and how it has turned. */
  readonly carry: Float32Array<ArrayBuffer>
  private near: number[][] = []
  private weigh: number[][] = []
  private turns: Float32Array
  private of: Int16Array
  private much: Float32Array

  constructor(
    private rest: Float32Array,
    private on: Bearded['on'],
    roots: Float32Array,
    knots: number,
  ) {
    const count = on.corners.length / 3
    this.carry = new Float32Array(count * 8)
    const used = [...new Set(on.corners)]
    const middles: Vec[] = []
    for (const i of used) {
      const p: Vec = [rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!]
      if (middles.every((m) => hypot(m[0] - p[0], m[1] - p[1], m[2] - p[2]) > APART)) middles.push(p)
    }
    for (const m of middles) {
      const far = (i: number) => hypot(rest[i * 3]! - m[0], rest[i * 3 + 1]! - m[1], rest[i * 3 + 2]! - m[2])
      const near = used.filter((i) => far(i) < PATCH)
      this.near.push(near)
      this.weigh.push(near.map((i) => exp(-(far(i) ** 2) / 0.605)))
    }
    this.turns = new Float32Array(middles.length * 4)
    this.of = new Int16Array(count * 4)
    this.much = new Float32Array(count * 4)
    // The page stands still for this: stubble is fifteen thousand hairs, and there are a few hundred patches for each to look at.
    const [far, which] = [new Float64Array(4), new Int16Array(4)]
    for (let i = 0; i < count; i++) {
      const o = i * knots * 3
      far.fill(Infinity)
      for (let n = 0; n < middles.length; n++) {
        const m = middles[n]!
        const d = (m[0] - roots[o]!) ** 2 + (m[1] - roots[o + 1]!) ** 2 + (m[2] - roots[o + 2]!) ** 2
        if (d >= far[3]!) continue
        let k = 3
        for (; k > 0 && far[k - 1]! > d; k--) {
          far[k] = far[k - 1]!
          which[k] = which[k - 1]!
        }
        far[k] = d
        which[k] = n
      }
      let sum = 0
      for (let k = 0; k < 4; k++) sum += this.much[i * 4 + k] = max(1e-4, 1 - far[k]! / NEAR ** 2) ** 2
      for (let k = 0; k < 4; k++) this.much[i * 4 + k]! /= sum
      this.of.set(which, i * 4)
    }
  }

  /** `now` is where the corners of the skin are. */
  follow(now: Float32Array) {
    const { rest, turns, of, much, carry, on } = this
    this.near.forEach((near, p) => turns.set(turnOf(rest, now, near, this.weigh[p]!), p * 4))
    for (let i = 0; i < on.corners.length / 3; i++) {
      const o = i * 8
      for (let c = 0; c < 3; c++) {
        let gone = 0
        for (let k = 0; k < 3; k++) {
          const v = on.corners[i * 3 + k]! * 3 + c
          gone += (now[v]! - rest[v]!) * on.shares[i * 3 + k]!
        }
        carry[o + c] = gone
      }
      let [x, y, z, w] = [0, 0, 0, 0]
      for (let k = 0; k < 4; k++) {
        const j = of[i * 4 + k]! * 4
        const part = much[i * 4 + k]!
        x += turns[j]! * part
        y += turns[j + 1]! * part
        z += turns[j + 2]! * part
        w += turns[j + 3]! * part
      }
      const size = hypot(x, y, z)
      const angle = min(MOST / 2, atan2(size, w))
      const s = size && sin(angle) / size
      carry[o + 4] = x * s
      carry[o + 5] = y * s
      carry[o + 6] = z * s
      carry[o + 7] = cos(angle)
    }
  }
}

/** How a handful of places has turned about their middle on the way from where they were to where they are (Müller et al. 2016). */
function turnOf(rest: Float32Array, now: Float32Array, near: number[], weigh: number[]): [number, number, number, number] {
  const [a, b] = [[0, 0, 0], [0, 0, 0]]
  let sum = 0
  near.forEach((i, n) => {
    sum += weigh[n]!
    for (let c = 0; c < 3; c++) {
      a[c]! += rest[i * 3 + c]! * weigh[n]!
      b[c]! += now[i * 3 + c]! * weigh[n]!
    }
  })
  // How much of each axis as it is lies along each as it was.
  const m = new Float64Array(9)
  near.forEach((i, n) => {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m[c * 3 + r]! += (now[i * 3 + r]! - b[r]! / sum) * (rest[i * 3 + c]! - a[c]! / sum) * weigh[n]!
  })
  let [x, y, z, w] = [0, 0, 0, 1]
  for (let pass = 0; pass < 8; pass++) {
    // The three axes of the turn so far, and which way each of them would still go.
    const axes = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y), 2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x), 2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]
    let [ox, oy, oz, along] = [0, 0, 0, 0]
    for (let c = 0; c < 9; c += 3) {
      const [p, q, r, u, v, t] = [axes[c]!, axes[c + 1]!, axes[c + 2]!, m[c]!, m[c + 1]!, m[c + 2]!]
      ox += q * t - r * v
      oy += r * u - p * t
      oz += p * v - q * u
      along += p * u + q * v + r * t
    }
    const by = 1 / (abs(along) + 1e-9)
    const size = hypot(ox, oy, oz) * by
    if (size < 1e-6) break
    const [s, e] = [(sin(size / 2) / size) * by, cos(size / 2)]
    const [X, Y, Z] = [ox * s, oy * s, oz * s]
    ;[x, y, z, w] = [e * x + X * w + Y * z - Z * y, e * y - X * z + Y * w + Z * x, e * z + X * y - Y * x + Z * w, e * w - X * x - Y * y - Z * z]
    const one = 1 / sqrt(x * x + y * y + z * z + w * w)
    x *= one
    y *= one
    z *= one
    w *= one
  }
  return w < 0 ? [-x, -y, -z, -w] : [x, y, z, w]
}
