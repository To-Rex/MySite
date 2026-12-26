/**
 * What the barber of `/men` reckons with. Free of three.js, for he works in a
 * worker (menGroom.worker.ts), which would bring a second copy of it.
 */

export type Vec = [number, number, number]

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (v: number, least: number, most: number) => (v < least ? least : v > most ? most : v)
export const smoothstep = (v: number, from: number, to: number) => {
  const t = clamp((v - from) / (to - from), 0, 1)
  return t * t * (3 - 2 * t)
}
/** As `Math.hypot`, which is careful with numbers there are none of here, and many times as slow for it. */
export const hypot = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z)
export const degrees = (radians: number) => (radians * 180) / Math.PI
export const radians = (degrees: number) => (degrees * Math.PI) / 180

/** The same number every time for the same two, from 0 to 1. */
export const own = (i: number, k: number) => {
  const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
  return s - Math.floor(s)
}
/** Smooth hills and valleys through space, from -1 to 1. */
export function hills(x: number, y: number, z: number, seed = 0): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const [u, v, w] = [smoothstep(x - i, 0, 1), smoothstep(y - j, 0, 1), smoothstep(z - k, 0, 1)]
  const at = (a: number, b: number, c: number) => own(i + a + (j + b) * 57 + (k + c) * 131, seed)
  return lerp(lerp(lerp(at(0, 0, 0), at(1, 0, 0), u), lerp(at(0, 1, 0), at(1, 1, 0), u), v), lerp(lerp(at(0, 0, 1), at(1, 0, 1), u), lerp(at(0, 1, 1), at(1, 1, 1), u), v), w) * 2 - 1
}

/** Everything on the head is told as a direction from here and a height over the skin. */
export const MIDDLE: Vec = [0, 4.5, 1.6]
export const AROUND = 72
export const UPWARD = 36

/** How far out the skull is in every direction, measured on the head itself, so that what is cut for it fits it. */
export class Round {
  readonly far: Float32Array<ArrayBuffer>

  /** Out of places on the skin and where hairs stand on it. */
  constructor(...tables: Float32Array[]) {
    const sum = new Float32Array(AROUND * (UPWARD + 1))
    const count = new Float32Array(sum.length)
    for (const table of tables) {
      for (let i = 0; i < table.length; i += 3) {
        const [x, y, z] = [table[i]! - MIDDLE[0], table[i + 1]! - MIDDLE[1], table[i + 2]! - MIDDLE[2]]
        // The ears stand out of a skull, and are not of it.
        if (Math.abs(x) > 7.9 && y < 2.8) continue
        const size = hypot(x, y, z)
        const cell = Math.round((Math.asin(y / size) / Math.PI + 0.5) * UPWARD) * AROUND + (Math.round((Math.atan2(x, z) / Math.PI / 2 + 0.5) * AROUND) % AROUND)
        sum[cell]! += size
        count[cell]! += 1
      }
    }
    // Beside one another, and where nothing was counted a little of what is farther off.
    const near = [spread(sum, 2), spread(count, 2)] as const
    const wide = [spread(sum, 24), spread(count, 24)] as const
    this.far = near[0].map((v, k) => (v + 1e-3 * wide[0][k]!) / (near[1][k]! + 1e-3 * wide[1][k]! || 1))
  }

  /** From the middle to the skin, that way. */
  reach(around: number, up: number): number {
    const { far } = this
    const turns = around / (Math.PI * 2) + 0.5
    const x = (turns - Math.floor(turns)) * AROUND
    const y = clamp(up / Math.PI + 0.5, 0, 1) * UPWARD
    const i = Math.min(AROUND - 1, Math.floor(x))
    const j = Math.min(UPWARD - 1, Math.floor(y))
    const [a, b, o] = [i, (i + 1) % AROUND, j * AROUND]
    return lerp(lerp(far[o + a]!, far[o + b]!, x - i), lerp(far[o + AROUND + a]!, far[o + AROUND + b]!, x - i), y - j)
  }
}

/** An edge of a mask, seen from in front: how high in the middle, how much higher or lower at its side, and how soon that comes. */
export type Edge = readonly [middle: number, aside: number, soon: number]
/** What of the face a mask covers: half as wide as that, from one edge to the other. */
export interface Covered {
  half: number
  top: Edge
  hem: Edge
}
export const COVERS = {
  pleated: { half: 7.1, top: [2.75, -1.7, 1.5], hem: [-10.1, 5.2, 2.4] },
  folded: { half: 6.35, top: [3.2, -4.9, 1.3], hem: [-10, 6, 1.7] },
  sewn: { half: 6.45, top: [3, -3.6, 1.35], hem: [-9.9, 6.1, 1.9] },
  rubber: { half: 4.35, top: [3.35, -6.6, 1.2], hem: [-9.6, 3.4, 2.6] },
  hide: { half: 7.3, top: [8.3, -5.3, 8], hem: [-5.5, 8.5, 4.2] },
} as const satisfies Record<string, Covered>
/** How high an edge is so much of the way to the side. */
export const edgeAt = ([middle, aside, soon]: Edge, s: number) => middle + aside * Math.abs(s) ** soon
/** How far a place is out of what is covered, seen from in front. */
export const beyond = ({ half, top, hem }: Covered, x: number, y: number) => {
  const s = clamp(x / half, -1, 1)
  return hypot(Math.max(0, Math.abs(x) - half), Math.max(0, edgeAt(hem, s) - y, y - edgeAt(top, s)))
}

/** How high what is worn on the shoulders reaches at each place seen from above, for long hair to lie on. Behind it goes on past any back: hair has to come to its edge, and fall. */
export class Shoulders {
  private top = new Float32Array(56 * 40).fill(-60)

  constructor(cloth: Float32Array) {
    const { top } = this
    for (let i = 0; i < cloth.length; i += 3) {
      const [x, z] = [Math.floor(cloth[i]! + 28), Math.floor(cloth[i + 2]! + 24)]
      for (let a = Math.max(0, x - 1); a <= Math.min(55, x + 1); a++) for (let b = Math.max(0, z - 1); b <= Math.min(39, z + 1); b++) top[b * 56 + a] = Math.max(top[b * 56 + a]!, cloth[i + 1]!)
    }
  }

  at(x: number, z: number): number {
    const u = clamp(x + 27.5, 0, 54.99)
    const v = clamp(z + 23.5, 0, 38.99)
    const [i, j] = [Math.floor(u), Math.floor(v)]
    const at = (a: number, b: number) => this.top[b * 56 + a]!
    return lerp(lerp(at(i, j), at(i + 1, j), u - i), lerp(at(i, j + 1), at(i + 1, j + 1), u - i), v - j)
  }
}

/** Blurs a grid over all directions so many times: near the poles its cells are narrow, and more of them are as far. */
function spread(grid: Float32Array, times: number): Float32Array<ArrayBuffer> {
  let from = new Float32Array(grid)
  let to = new Float32Array(grid.length)
  for (let pass = 0; pass < times; pass++) {
    for (let j = 0; j <= UPWARD; j++) {
      for (let i = 0; i < AROUND; i++) {
        const [below, above] = [Math.max(0, j - 1), Math.min(UPWARD, j + 1)]
        to[j * AROUND + i] = from[j * AROUND + i]! / 2 + (from[below * AROUND + i]! + from[above * AROUND + i]!) / 4
      }
    }
    ;[from, to] = [to, from]
    for (let j = 0; j <= UPWARD; j++) {
      const again = Math.min(30, Math.ceil(1 / Math.max(0.05, Math.cos((j / UPWARD - 0.5) * Math.PI)) ** 2))
      for (let k = 0; k < again; k++) {
        const row = from.slice(j * AROUND, (j + 1) * AROUND)
        for (let i = 0; i < AROUND; i++) from[j * AROUND + i] = row[i]! / 2 + (row[(i + 1) % AROUND]! + row[(i + AROUND - 1) % AROUND]!) / 4
      }
    }
  }
  return from
}
