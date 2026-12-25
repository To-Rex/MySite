import * as THREE from 'three'
import { TURN, felt, line, made, stitches, type Hat } from './menFelt'
import type { Figure } from './menFigure'
import { hills, own } from './menMath'
import { bar, drawn, sheet, type Skull } from './menShape'
import { dye, type Ribbons } from './menStrands'

/**
 * Hats of sheepskin and fur for `/men`. What is on them is hair as on the head
 * (menStrands.ts), in locks that stand on a sheet of the hat's shape and go
 * wherever that goes.
 */

export type Grow = Pick<Figure['hair'], 'grow' | 'share'>
/** Where a place on a sheet is: the first number goes round, the second up. */
type Place = (u: number, v: number, into: THREE.Vector3) => void

const { clamp, lerp, smoothstep } = THREE.MathUtils
const vector = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** Places all over a sheet, none of them so near to another; or as many, wherever they fall. */
function scatter(geometry: THREE.BufferGeometry, apart: number, loose: boolean): [u: number, v: number][] {
  const { position, uv } = geometry.attributes as Record<'position' | 'uv', THREE.BufferAttribute>
  const index = geometry.index!
  const corner = [vector(), vector(), vector()] as const
  const sums: number[] = []
  let all = 0
  const face = (i: number) => corner.forEach((p, k) => p.fromBufferAttribute(position, index.getX(i * 3 + k)))
  for (let i = 0; i < index.count / 3; i++) {
    face(i)
    all += corner[1].clone().sub(corner[0]).cross(corner[2].clone().sub(corner[0])).length() / 2
    sums.push(all)
  }
  const near = new Map<number, THREE.Vector3[]>()
  const cell = (x: number, y: number, z: number) => ((Math.floor(x / apart) + 512) * 1024 + Math.floor(y / apart) + 512) * 1024 + Math.floor(z / apart) + 512
  const out: [number, number][] = []
  for (let i = 0; i < ((loose ? 0.75 : 4) * all) / apart ** 2; i++) {
    let [low, high] = [0, sums.length - 1]
    while (low < high) {
      const middle = (low + high) >> 1
      if (sums[middle]! < own(i, 1) * all) low = middle + 1
      else high = middle
    }
    face(low)
    const [s, t] = [Math.sqrt(own(i, 2)), own(i, 3)]
    const share = [1 - s, s * (1 - t), s * t]
    const p = vector()
    corner.forEach((c, k) => p.addScaledVector(c, share[k]!))
    let free = true
    if (!loose) for (let k = 0; k < 27 && free; k++) free = !near.get(cell(p.x + ((k % 3) - 1) * apart, p.y + ((Math.floor(k / 3) % 3) - 1) * apart, p.z + (Math.floor(k / 9) - 1) * apart))?.some((q) => q.distanceTo(p) < apart)
    if (!free) continue
    if (!loose) near.set(cell(p.x, p.y, p.z), [...(near.get(cell(p.x, p.y, p.z)) ?? []), p])
    const of = (row: 'getX' | 'getY') => share.reduce((sum, much, k) => sum + much * uv[row](index.getX(low * 3 + k)), 0)
    out.push([of('getX'), of('getY')])
  }
  return out
}

/** Where a lock grows, which way is out there, which round and which up, and numbers of its own. */
interface Lock {
  u: number
  v: number
  at: THREE.Vector3
  out: THREE.Vector3
  east: THREE.Vector3
  up: THREE.Vector3
  lot: (k: number) => number
}
interface Wool {
  /** So far from one lock to the next, so many lines to a lock and points to a line. */
  apart: number
  loose?: boolean
  lines: number
  knots: number
  /** Where a line of it is, so far on its way; and how much hair lies over it there. */
  way: (lock: Lock, line: number, t: number, into: THREE.Vector3) => number
  ribbons: Partial<Ribbons>
  /** What a lock of it gives back, the gleam that has been through it, and how much of it is white. */
  color: string
  glint?: string
  white?: number
}

/** The wool on a sheet. */
function pelt(grow: Grow, place: Place, base: THREE.BufferGeometry, on: readonly [number, number, number], { apart, loose = false, lines, knots, way, ribbons, color, glint = '#000000', white = 0 }: Wool): THREE.Object3D {
  // On a weak device fewer of them, but not as few as of the hair: here each lock is seen, and what is between two.
  const roots = scatter(base, apart / grow.share ** 0.2, loose)
  const at = new Float32Array(roots.length * lines * knots * 3)
  const deep = new Float32Array(at.length / 3)
  const [p, e] = [vector(), 1e-3]
  let o = 0
  roots.forEach(([u, v], i) => {
    const [here, east, up] = [vector(), vector(), vector()]
    // At the very top all that go round are in one place.
    const w = Math.min(v, 0.985)
    place(u, w, here)
    place(u + e, w, east)
    place(u, w + e, up)
    east.sub(here).normalize()
    up.sub(here).normalize()
    const lock: Lock = { u, v: w, at: here, east, up, out: vector().crossVectors(east, up).normalize(), lot: (k) => own(i + 1, k) }
    for (let j = 0; j < lines; j++) {
      for (let k = 0; k < knots; k++, o++) {
        deep[o] = clamp(way(lock, j, k / (knots - 1), p), 0, 1)
        p.toArray(at, o * 3)
      }
    }
  })
  const hue = dye()
  hue.color.value.set(color)
  hue.glint.value.set(glint)
  hue.white.value = white
  // Just so much shut in that behind the hairs there is a body of it, and none of them is left out for being inside.
  const strands = grow.grow({ groom: { knots, at, deep, shut: new Float32Array(deep.length).fill(0.33) }, ribbons: { solid: true, on, early: 1, ...ribbons } }, hue)
  strands.mesh.userData.strands = strands
  return strands.mesh
}

interface Tall {
  /** So far off the skin where it begins, up to such a height, and so much higher in the middle. */
  off: number
  high: number
  top: number
  /** So much wider above than at its edge; and how deep it is folded from front to back. */
  flare: number
  crease?: number
}
/** Where the wall ends, and the top of it begins. */
const RIM = 0.62

/** A wall that stands off the head, and what closes it above. */
function tall(skull: Skull, edge: (z: number) => number, { off, high, top, flare, crease = 0 }: Tall): Place {
  const N = 144
  const feet = Array.from({ length: N }, (_, i) => {
    const around = (i / N - 0.5) * TURN
    return skull.over(around, skull.crossing(around, 1, edge), off, vector())
  })
  return (u, v, into) => {
    const i = (((u % 1) + 1) % 1) * N
    into.copy(feet[Math.floor(i) % N]!).lerp(feet[(Math.floor(i) + 1) % N]!, i % 1)
    const up = Math.min(1, v / RIM)
    const t = (Math.max(0, v - RIM) / (1 - RIM)) * (Math.PI / 2)
    const wide = (1 + (flare * Math.max(0, up) ** 1.2) / 9) * Math.max(0, Math.cos(t)) ** 0.75
    into.set(into.x * wide, lerp(into.y, high, up) + top * Math.sin(t), 1.3 + (into.z - 1.3) * wide)
    into.y -= crease * Math.exp(-((into.x / 1.6) ** 2)) * smoothstep(t, 0.4, 1.1)
    skull.clear(into, 0.8)
  }
}

/** The skin under the wool, of its colour, so that where it parts nothing shines through. */
const hide = (color: string, geometry: THREE.BufferGeometry): THREE.Group => {
  const plain = drawn(8, 8, (pen) => {
    pen.fillStyle = '#808080'
    pen.fillRect(0, 0, 8, 8)
  }, false)
  return made([geometry, felt({ color, bump: plain, deep: 0, rough: 1 })])
}

/** Astrakhan: the coat of a lamb a few days old, whose hair lies in rolls that wander side by side. */
export function karakul(skull: Skull, grow: Grow): Hat {
  const edge = (z: number) => 8.4 + (z - 9) * 0.12
  const place = tall(skull, edge, { off: 1, high: 14.4, top: 2.3, flare: -0.5, crease: 2 })
  const base = sheet(120, 48, place, true)
  const root = hide('#1d1c1b', base)
  /** From one roll to the next, centimetres. */
  const WIDE = 0.92
  /** Which roll a place is in, and how far over it: they are the bends of a field that is pushed about. */
  const field = ({ x, y, z }: THREE.Vector3) => (0.55 * y + 0.75 * x * 0.6 + 0.4 * z + 3.1 * hills(x * 0.24, y * 0.24, z * 0.24, 5) + 0.9 * hills(x * 0.6, y * 0.6, z * 0.6, 8)) / WIDE
  const [across, along, p] = [vector(), vector(), vector()]
  let [wide, r, from] = [0, 0, 0]
  root.add(
    pelt(grow, place, base, [0, 9, 1.3], {
      apart: 0.27,
      // Each goes from where it fell to the beginning of its roll.
      loose: true,
      lines: 1,
      knots: 10,
      way: ({ at, out, east, up, lot }, _, t, into) => {
        if (t === 0) {
          const E = 0.05
          const here = field(at)
          // Square to the roll, along the hat; and how long one is there.
          const [a, b] = [(field(p.copy(at).addScaledVector(east, E)) - here) / E, (field(p.copy(at).addScaledVector(up, E)) - here) / E]
          const steep = Math.max(0.25, Math.hypot(a, b))
          across.copy(east).multiplyScalar(a / steep).addScaledVector(up, b / steep)
          along.crossVectors(out, across)
          wide = clamp(1 / steep, 0.6, 1.5)
          from = (0.5 - (here - Math.floor(here))) * wide
          // A roll is here higher and there lower, and breaks off, and the next begins.
          r = 0.46 * wide * (0.55 + 0.5 * smoothstep(hills(at.x * 0.7, at.y * 0.7, at.z * 0.7, 11), -0.55, 0.35))
        }
        // Out of the valley before it, over it, and in under the next: every hair, wherever it was found, goes back to there first.
        const angle = -0.35 + t * 4.1
        const in1 = 1 - 0.3 * smoothstep(t, 0.75, 1)
        into.copy(at).addScaledVector(across, from - r * 1.05 * Math.cos(angle) * in1)
        into.addScaledVector(along, 0.5 * (lot(1) - 0.5) + 0.22 * Math.sin(angle * 1.3 + lot(2) * 6) * (0.4 + lot(3)))
        const high = r * 1.25 * Math.sin(angle) * in1 + 0.08 * (lot(4) - 0.3)
        into.addScaledVector(out, high)
        return 0.92 - 0.92 * smoothstep(high, 0.02, 0.5) + 0.35 * smoothstep(t, 0.72, 1)
      },
      ribbons: { children: 5, bends: 12, spread: 0.13, stray: 0.05, shine: 0.055, sheen: 0.008, width: 0.018 },
      color: '#2a2725',
      glint: '#1c1816',
      white: 0.3,
    }),
  )
  return { root, edge }
}

/** The big hats of the steppe, all locks: long and white, or shorter and black. */
function shaggy(skull: Skull, grow: Grow, o: { high: number; flare: number; long: number; apart: number; thick: number; turns: number; color: string; glint: string; hide: string }): Hat {
  const edge = (z: number) => 7.9 + (z - 9) * 0.1
  const shape: Tall = { off: 1.5, high: o.high, top: 2.6, flare: o.flare }
  const place = tall(skull, edge, shape)
  const base = sheet(96, 40, place, true)
  const root = hide(o.hide, base)
  // How far it is over the sheet from its edge to its rim, and from there to the middle.
  const [wall, lid] = [o.high - 8, 10]
  root.add(
    pelt(grow, place, base, [0, 8, 1.3], {
      apart: o.apart,
      lines: 7,
      knots: 13,
      way: ({ u, v, out, east, lot }, j, t, into) => {
        const top = (Math.max(0, v - RIM) / (1 - RIM)) * lid
        // It hangs over the rim, down the wall and past its edge: over the brow less far than over the ears.
        const past = 0.5 + 1.5 * Math.abs(Math.sin((u - 0.5) * Math.PI)) + 0.9 * lot(j + 9)
        const whole = Math.min(o.long * (0.75 + 0.5 * lot(1)) * (0.82 + 0.3 * lot(j + 30)), top + (Math.min(v, RIM) / RIM) * wall + past)
        const down = whole * t - top
        const left = (Math.min(v, RIM) / RIM) * wall - Math.max(0, down)
        place(u, down < 0 ? RIM + ((1 - RIM) * -down) / lid : Math.max(0, left / wall) * RIM, into)
        if (left < 0) into.y += left
        // All of a lock waves as one, and comes to a point; within it no hair is where the next is.
        const wind = lot(3) * TURN + (lot(2) < 0.5 ? -1 : 1) * t * o.turns * (0.7 + 0.6 * lot(5)) * TURN
        const wave = o.thick * (0.35 + 0.65 * Math.min(1, t * 2.5))
        const angle = j * 2.4 + lot(4) * 6 + 1.6 * t
        const r = o.thick * 1.35 * Math.sqrt((j + 0.5) / 7) * (1 - 0.5 * t ** 2) * (0.7 + 0.5 * lot(j + 50))
        const high = 0.12 + 0.8 * (1 - Math.exp(-6 * t)) + wave * Math.sin(wind) + r * Math.sin(angle)
        into.addScaledVector(east, wave * Math.cos(wind) + r * Math.cos(angle)).addScaledVector(out, Math.max(0.05, high))
        return 0.95 - 0.95 * smoothstep(high, 0, 0.75 + 1.7 * o.thick) + 0.2 * (1 - t) ** 3
      },
      ribbons: { children: 4, bends: 15, spread: 0.22, gather: 0.9, stray: 0.14, shine: 0.03, sheen: 0.01, width: 0.021 },
      color: o.color,
      glint: o.glint,
    }),
  )
  return { root, edge }
}
export const telpak = (skull: Skull, grow: Grow) => shaggy(skull, grow, { high: 15, flare: 1.4, long: 5, apart: 0.82, thick: 0.38, turns: 1.7, color: '#b3aa98', glint: '#4a4234', hide: '#7d7464' })
export const chugurma = (skull: Skull, grow: Grow) => shaggy(skull, grow, { high: 16, flare: 0.9, long: 3, apart: 0.78, thick: 0.27, turns: 1.6, color: '#0d0a09', glint: '#0c0806', hide: '#070605' })

/** Fur that is dense and stands up: a tuft of it, whose hairs lean the way `lie` says. */
const nap = (long: number, lie: (lock: Lock, into: THREE.Vector3) => THREE.Vector3): Wool['way'] => {
  const [way, p] = [vector(), vector()]
  return (lock, j, t, into) => {
    const { at, out, east, up, lot } = lock
    lie(lock, way)
    const far = long * (0.7 + 0.45 * lot(1)) * (0.8 + 0.25 * lot(j + 20))
    const [a, b] = [lot(j * 2 + 3) - 0.5, lot(j * 2 + 4) - 0.5]
    into.copy(at).addScaledVector(east, a * 0.5).addScaledVector(up, b * 0.5)
    // Out of the skin first, and then over.
    p.copy(out).multiplyScalar(0.75 * t * (1 - 0.35 * t)).addScaledVector(way, 0.8 * t * t).addScaledVector(east, 0.45 * a * t).addScaledVector(up, 0.45 * b * t)
    into.addScaledVector(p, far)
    return 0.95 * (1 - t) ** 0.8
  }
}

/** A fur hat with its ear flaps tied up over the crown. */
export function ushanka(skull: Skull, grow: Grow): Hat {
  const edge = (z: number) => 7.7 + (z - 9) * 0.05
  const [OFF, WALL] = [1.15, 0.86]
  const N = 144
  const feet = Array.from({ length: N }, (_, i) => {
    const around = (i / N - 0.5) * TURN
    return skull.over(around, skull.crossing(around, 1, edge), OFF, vector())
  })
  // Three pieces are turned up: one in front, and one on either side; between them it goes in.
  const seam = (around: number) => Math.exp(-(((Math.abs(around) - 0.92) / 0.06) ** 2)) + Math.exp(-(((Math.abs(around) - 2.42) / 0.06) ** 2))
  const place: Place = (u, v, into) => {
    const i = (((u % 1) + 1) % 1) * N
    const around = (u - 0.5) * TURN
    into.copy(feet[Math.floor(i) % N]!).lerp(feet[(Math.floor(i) + 1) % N]!, i % 1)
    const up = Math.min(1, v / WALL)
    const over = (Math.max(0, v - WALL) / (1 - WALL)) * (Math.PI / 2)
    const front = smoothstep(Math.cos(around), 0.45, 0.75)
    const wide = 1 + (0.55 + 0.35 * front) * up * 0.09 + 0.07 * Math.sin(up * Math.PI) - 0.1 * seam(around) * Math.sin(Math.PI * clamp(up, 0.12, 0.88)) - 0.13 * (1 - Math.cos(over))
    into.set(into.x * wide, lerp(into.y, 13.9 + 0.8 * front + 0.5 * Math.abs(Math.sin(around)), up) + 0.6 * Math.sin(over), 1.3 + (into.z - 1.3) * wide)
  }
  const base = sheet(144, 24, place, true)
  const root = hide('#1d150f', base)
  root.add(
    pelt(grow, place, base, [0, 9, 1.3], {
      apart: 0.52,
      lines: 4,
      knots: 6,
      way: nap(1.8, ({ up, out, east, v, lot, at }, into) => into.copy(up).multiplyScalar(0.9).addScaledVector(out, 0.3 + 0.5 * smoothstep(v, 0.75, 1)).addScaledVector(east, 0.7 * hills(at.x * 0.35, at.y * 0.35, at.z * 0.35, 9) + 0.3 * (lot(7) - 0.5))),
      ribbons: { children: 6, bends: 6, spread: 0.16, gather: 0.55, stray: 0.05, shine: 0.02, sheen: 0.004, width: 0.017 },
      color: '#35281d',
      glint: '#3a2817',
      white: 0.1,
    }),
  )
  // The crown, of leather: four pieces, sewn together over the middle.
  const rim = vector()
  const crown = sheet(144, 24, (u, v, into) => {
    place(u, 0.93, rim)
    const t = v ** 0.9
    into.set(rim.x * (1 - t) * 0.97, 0, 1.3 + (rim.z - 1.3) * (1 - t) * 0.97)
    into.y = lerp(rim.y - 1.4, 16.7, Math.sin((t * Math.PI) / 2) ** 0.75) + 0.12 * Math.abs(Math.sin((u - 0.5) * TURN * 2)) * Math.sin(Math.PI * t)
  }, true)
  const [W, H] = [1024, 256]
  const grain = (pen: CanvasRenderingContext2D) => {
    pen.fillStyle = '#808080'
    pen.fillRect(0, 0, W, H)
    // Leather is all small cushions, with creases between them.
    for (let i = 0; i < 9000; i++) {
      pen.fillStyle = i % 3 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.16)'
      pen.beginPath()
      pen.ellipse(own(i, 1) * W, own(i, 2) * H, 3 + 4 * own(i, 3), 2 + 2 * own(i, 4), own(i, 5) * 3, 0, TURN)
      pen.fill()
    }
    for (let k = 0; k < 4; k++) {
      const x = ((k + 0.5) / 4) * W
      pen.strokeStyle = '#303030'
      pen.lineWidth = 4
      pen.beginPath()
      line(pen, x, 0, x, H)
      pen.stroke()
      for (const s of [-1, 1]) stitches(pen, [[x + s * 10, 0], [x + s * 26, H]], 9, 3, '#c8c8c8')
    }
  }
  const leather = felt({ color: '#1f1712', bump: drawn(W, H, grain, false), deep: 0.9, rough: 0.5 })
  // And what the flaps are tied together with over it.
  const tape = felt({ color: '#17110d', bump: drawn(8, 8, (pen) => pen.fillRect(0, 0, 8, 8), false), deep: 0, rough: 0.8 })
  const cord = (points: [number, number, number][], wide = 0.42) => bar(new THREE.CatmullRomCurve3(points.map((p) => vector(...p))).getPoints(30), () => vector(0.02, 0.1, 1), () => [wide, 0.1])
  const Y = 16.9
  root.add(
    made(
      [crown, leather],
      ...[-1, 1].flatMap((s): [THREE.BufferGeometry, THREE.Material][] => [
        [cord([[s * 8.6, 15, 1.2], [s * 6, 16.3, 1.3], [s * 3, Y - 0.05, 1.3], [0, Y + 0.12, 1.3]]), tape],
        [cord([[0, Y + 0.15, 1.3], [s * 1.2, Y + 0.75, 1.75], [s * 2.5, Y + 0.45, 2.2], [s * 1.5, Y + 0.12, 1.75], [0, Y + 0.18, 1.35]]), tape],
        [cord([[0, Y + 0.2, 1.3], [s * 0.9, Y + 0.25, 2.3], [s * 1.7, Y - 0.1, 3.5]]), tape],
      ]),
    ),
  )
  return { root, edge }
}

/** A ball of wool ends. */
export function pompon(grow: Grow, at: THREE.Vector3, radius: number, look: Pick<Wool, 'color' | 'glint'> & { hide: string; yarn?: boolean }): THREE.Object3D {
  const core = 0.45 * radius
  const place: Place = (u, v, into) => {
    const [around, up] = [(u - 0.5) * TURN, (v - 0.5) * Math.PI]
    into.set(Math.sin(around) * Math.cos(up), Math.sin(up), Math.cos(around) * Math.cos(up)).multiplyScalar(core).add(at)
  }
  const base = sheet(24, 14, place, true)
  const root = hide(look.hide, base)
  root.add(
    pelt(grow, place, base, at.toArray(), {
      apart: 0.2,
      lines: 1,
      knots: 6,
      way: ({ out, at: from, east, up, lot }, _, t, into) => {
        const far = (radius - core) * (0.88 + 0.14 * lot(1))
        into.copy(from).addScaledVector(out, far * t).addScaledVector(east, 0.5 * (lot(2) - 0.5) * t * far + (look.yarn ? 0.05 : 0.14) * Math.sin(t * 9 + lot(3) * 6)).addScaledVector(up, 0.5 * (lot(4) - 0.5) * t * far + (look.yarn ? 0.05 : 0.14) * Math.cos(t * 8 + lot(5) * 6))
        return 0.9 * (1 - t) ** 1.2
      },
      ribbons: { children: look.yarn ? 7 : 12, bends: 7, spread: look.yarn ? 0.09 : 0.2, stray: 0.06, shine: 0.01, sheen: 0.006, width: 0.02 },
      color: look.color,
      glint: look.glint,
    }),
  )
  return root
}

/** White fur round an edge: a roll of it so high, between two heights over the skin. */
export function trim(skull: Skull, grow: Grow, foot: (around: number, height: number, up: number, into: THREE.Vector3) => void, high: number, look: Pick<Wool, 'color' | 'glint'> & { hide: string; long: number; on: readonly [number, number, number] }): THREE.Object3D {
  const place: Place = (u, v, into) => {
    const round = v * Math.PI
    foot((u - 0.5) * TURN, 0.5 + 0.95 * Math.sin(round), high * (0.5 - 0.5 * Math.cos(round)) - 0.35, into)
  }
  const base = sheet(120, 14, place, true)
  const root = hide(look.hide, base)
  const tuft = nap(look.long, ({ up, east, lot }, into) => into.copy(up).multiplyScalar(1.1 * (lot(5) - 0.5)).addScaledVector(east, 1.1 * (lot(6) - 0.5)))
  root.add(
    pelt(grow, place, base, look.on, {
      apart: 0.36,
      lines: 4,
      knots: 7,
      way: (lock, j, t, into) => {
        const { lot } = lock
        const much = tuft(lock, j, t, into)
        // It curls a little, every hair for itself.
        into.addScaledVector(lock.east, 0.13 * t * Math.sin(t * 7 + lot(j + 31) * 6)).addScaledVector(lock.up, 0.13 * t * Math.cos(t * 6 + lot(j + 37) * 6))
        skull.clear(into, 0.12)
        return much
      },
      ribbons: { children: 6, bends: 8, spread: 0.24, gather: 1.1, stray: 0.12, shine: 0.012, sheen: 0.008, width: 0.018 },
      color: look.color,
      glint: look.glint,
    }),
  )
  return root
}
