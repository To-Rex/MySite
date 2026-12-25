import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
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

/** Every place there is of a thing, in the thing's own space: its corners, and the points of the hairs that grow on it. */
export function places(object: THREE.Object3D, tell: (place: THREE.Vector3) => void): void {
  const p = new THREE.Vector3()
  object.updateMatrixWorld(true)
  const back = object.matrixWorld.clone().invert()
  object.traverse((it) => {
    const { geometry } = it as THREE.Mesh
    const hairs = (it.userData.strands as { groom: { at: Float32Array } } | undefined)?.groom.at
    // Of a hair the geometry says no more than that it is a strip.
    if (!geometry || (geometry instanceof THREE.InstancedBufferGeometry && !hairs)) return
    const at = hairs ? new THREE.BufferAttribute(hairs, 3) : geometry.attributes.position!
    for (let i = 0; i < at.count; i++) tell(p.fromBufferAttribute(at, i).applyMatrix4(it.matrixWorld).applyMatrix4(back))
  })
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

/** How far a place is out of a closed line; in it, less than nothing. */
export function outside(line: readonly (readonly [number, number])[]): (x: number, y: number) => number {
  // Thousands of places are asked about, each against all of the line: no table is made in there.
  const flat = Float64Array.from(line.flat())
  const n = flat.length
  return (x, y) => {
    let near = Infinity
    let inside = false
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
      const ax = flat[i]!
      const ay = flat[i + 1]!
      const by = flat[j + 1]!
      const ux = flat[j]! - ax
      const uy = by - ay
      let t = ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1)
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const dx = x - ax - ux * t
      const dy = y - ay - uy * t
      const far = dx * dx + dy * dy
      if (far < near) near = far
      if (ay > y !== by > y && x < (ux * (y - ay)) / uy + ax) inside = !inside
    }
    return inside ? -Math.sqrt(near) : Math.sqrt(near)
  }
}

type Flat = readonly [x: number, y: number]

/**
 * Something stiff, cut out of a sheet along a line and with holes in it: so thick, its edges round, and bent so that
 * the middle of it is where `at` says. Where it is broad it has corners every `step` across it, to be bent at; or
 * else none but along its edges.
 */
export function cutOut(outer: readonly Flat[], holes: readonly (readonly Flat[])[], thick: number, at: (x: number, y: number) => number, { round = Math.min(0.11, thick / 3), step = 0 } = {}): THREE.BufferGeometry {
  const BEVEL = 4
  const rows = 2 * (BEVEL + 1)
  const place: number[] = []
  const index: number[] = []
  /** Corners on its two flat sides, each with where it is told that it faces. */
  const facing: [i: number, x: number, y: number, z: number][] = []
  const area = (ring: readonly Flat[]) => ring.reduce((sum, [x, y], i) => sum + x * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * y, 0)
  /** The two corners there, before and behind, are told exactly how it is bent: or the light on it would show how it is cut into triangles. */
  const face = (front: number, behind: number, dx: number, dy: number) => {
    const long = Math.hypot(dx, dy, 1)
    facing.push([front, -dx / long, -dy / long, 1 / long], [behind, dx / long, dy / long, -1 / long])
  }
  const E = 0.02
  const inner = [outer, ...holes].map((given, which) => {
    // It is on the left of whoever goes along an edge of it.
    const ring = area(given) > 0 === (which === 0) ? given : [...given].reverse()
    const [from, n] = [place.length / 3, ring.length]
    const line: Flat[] = []
    const brink: Flat[] = []
    ring.forEach(([x, y], i) => {
      const [a, b] = [ring[(i + n - 1) % n]!, ring[(i + 1) % n]!]
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const [nx, ny] = [(b[1] - a[1]) / long, (a[0] - b[0]) / long]
      for (let k = 0; k < rows; k++) {
        const angle = ((k <= BEVEL ? k : k - 1) / (2 * BEVEL)) * Math.PI
        const off = round * (Math.sin(angle) - 1)
        const [px, py] = [x + nx * off, y + ny * off]
        place.push(px, py, at(px, py) + (k <= BEVEL ? 1 : -1) * (thick / 2 - round) + round * Math.cos(angle))
        if (k) continue
        line.push([px, py])
        // The flat of it begins a little within its round edge, so that nothing is seen between them.
        brink.push([px + nx * 0.02, py + ny * 0.02])
        face(from + i * rows, from + i * rows + rows - 1, (at(px + E, py) - at(px - E, py)) / 2 / E, (at(px, py + E) - at(px, py - E)) / 2 / E)
      }
      const [o, next] = [from + i * rows, from + ((i + 1) % n) * rows]
      for (let k = 0; k < rows - 1; k++) index.push(o + k, o + k + 1, next + k, next + k, o + k + 1, next + k + 1)
    })
    return { line, brink, from }
  })
  if (step) {
    const lines = inner.map(({ brink }) => brink)
    const [xs, ys] = [lines[0]!.map(([x]) => x), lines[0]!.map(([, y]) => y)]
    const [x0, y0] = [Math.min(...xs) - step / 2, Math.min(...ys) - step / 2]
    const row = Math.ceil((Math.max(...xs) - x0) / step) + 2
    const high = Math.ceil((Math.max(...ys) - y0) / step) + 1
    /** Where a line across at that height, or one down at that place, goes in and out. */
    const cuts = (c: 0 | 1, v: number) =>
      lines.flatMap((line) => line.flatMap((a, i) => {
        const b = line[(i + 1) % line.length]!
        return a[c] > v !== b[c] > v ? [a[1 - c]! + ((v - a[c]) / (b[c] - a[c])) * (b[1 - c]! - a[1 - c]!)] : []
      })).sort((a, b) => a - b)
    const within = new Uint8Array(row * (high + 1))
    const [through, down] = [new Float32Array(within.length).fill(NaN), new Float32Array(within.length).fill(NaN)]
    for (let j = 0; j <= high; j++) {
      const at = cuts(1, y0 + j * step)
      for (let k = 0, passed = 0; k < row; k++) {
        while (passed < at.length && at[passed]! < x0 + k * step) passed++
        within[j * row + k] = passed % 2
      }
      for (const x of at) through[j * row + Math.floor((x - x0) / step)] = x
    }
    for (let k = 0; k < row; k++) for (const y of cuts(0, x0 + k * step)) down[Math.floor((y - y0) / step) * row + k] = y
    const deep = new Float32Array(within.length).fill(NaN)
    const far = (i: number) => (Number.isNaN(deep[i]!) ? (deep[i] = at(x0 + (i % row) * step, y0 + Math.floor(i / row) * step)) : deep[i]!)
    const known = new Map<number, number>()
    const corner = (key: number, x: number, y: number, z: number, dx: number, dy: number): number => {
      const i = place.length / 3
      place.push(x, y, z + thick / 2, x, y, z - thick / 2)
      face(i, i + 1, dx, dy)
      known.set(key, i)
      return i
    }
    const whole = (i: number) => known.get(i * 3) ?? corner(i * 3, x0 + (i % row) * step, y0 + Math.floor(i / row) * step, far(i), (far(i + 1) - far(i - 1)) / 2 / step, (far(i + row) - far(i - row)) / 2 / step)
    const crossing = (a: number, b: number) => {
      const i = Math.min(a, b)
      const across = Math.abs(a - b) === 1
      const key = i * 3 + (across ? 1 : 2)
      const had = known.get(key)
      if (had !== undefined) return had
      const found = (across ? through : down)[i]!
      const x = across ? (Number.isNaN(found) ? x0 + ((i % row) + 0.5) * step : found) : x0 + (i % row) * step
      const y = across ? y0 + Math.floor(i / row) * step : Number.isNaN(found) ? y0 + (Math.floor(i / row) + 0.5) * step : found
      return corner(key, x, y, at(x, y), (at(x + E, y) - at(x - E, y)) / 2 / E, (at(x, y + E) - at(x, y - E)) / 2 / E)
    }
    for (let j = 0; j < high; j++) {
      for (let k = 0; k < row - 1; k++) {
        const i = j * row + k
        const ring = [i, i + 1, i + 1 + row, i + row]
        const piece = ring.flatMap((a, m) => {
          const b = ring[(m + 1) % 4]!
          return [...(within[a] ? [whole(a)] : []), ...(within[a] !== within[b] ? [crossing(a, b)] : [])]
        })
        for (let m = 1; m < piece.length - 1; m++) index.push(piece[0]!, piece[m]!, piece[m + 1]!, piece[0]! + 1, piece[m + 1]! + 1, piece[m]! + 1)
      }
    }
  } else {
    const corners = inner.flatMap(({ line, from }) => line.map((_, i) => from + i * rows))
    const [whole, ...open] = inner.map(({ line }) => line.map(([x, y]) => new THREE.Vector2(x, y)))
    for (const three of THREE.ShapeUtils.triangulateShape(whole!, open)) {
      const [a, b, c] = three.map((i) => corners[i]!) as [number, number, number]
      const turned = (place[b * 3]! - place[a * 3]!) * (place[c * 3 + 1]! - place[a * 3 + 1]!) - (place[c * 3]! - place[a * 3]!) * (place[b * 3 + 1]! - place[a * 3 + 1]!) < 0
      index.push(...(turned ? [a, c, b] : [a, b, c]))
      const back = rows - 1
      index.push(...(turned ? [a + back, b + back, c + back] : [a + back, c + back, b + back]))
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3))
  geometry.setIndex(index)
  smooth(geometry)
  const normal = geometry.attributes.normal as THREE.BufferAttribute
  for (const [i, x, y, z] of facing) normal.setXYZ(i, x, y, z)
  return pictured(geometry)
}

/** Where the middle of a picture is, and how large: centimetres. */
export type Picture = readonly [x: number, y: number, wide: number, high: number]
/** Has a picture laid over it, from in front; or from the side, and then the first is how far forward its middle is. */
export function pictured(geometry: THREE.BufferGeometry, [cx, cy, wide, high]: Picture = [3.5, 3.5, 7, 7], side = false): THREE.BufferGeometry {
  const at = geometry.attributes.position as THREE.BufferAttribute
  const uv = new Float32Array(at.count * 2)
  for (let i = 0; i < at.count; i++) uv.set([((side ? at.getZ(i) : at.getX(i)) - cx) / wide + 0.5, (at.getY(i) - cy) / high + 0.5], i * 2)
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return geometry
}

/** What is put together out of many pieces: all that are of one stuff are drawn as one. */
export class Made {
  readonly root = new THREE.Group()
  private readonly pieces = new Map<THREE.Material, THREE.BufferGeometry[]>()

  add(material: THREE.Material, geometry: THREE.BufferGeometry, { casts = true, order = 0 } = {}): this {
    const same = this.pieces.get(material)
    if (same) same.push(geometry)
    else {
      this.pieces.set(material, [geometry])
      const mesh = new THREE.Mesh(geometry, material)
      mesh.castShadow = casts
      mesh.receiveShadow = true
      mesh.renderOrder = order
      this.root.add(mesh)
    }
    return this
  }

  done(): THREE.Group {
    for (const it of this.root.children as THREE.Mesh[]) {
      const all = this.pieces.get(it.material as THREE.Material)
      if (!all || all.length < 2) continue
      it.geometry = mergeGeometries(all)
      for (const one of all) one.dispose()
    }
    return this.root
  }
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
