import * as THREE from 'three'
import type { MenChoice } from '@/lib/men'
import type { Vec } from './menFigure'
import { MIDDLE, toward, type Skull } from './menShape'

/**
 * The other ways the hair of `/men` can be cut. Every hair stays where it was
 * found to grow; how long it is, which way it is combed and how high it stands
 * is what makes a cut. A hair is a curve of three points, as in the head's file.
 */

export type Cut = MenChoice['hair']

const { lerp, smoothstep, clamp } = THREE.MathUtils
const own = (i: number, k: number) => {
  const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
  return s - Math.floor(s)
}

type Four = [number, number, number, number]

interface Hair {
  root: THREE.Vector3
  /** Straight out of the skin there. */
  out: THREE.Vector3
  around: number
  up: number
  /** 0 at the sides and the nape, 1 on top. */
  top: number
  /** Four numbers of its own, from 0 to 1, and four of the lock it is in. */
  lot: Four
  lock: Four
}

/** Lays a hair on the head: so far along the skin that way, so high over it half way and at its tip. */
function laid(skull: Skull, { out, root }: Hair, way: THREE.Vector3, length: number, half: number, tip: number, bend: THREE.Vector3, end: THREE.Vector3) {
  FLAT.copy(way).addScaledVector(out, -way.dot(out)).normalize()
  const angle = length / root.distanceTo(CENTRE)
  for (const [much, height, into] of [[angle, tip, end], [angle / 2, half, bend]] as const) {
    into.copy(out).multiplyScalar(Math.cos(much)).addScaledVector(FLAT, Math.sin(much))
    skull.over(Math.atan2(into.x, into.z), Math.asin(clamp(into.y, -1, 1)), height, into)
  }
  through(root, bend, end)
}

/** Out of the place half way, the point that pulls the curve there. */
const through = (root: THREE.Vector3, half: THREE.Vector3, end: THREE.Vector3) => half.multiplyScalar(2).addScaledVector(root, -0.5).addScaledVector(end, -0.5)

const CENTRE = new THREE.Vector3(...MIDDLE)
// There are twenty thousand hairs: these are used for one after another.
const FLAT = new THREE.Vector3()
const WAY = new THREE.Vector3()
const OVER = new THREE.Vector3()

/** The parting is this far to the person's left. */
const PART = 3.4
/** So many hairs, one after another in the file and so side by side on the head, are a lock. */
const LOCK = 34

type Style = (hair: Hair, skull: Skull, bend: THREE.Vector3, end: THREE.Vector3) => void

/** The sides and the nape under a longer top: short, and lying back. */
const sides = (hair: Hair, skull: Skull, bend: THREE.Vector3, end: THREE.Vector3, length: number) =>
  laid(skull, hair, WAY.set(0, -0.75, -0.6), length * (0.7 + 0.6 * hair.lot[0]), 0.12 + 0.2 * hair.lot[1], 0.1 + 0.35 * hair.lot[1], bend, end)

const STYLES: Record<Exclude<Cut, 'own'>, Style> = {
  buzz: ({ root, out, lot }, _, bend, end) => {
    const length = 0.32 + 0.16 * lot[0]
    end.copy(root).addScaledVector(out, length).add(WAY.set((lot[1] - 0.5) * 0.2, -0.1, (lot[2] - 0.5) * 0.2))
    bend.copy(root).addScaledVector(out, length * 0.55)
  },
  side: (hair, skull, bend, end) => {
    const { root, top, lot, lock } = hair
    if (top < 0.08) return sides(hair, skull, bend, end, 1.1)
    // Parted over the person's left eye, as far as the crown.
    const over = root.x < PART ? -1 : 1
    const crown = smoothstep(-root.z, -1, 5)
    const front = smoothstep(root.z, 3, 9)
    const near = 1 - smoothstep(Math.abs(root.x - PART), 0, 4)
    const way = WAY.set(over * lerp(1, 0.2, crown), -0.3 * crown, -lerp(0.55 + 0.5 * (lock[0] - 0.5), 1, crown))
    const length = lerp(1.2, over < 0 ? 7 : 3, top) * (0.75 + 0.35 * lot[0] + 0.15 * lock[1]) * lerp(1, 0.4, crown)
    const high = over < 0 ? 0.35 + 0.75 * lot[1] + 0.3 * lock[2] : 0.2 + 0.45 * lot[1]
    laid(skull, hair, way, length, lerp(0.25, high + 0.55 * Math.max(near * 0.6, front) * (over < 0 ? 1 : 0.4), top), lerp(0.2, high * 0.75, top * (1 - 0.7 * crown)), bend, end)
  },
  quiff: (hair, skull, bend, end) => {
    const { root, out, top, lot, lock } = hair
    if (top < 0.08) return sides(hair, skull, bend, end, 0.75)
    const front = smoothstep(root.z, 0, 8.5) * top
    const crown = smoothstep(-root.z, -1, 5)
    const high = lerp(0.7 - 0.4 * crown, 2.5, front) * (0.74 + 0.14 * lot[1] + 0.16 * lock[1])
    laid(skull, hair, WAY.set(-0.25 + 0.5 * (lock[0] - 0.5), 0, -1), lerp(1, 5.6, top) * (0.75 + 0.3 * lot[0] + 0.15 * lock[2]) * lerp(1, 0.4, crown), high, high * 0.55, bend, end)
    // At the forehead it stands up first, and only then goes back.
    bend.lerp(WAY.copy(root).lerp(end, 0.22).addScaledVector(out, high * 1.9), front * 0.8)
  },
  curly: ({ root, out, top, lot, lock }, _, bend, end) => {
    // A lock turns over once, whichever way it likes, and its hairs all with it.
    const size = lerp(0.42, 1, top)
    const aside = WAY.set(lock[0] - 0.5, lock[1] - 0.5, lock[2] - 0.5)
    aside.addScaledVector(out, -aside.dot(out)).normalize()
    const over = OVER.crossVectors(out, aside)
    const layer = 0.35 + 1.5 * lock[3]
    bend.copy(root).addScaledVector(out, size * (1.5 + layer + 0.35 * lot[1])).addScaledVector(aside, size * (1.5 + 0.4 * lot[2]))
    end.copy(root).addScaledVector(out, size * (0.25 + layer * 0.75 + 0.3 * lot[1])).addScaledVector(aside, size * (1.7 + 0.5 * lot[0])).addScaledVector(over, size * (lock[0] - 0.5) * 1.6)
  },
  long: (hair, skull, bend, end) => {
    const { root, out, up, lot, lock } = hair
    // All of it back off the face, over the tops of the ears and down behind them; what grows at the side stays at the side.
    const side = root.x >= 0 ? 1 : -1
    const to = toward(side * lerp(3.05, 2.0, clamp(Math.abs(root.x) / 7.6 + 0.3 * (lock[0] - 0.5) + 0.12 * (lot[3] - 0.5), 0, 1)), -0.85, WAY)
    const back = smoothstep(-root.z, -3, 4)
    const down = out.angleTo(to) * root.distanceTo(CENTRE) * (0.86 + 0.2 * lot[2])
    const length = lerp(1, Math.min(1, down / 13), back) * (13 + 2.5 * lock[2]) * (0.78 + 0.22 * lot[0])
    to.addScaledVector(out, -to.dot(out)).normalize().multiplyScalar(back).addScaledVector(OVER.set(clamp(root.x / 4, -1, 1) * 0.22 + 0.3 * (lock[3] - 0.5), -0.12, -1), 1 - back)
    const high = lerp(0.2, 1.0, smoothstep(up, 0.25, 1.05)) * (0.65 + 0.4 * lot[1] + 0.4 * lock[1])
    laid(skull, hair, to, length, high + 0.25, high, bend, end)
    // Past the back of the head it hangs, and does not go in with the neck.
    const hangs = Math.max(0, 2.5 - end.y)
    end.z -= hangs * 0.16 * smoothstep(-end.z, 0, 5)
    end.y -= hangs * 0.2
  },
}

/** The numbers of the head's file end a finger over the head, and cut hair stands higher: its own are counted from farther up. */
export const raised = (low: Vec): Vec => [low[0], low[1] + 8, low[2]]

/** Every hair of the head cut another way, `rows` being root, bend and tip of each as the file has them; what comes back is counted from `raised`. */
export function cut(name: Exclude<Cut, 'own'>, rows: Uint16Array, low: Vec, span: number, skull: Skull): Uint16Array<ArrayBuffer> {
  const count = rows.length / 9
  const all = new Float32Array(rows.length)
  const root = new THREE.Vector3()
  const bend = new THREE.Vector3()
  const end = new THREE.Vector3()
  const out = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    root.set(low[0] + (rows[i * 9]! / 65535) * span, low[1] + (rows[i * 9 + 1]! / 65535) * span, low[2] + (rows[i * 9 + 2]! / 65535) * span)
    out.copy(root).sub(CENTRE).normalize()
    const up = Math.asin(clamp(out.y, -1, 1))
    const l = Math.floor(i / LOCK)
    const hair: Hair = { root, out, up, around: Math.atan2(out.x, out.z), top: smoothstep(root.y + 0.12 * root.z + 1.2 * (own(l, 9) - 0.5) + 1.2 * (own(i, 10) - 0.5), 8.4, 10.8), lot: [own(i, 1), own(i, 2), own(i, 3), own(i, 4)], lock: [own(l, 5), own(l, 6), own(l, 7), own(l, 8)] }
    STYLES[name](hair, skull, bend, end)
    root.toArray(all, i * 9)
    bend.toArray(all, i * 9 + 3)
    end.toArray(all, i * 9 + 6)
  }
  if (name !== 'buzz') lock(all, count, name === 'curly' ? 0.72 : 0.5)
  const cuts = new Uint16Array(all.length)
  const from = raised(low)
  for (let i = 0; i < all.length; i++) cuts[i] = Math.round(clamp((all[i]! - from[i % 3]!) / span, 0, 1) * 65535)
  return cuts
}

/** Hairs do not lie each for itself: they gather into locks, the more the nearer their tips. */
function lock(all: Float32Array, count: number, much: number) {
  for (let i = 0; i < count; i++) {
    // The file goes over the head piece by piece, so whoever is near is near in it too.
    const here = Math.floor(i / LOCK)
    let best = -1
    let least = 1.6 ** 2
    for (let k = Math.max(0, here - 3); k <= here + 3; k++) {
      const g = k * LOCK
      if (g >= count) break
      const far = (all[g * 9]! - all[i * 9]!) ** 2 + (all[g * 9 + 1]! - all[i * 9 + 1]!) ** 2 + (all[g * 9 + 2]! - all[i * 9 + 2]!) ** 2
      if (far < least) [least, best] = [far, g]
    }
    if (best < 0 || best === i) continue
    for (let c = 3; c < 9; c++) {
      const theirs = all[best * 9 + c]! + (all[i * 9 + (c % 3)]! - all[best * 9 + (c % 3)]!) * (c < 6 ? 0.8 : 0.35)
      all[i * 9 + c] = lerp(all[i * 9 + c]!, theirs, much * (c < 6 ? 0.45 : 1) * (0.55 + 0.45 * own(i, 9)))
    }
  }
}

/** The same under a hat, whose edge is this high at each depth: what is over that lies flat. */
export function pressed(rows: Uint16Array, low: Vec, span: number, skull: Skull, edge: (z: number) => number): Uint16Array<ArrayBuffer> {
  const FLAT = 0.4
  const p = new THREE.Vector3()
  const out = rows.slice() as Uint16Array<ArrayBuffer>
  for (let i = 0; i < out.length; i += 3) {
    p.set(low[0] + (out[i]! / 65535) * span, low[1] + (out[i + 1]! / 65535) * span, low[2] + (out[i + 2]! / 65535) * span)
    if (p.y < edge(p.z) - 0.4) continue
    p.sub(CENTRE)
    const far = p.length()
    const most = skull.reach(Math.atan2(p.x, p.z), Math.asin(clamp(p.y / far, -1, 1))) + FLAT
    if (far <= most) continue
    p.multiplyScalar(most / far).add(CENTRE)
    out[i] = ((p.x - low[0]) / span) * 65535
    out[i + 1] = ((p.y - low[1]) / span) * 65535
    out[i + 2] = ((p.z - low[2]) / span) * 65535
  }
  return out
}

/** How much of a shade hair would leave on each corner of the skin if it were cut short: as much as grows there. */
export function shade(rows: Uint16Array, places: Float32Array, low: Vec, span: number, skull: Skull): Uint8Array<ArrayBuffer> {
  const [AROUND, UPWARD] = [72, 36]
  const p = new THREE.Vector3()
  const cell = () => [((Math.atan2(p.x, p.z) / Math.PI + 1) / 2) * AROUND, (Math.asin(clamp(p.y / p.length(), -1, 1)) / Math.PI + 0.5) * UPWARD] as const
  const grid = new Float32Array(AROUND * UPWARD)
  const put = (i: number, j: number) => clamp(j, 0, UPWARD - 1) * AROUND + ((i + AROUND) % AROUND)
  for (let i = 0; i < rows.length; i += 9) {
    p.set(...([0, 1, 2].map((c) => low[c]! + (rows[i + c]! / 65535) * span - MIDDLE[c]!) as Vec))
    const [x, y] = cell()
    // Counted on a square centimetre of a head, whatever a cell of the grid has of it.
    const each = 1 / (0.58 * Math.max(0.05, Math.cos(((Math.floor(y) + 0.5) / UPWARD - 0.5) * Math.PI)))
    for (const [a, b, much] of [[0, 0, 0.36], [1, 0, 0.16], [-1, 0, 0.16], [0, 1, 0.16], [0, -1, 0.16]] as const) grid[put(Math.floor(x) + a, Math.floor(y) + b)]! += each * much
  }
  const out = new Uint8Array(places.length / 3)
  for (let i = 0; i < out.length; i++) {
    p.set(places[i * 3]!, places[i * 3 + 1]!, places[i * 3 + 2]!).sub(CENTRE)
    // An ear stands before the hair behind it.
    if (p.length() > skull.reach(Math.atan2(p.x, p.z), Math.asin(clamp(p.y / p.length(), -1, 1))) + 0.45) continue
    const [x, y] = cell()
    const [a, b] = [Math.floor(x - 0.5), Math.floor(y - 0.5)]
    const [u, v] = [x - 0.5 - a, y - 0.5 - b]
    const thick = lerp(lerp(grid[put(a, b)]!, grid[put(a + 1, b)]!, u), lerp(grid[put(a, b + 1)]!, grid[put(a + 1, b + 1)]!, u), v)
    out[i] = Math.round(smoothstep(thick, 14, 32) * 255)
  }
  return out
}
