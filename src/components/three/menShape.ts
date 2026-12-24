import * as THREE from 'three'
import { AROUND, MIDDLE, Round, UPWARD } from './menMath'

/**
 * What the things worn on the head of `/men` are made with: how far out the
 * skull is in every direction, measured on the head itself, so that what is
 * cut for it fits it; and sheets and bars bent into shape.
 */

export class Skull extends Round {
  /** The place so high over the skin, that way. */
  over(around: number, up: number, height: number, into: THREE.Vector3): THREE.Vector3 {
    return toward(around, up, into).multiplyScalar(this.reach(around, up) + height).add(CENTRE)
  }

  /** How high a place is over the skin; in it, less than nothing. */
  high({ x, y, z }: THREE.Vector3): number {
    const [u, v, w] = [x - MIDDLE[0], y - MIDDLE[1], z - MIDDLE[2]]
    const far = Math.sqrt(u * u + v * v + w * w) || 1e-6
    return far - this.reach(Math.atan2(u, w), Math.asin(v / far))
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

/** The same as a picture, for the card to ask how far out the skull is. */
export function reachMap(far: Float32Array): THREE.DataTexture {
  const map = new THREE.DataTexture(Uint16Array.from(far, (v) => THREE.DataUtils.toHalfFloat(v)), AROUND, UPWARD + 1, THREE.RedFormat, THREE.HalfFloatType)
  map.minFilter = map.magFilter = THREE.LinearFilter
  map.wrapS = THREE.RepeatWrapping
  map.needsUpdate = true
  return map
}
