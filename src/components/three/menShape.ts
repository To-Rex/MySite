import * as THREE from 'three'
import type { HeadFile, Vec } from './menFigure'

/**
 * What the things worn on the head of `/men` are made with: how far out the
 * skull is in every direction, measured on the head itself, so that what is
 * cut for it fits it; and sheets and bars bent into shape.
 */

/** Everything on the head is told as a direction from here and a height over the skin. */
export const MIDDLE: Vec = [0, 4.5, 1.6]
const AROUND = 72
const UPWARD = 36

export class Skull {
  private far: Float32Array

  constructor(file: HeadFile) {
    const sum = new Float32Array(AROUND * (UPWARD + 1))
    const count = new Float32Array(sum.length)
    for (const name of ['headPosition', 'hairRoot'] as const) {
      const table = file.part(name)
      for (let i = 0; i < table.length; i += 3) {
        const x = file.low[0] + (table[i]! / 65535) * file.span - MIDDLE[0]
        const y = file.low[1] + (table[i + 1]! / 65535) * file.span - MIDDLE[1]
        const z = file.low[2] + (table[i + 2]! / 65535) * file.span - MIDDLE[2]
        // The ears stand out of a skull, and are not of it.
        if (Math.abs(x) > 7.9 && y < 2.8) continue
        const size = Math.hypot(x, y, z)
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
    const x = THREE.MathUtils.euclideanModulo(around / (Math.PI * 2) + 0.5, 1) * AROUND
    const y = THREE.MathUtils.clamp(up / Math.PI + 0.5, 0, 1) * UPWARD
    const i = Math.min(AROUND - 1, Math.floor(x))
    const j = Math.min(UPWARD - 1, Math.floor(y))
    const at = (a: number, b: number) => this.far[b * AROUND + (a % AROUND)]!
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(at(i, j), at(i + 1, j), x - i), THREE.MathUtils.lerp(at(i, j + 1), at(i + 1, j + 1), x - i), y - j)
  }

  /** The place so high over the skin, that way. */
  over(around: number, up: number, height: number, into: THREE.Vector3): THREE.Vector3 {
    return toward(around, up, into).multiplyScalar(this.reach(around, up) + height).add(CENTRE)
  }

  /** Moves a place out until it is at least so high over the skin. */
  clear(place: THREE.Vector3, height: number): THREE.Vector3 {
    place.sub(CENTRE)
    const far = place.length() || 1
    const least = this.reach(Math.atan2(place.x, place.z), Math.asin(place.y / far)) + height
    return place.multiplyScalar(Math.max(1, least / far)).add(CENTRE)
  }

  /** How far up a cut through the head crosses the skin on that side: `edge` says how high it is at each depth. */
  crossing(around: number, height: number, edge: (z: number) => number): number {
    let [low, high] = [-0.9, 1.4]
    const p = new THREE.Vector3()
    for (let i = 0; i < 18; i++) {
      const middle = (low + high) / 2
      this.over(around, middle, height, p)
      if (p.y < edge(p.z)) low = middle
      else high = middle
    }
    return low
  }
}

const CENTRE = new THREE.Vector3(...MIDDLE)

/** Blurs a grid over all directions so many times: near the poles its cells are narrow, and more of them are as far. */
function spread(grid: Float32Array, times: number): Float32Array {
  let from = grid.slice()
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

/** The direction so far round, from straight ahead to the person's left, and so far up. */
export const toward = (around: number, up: number, into: THREE.Vector3): THREE.Vector3 =>
  into.set(Math.sin(around) * Math.cos(up), Math.sin(up), Math.cos(around) * Math.cos(up))

/** A sheet of `across` by `along` squares, each corner put where `at` says. `round`: its two sides are one. */
export function sheet(across: number, along: number, at: (u: number, v: number, into: THREE.Vector3) => void, round = false): THREE.BufferGeometry {
  const place = new Float32Array((across + 1) * (along + 1) * 3)
  const uv = new Float32Array((across + 1) * (along + 1) * 2)
  const index: number[] = []
  const p = new THREE.Vector3()
  for (let j = 0, o = 0; j <= along; j++) {
    for (let i = 0; i <= across; i++, o++) {
      at(i / across, j / along, p)
      p.toArray(place, o * 3)
      uv.set([i / across, j / along], o * 2)
      if (i < across && j < along) index.push(o, o + 1, o + across + 1, o + across + 1, o + 1, o + across + 2)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(place, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.setIndex(index)
  smooth(geometry, round ? across : 0)
  return geometry
}

/** Its normals, and one light on both sides of a seam. */
export function smooth(geometry: THREE.BufferGeometry, seam = 0): void {
  geometry.computeVertexNormals()
  if (!seam) return
  const normal = geometry.attributes.normal as THREE.BufferAttribute
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()]
  for (let i = 0; i < normal.count; i += seam + 1) {
    a.fromBufferAttribute(normal, i).add(b.fromBufferAttribute(normal, i + seam)).normalize()
    normal.setXYZ(i, a.x, a.y, a.z)
    normal.setXYZ(i + seam, a.x, a.y, a.z)
  }
}

/** A bar with rounded edges along a line: `size` is how wide it is across `flat` and how thick the other way. */
export function bar(line: THREE.Vector3[], flat: (i: number) => THREE.Vector3, size: (i: number) => [number, number], closed = false): THREE.BufferGeometry {
  const SIDES = 12
  const count = line.length
  const along = new THREE.Vector3()
  const wide = new THREE.Vector3()
  const thick = new THREE.Vector3()
  const geometry = sheet(SIDES, closed ? count : count - 1, (u, v, into) => {
    const i = Math.round(v * (closed ? count : count - 1)) % count
    const before = line[closed ? (i + count - 1) % count : Math.max(0, i - 1)]!
    const after = line[closed ? (i + 1) % count : Math.min(count - 1, i + 1)]!
    along.subVectors(after, before).normalize()
    wide.copy(flat(i)).addScaledVector(along, -flat(i).dot(along)).normalize()
    thick.crossVectors(along, wide)
    const [w, t] = size(i)
    const angle = u * Math.PI * 2
    // Between a circle and a square.
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const out = (Math.abs(c) ** 4 + Math.abs(s) ** 4) ** -0.25
    into.copy(line[i]!).addScaledVector(wide, (c * out * w) / 2).addScaledVector(thick, (s * out * t) / 2)
  }, true)
  return geometry
}

/** A picture drawn here. */
export function drawn(width: number, height: number, draw: (pen: CanvasRenderingContext2D) => void, colour: boolean): THREE.Texture {
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  draw(canvas.getContext('2d')!)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}
