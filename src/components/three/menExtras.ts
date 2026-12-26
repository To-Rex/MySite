import * as THREE from 'three'
import { armShade, alive } from './menMove'
import { TURN } from './menFelt'
import { own } from './menMath'
import { scarf } from './menScarf'
import { bar, drawn, Made, sheet } from './menShape'
import type { Neck } from './menWear'

/**
 * What the person of `/men` has on besides: a scarf, a chain, headphones round
 * the neck, and phones in the ears. What is at the neck lies on whatever is
 * worn there, and is laid anew for every outfit.
 */

export type Extra = 'scarf' | 'chain' | 'buds' | 'necked'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const { abs, cos, max, min, sin, PI } = Math
const vector = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** How far apart the corners are kept that are asked, and from how far one is asked. */
const [APART, NEAR] = [0.8, 2]
/** No place on a cloth is farther from all its corners. */
const EDGE = 1
/** The room there can be anything to lie on: shoulders, chest and neck. */
const [WIDE, LOW, HIGH, DEEP] = [16, -48, -4, 18]
const [NX, NY, NZ] = [(2 * WIDE) / NEAR, (HIGH - LOW) / NEAR, (2 * DEEP) / NEAR]
/** What is lower of the skin is neck, and what is higher is jaw. */
const NECK = (z: number) => -5.5 - 0.8 * max(0, z + 2)
const cellX = (x: number) => clamp(Math.floor((x + WIDE) / NEAR), 0, NX - 1)
const cellY = (y: number) => clamp(Math.floor((y - LOW) / NEAR), 0, NY - 1)
const cellZ = (z: number) => clamp(Math.floor((z + DEEP) / NEAR), 0, NZ - 1)

/** The neck and the shoulders, known by nothing but corners in no order: how far a place is off them, and which way out is. */
export class Under {
  /** Out, where it was asked last. */
  readonly out = vector(0, 0, 1)
  /** Six numbers to a corner: where it is, and how it faces. */
  private readonly at: Float32Array
  /** Where among them each cube of the room begins. */
  private readonly from = new Int32Array(NX * NY * NZ + 1)
  /** How low the jaw comes over each square centimetre, when it is wide open. */
  private readonly jaw = new Float32Array(24 * 24).fill(9)

  constructor(rest: Float32Array, cloth: Float32Array) {
    // Of all the corners in one small cube the outermost: there may be a lining under it.
    const kept = new Map<number, number>()
    const all = new Float32Array(rest.length + cloth.length)
    all.set(rest)
    all.set(cloth, rest.length)
    const far = (i: number) => Math.hypot(all[i]!, all[i + 2]! + 1.5) + 0.6 * all[i + 1]!
    for (let i = 0; i < all.length; i += 3) {
      const [x, y, z] = [all[i]!, all[i + 1]!, all[i + 2]!]
      const skin = i < rest.length
      if (skin && y > NECK(z)) {
        // It turns about a place before the ears: the farther forward, the lower it goes.
        if (z > -2 && y < 0) for (let a = Math.floor(x + 11); a <= x + 13; a++) for (let b = Math.floor(z + 1); b <= z + 3; b++) if (a >= 0 && a < 24) this.jaw[b * 24 + a] = min(this.jaw[b * 24 + a]!, y - 0.25 - 0.16 * max(0, z))
        continue
      }
      if (abs(x) > 14 || y < LOW + 1 || y > HIGH - 0.1 || (z < -3 && y < -24)) continue
      const key = (Math.floor((x + WIDE) / APART) * 64 + Math.floor((y - LOW) / APART)) * 64 + Math.floor((z + DEEP) / APART)
      const had = kept.get(key)
      if (had === undefined || far(i) > far(had)) kept.set(key, i)
    }
    const { from } = this
    const cell = (i: number) => (cellX(all[i]!) * NY + cellY(all[i + 1]!)) * NZ + cellZ(all[i + 2]!)
    for (const i of kept.values()) from[cell(i) + 1]!++
    for (let i = 1; i < from.length; i++) from[i]! += from[i - 1]!
    const next = from.slice()
    const at = (this.at = new Float32Array(kept.size * 6))
    for (const i of kept.values()) at.set(all.subarray(i, i + 3), next[cell(i)]!++ * 6)
    for (let i = 0; i < at.length; i += 6) this.face(at[i]!, at[i + 1]!, at[i + 2]!).toArray(at, i + 3)
  }

  /** It faces as the corners round it lie, and away from the spine. */
  private face(x: number, y: number, z: number): THREE.Vector3 {
    const { at, from, out } = this
    let n = 0, sx = 0, sy = 0, sz = 0, xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0 // prettier-ignore
    const [z0, z1] = [cellZ(z - NEAR), cellZ(z + NEAR)]
    for (let i = cellX(x - NEAR); i <= cellX(x + NEAR); i++) {
      for (let j = cellY(y - NEAR); j <= cellY(y + NEAR); j++) {
        const row = (i * NY + j) * NZ
        for (let k = from[row + z0]! * 6; k < from[row + z1 + 1]! * 6; k += 6) {
          const a = at[k]! - x
          const b = at[k + 1]! - y
          const c = at[k + 2]! - z
          const w = 1 - (a * a + b * b + c * c) / 3.2
          if (w <= 0) continue
          n += w
          sx += w * a
          sy += w * b
          sz += w * c
          xx += w * a * a
          xy += w * a * b
          xz += w * a * c
          yy += w * b * b
          yz += w * b * c
          zz += w * c * c
        }
      }
    }
    xx -= (sx * sx) / n
    xy -= (sx * sy) / n
    xz -= (sx * sz) / n
    yy -= (sy * sy) / n
    yz -= (sy * sz) / n
    zz -= (sz * sz) / n
    const [dx, dy, dz] = [yy * zz - yz * yz, xx * zz - xz * xz, xx * yy - xy * xy]
    if (dx >= dy && dx >= dz) out.set(dx, xz * yz - xy * zz, xy * yz - xz * yy)
    else if (dy >= dz) out.set(xz * yz - xy * zz, dy, xy * xz - yz * xx)
    else out.set(xy * yz - xz * yy, xy * xz - yz * xx, dz)
    if (out.lengthSq() < 1e-12) out.set(x, 0, z + 1.5)
    if (out.x * x + out.y * (y < -10 ? 4 : 0) + out.z * (z + 1.5) < 0) out.negate()
    return out.normalize()
  }

  /** How far off a place is; in it, less than nothing; nothing near, a hundred. */
  off({ x, y, z }: THREE.Vector3): number {
    const { at, from, out } = this
    let sum = 0, high = 0, nx = 0, ny = 0, nz = 0, least = 4 // prettier-ignore
    const [z0, z1] = [cellZ(z - NEAR), cellZ(z + NEAR)]
    for (let i = cellX(x - NEAR); i <= cellX(x + NEAR); i++) {
      for (let j = cellY(y - NEAR); j <= cellY(y + NEAR); j++) {
        const row = (i * NY + j) * NZ
        for (let k = from[row + z0]! * 6; k < from[row + z1 + 1]! * 6; k += 6) {
          const a = x - at[k]!
          const b = y - at[k + 1]!
          const c = z - at[k + 2]!
          const far = a * a + b * b + c * c
          const near = 1 - far / (NEAR * NEAR)
          if (near <= 0) continue
          if (far < least) least = far
          const h = a * at[k + 3]! + b * at[k + 4]! + c * at[k + 5]!
          // Of two cloths the upper one counts.
          const much = near ** 8 * Math.exp(-2.5 * h)
          sum += much
          high += much * h
          nx += much * at[k + 3]!
          ny += much * at[k + 4]!
          nz += much * at[k + 5]!
        }
      }
    }
    if (!sum) return 100
    out.set(nx, ny, nz).normalize()
    // Beyond an edge there is nothing, as a collar ends: or it would go on in the air as it lies.
    return max(high / sum, Math.sqrt(least) - EDGE)
  }

  /** So high something may be there that is under the chin. */
  below(x: number, z: number): number {
    const [u, v] = [clamp(x + 12, 0, 22.99), clamp(z + 2, 0, 22.99)]
    const [i, j] = [Math.floor(u), Math.floor(v)]
    const at = (a: number, b: number) => this.jaw[b * 24 + a]!
    return z < -2 ? 9 : lerp(lerp(at(i, j), at(i + 1, j), u - i), lerp(at(i, j + 1), at(i + 1, j + 1), u - i), v - j)
  }

  /** Moves a place out until it is at least so high over them; and rather that way, if that is said. */
  clear(place: THREE.Vector3, height: number, rather?: THREE.Vector3): THREE.Vector3 {
    for (let i = 0; i < 3; i++) {
      const off = this.off(place)
      if (off >= height - 0.01) break
      if (!rather) place.addScaledVector(this.out, height - off)
      else {
        const by = (height - off) / (1 + max(0, this.out.dot(rather)))
        place.addScaledVector(this.out, by).addScaledVector(rather, by)
      }
    }
    return place
  }

  /** Lets a place down that way until it is so high over them, or has gone so far. */
  drop(place: THREE.Vector3, way: THREE.Vector3, height: number, far = 30): THREE.Vector3 {
    while (far > 0) {
      const more = min(1.5, this.off(place) - height, far)
      if (more < 0.02) break
      place.addScaledVector(way, more)
      far -= more
    }
    return place
  }
}

/** Has a stuff go along as the clothes under it do: with the breath, a raised shoulder, and of the head no more than a collar has. */
export function worn<M extends THREE.MeshPhysicalMaterial>(material: M, name: string): M {
  return alive(material, name, false, true)
}

/** What `worn` asks of each corner is how far along an arm it is: none of these is on one. */
function lying(root: THREE.Group): THREE.Group {
  for (const mesh of root.children as THREE.Mesh[]) {
    const { count } = mesh.geometry.attributes.position!
    mesh.geometry.setAttribute('arm', new THREE.BufferAttribute(new Uint8Array(count * 2), 2, true))
    mesh.geometry.setAttribute('slope', new THREE.BufferAttribute(new Uint8Array(count * 3), 3, true))
    mesh.customDepthMaterial = armShade()
  }
  return root
}

/** Wire bent into the link of a curb chain, to the middle of the wire: half as long and half as wide; the wire; how far each end is twisted; and where it is ground flat. */
const LINK = { long: 0.42, broad: 0.27, wire: 0.095, twist: 0.8, flat: 0.17 }
/** From one to the next, held taut: the wire of each lies in the bend of the other. */
const PITCH = 2 * (LINK.long - LINK.wire) - 0.03

/** A curb chain: every link twisted, so that it takes hold of the next and all of them lie flat. */
function chain(under: Under, over: Under, hem: number): THREE.Group {
  const HEIGHT = LINK.flat + 0.05
  // Over the shoulders and to the middle of the chest, about as it will hang; and then let go of.
  const COUNT = 34
  const line = Array.from({ length: COUNT }, (_, i) => {
    const angle = ((i + 0.5) / COUNT - 0.5) * TURN
    const front = (1 + cos(angle)) / 2
    const way = inwards(angle)
    return under.drop(vector(5 * sin(angle), lerp(-10.5, hem + 0.5, front ** 1.5), 6 * cos(angle) - 1.5).addScaledVector(way, -12), way, HEIGHT)
  })
  // It is held off to where it came from, and so does not get under a collar.
  const outward = line.map((_, i) => inwards(((i + 0.5) / COUNT - 0.5) * TURN).negate())
  const way = vector(0, 0, 0)
  let step = lengthOf(line) / COUNT
  const STEPS = 160
  for (let time = 0; time < STEPS; time++) {
    let low = 0
    for (const p of line) {
      p.y -= 0.1 * (1 - time / STEPS)
      low = min(low, p.y)
    }
    // Let out, or taken in, until it hangs as low as it should.
    step += 0.003 * (low - hem)
    for (let turn = 0; turn < 10; turn++) {
      for (let k = 0; k < COUNT; k++) {
        const i = turn % 2 ? COUNT - 1 - k : k
        const [a, b] = [line[i]!, line[(i + 1) % COUNT]!]
        const long = way.subVectors(b, a).length()
        way.multiplyScalar((long - step) / long / 2)
        a.add(way)
        b.sub(way)
      }
    }
    line.forEach((p, i) => under.clear(p, HEIGHT, outward[i]))
  }
  const spaced = (points: THREE.Vector3[], apart: number) => {
    const curve = new THREE.CatmullRomCurve3(points, true, 'centripetal')
    curve.arcLengthDivisions = 400
    return curve.getSpacedPoints(Math.round(curve.getLength() / apart)).slice(1)
  }
  // Between those it bends as wire does, and no more.
  const fine = spaced(line, 0.8)
  for (let time = 0; time < 4; time++) {
    fine.forEach((p, i) => p.multiplyScalar(2).add(fine.at(i - 1)!).add(fine[(i + 1) % fine.length]!).multiplyScalar(0.25))
    for (const p of fine) under.clear(p, HEIGHT)
  }
  // What is under a lapel, or in a jacket with nothing beneath it, is not seen, nor made.
  const each = spaced(fine, PITCH)
  const hidden = each.map((p) => over !== under && (under.off(p) > 3 || over.off(p) < under.off(p) - 0.1))
  const ups = each.map((p) => (under.off(p), under.out.clone()))
  return new Made().add(worn(new THREE.MeshPhysicalMaterial({ color: '#c3c6cb', roughness: 0.2, metalness: 1, envMapIntensity: 1.15 }), 'chain'), links(each, ups, hidden)).done()
}
const inwards = (angle: number) => vector(-sin(angle), -0.25 - abs(sin(angle)), -cos(angle)).normalize()
const lengthOf = (line: THREE.Vector3[]) => line.reduce((sum, p, i) => sum + p.distanceTo(line[(i + 1) % line.length]!), 0)

function links(line: THREE.Vector3[], ups: THREE.Vector3[], hidden: boolean[]): THREE.BufferGeometry {
  const { long, broad, wire, twist, flat } = LINK
  // One link, lying along x with z up; and as much larger as they are farther apart.
  const size = lengthOf(line) / line.length / PITCH
  const middle = (angle: number) => {
    const [c, s] = [cos(angle), sin(angle)]
    const far = (abs(c) ** 2.6 + abs(s) ** 2.6) ** (-1 / 2.6)
    const [x, y] = [c * far, s * far * broad]
    return vector(x * long, y * cos(twist * x), y * sin(twist * x))
  }
  const [along, wide, up] = [vector(0, 0, 0), vector(0, 0, 0), vector(0, 0, 0)]
  const one = sheet(8, 16, (u, v, into) => {
    const angle = v * TURN
    const p = middle(angle)
    along.subVectors(middle(angle + 0.02), middle(angle - 0.02)).normalize()
    wide.copy(p).addScaledVector(along, -p.dot(along)).normalize()
    up.crossVectors(along, wide)
    into.copy(p).addScaledVector(wide, cos(u * TURN) * wire).addScaledVector(up, sin(u * TURN) * wire)
  }, true)
  const [at, facing] = [one.attributes.position!.array, one.attributes.normal!.array]
  // Ground flat above and below.
  for (let i = 0; i < at.length; i += 3) {
    if (abs(at[i + 2]!) < flat) continue
    at[i + 2] = clamp(at[i + 2]!, -flat, flat)
    facing.set([0, 0, Math.sign(at[i + 2]!)], i)
  }
  const [n, each] = [at.length / 3, one.index!.count]
  const place = new Float32Array(line.length * at.length)
  const normal = new Float32Array(place.length)
  const index = new Uint32Array(line.length * each)
  const frame = new THREE.Matrix4()
  const p = vector(0, 0, 0)
  line.forEach((middle, i) => {
    if (hidden[i]) return
    const [a, b] = [line.at(i - 1)!, line[(i + 1) % line.length]!]
    along.subVectors(b, a).normalize()
    up.copy(ups[i]!).multiplyScalar(2).add(ups.at(i - 1)!).add(ups[(i + 1) % line.length]!)
    up.addScaledVector(along, -up.dot(along)).normalize()
    frame.makeBasis(along, wide.crossVectors(up, along), up)
    for (let k = 0; k < n; k++) {
      p.fromArray(at, k * 3).multiplyScalar(size).applyMatrix4(frame).add(middle).toArray(place, (i * n + k) * 3)
      p.fromArray(facing, k * 3).applyMatrix4(frame).toArray(normal, (i * n + k) * 3)
    }
    for (let k = 0; k < each; k++) index[i * each + k] = one.index!.getX(k) + i * n
  })
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(place, 3)).setAttribute('normal', new THREE.BufferAttribute(normal, 3)).setIndex(new THREE.BufferAttribute(index, 1))
}

/** The corners of the ear on that side, and where in it one hears: behind the flap in front, deeper than the bowl of the ear. */
export function opening(rest: Float32Array, side: 1 | -1): { ear: Float32Array; hole: THREE.Vector3 } {
  const [CELLS, SIZE, ROUND] = [41, 0.2, 0.3]
  // An ear stands out farther than anything else below the temples.
  let tip = 0
  for (let i = 0; i < rest.length; i += 3) if (rest[i + 1]! < 2.8 && rest[i]! * side > rest[tip]! * side) tip = i
  const [y0, z0] = [rest[tip + 1]! - (CELLS >> 1) * SIZE, rest[tip + 2]! - (CELLS >> 1) * SIZE]
  // Seen from the side: how far out what is seen there is.
  const seen = new Float32Array(CELLS * CELLS)
  const ear: number[] = []
  for (let i = 0; i < rest.length; i += 3) {
    const [x, y, z] = [rest[i]! * side, (rest[i + 1]! - y0) / SIZE, (rest[i + 2]! - z0) / SIZE]
    if (x < 5 || y < -4 || z < -4 || y > CELLS + 3 || z > CELLS + 3) continue
    ear.push(rest[i]!, rest[i + 1]!, rest[i + 2]!)
    for (let a = max(0, Math.ceil(y - 1.5)); a <= min(CELLS - 1, y + 1.5); a++) for (let b = max(0, Math.ceil(z - 1.5)); b <= min(CELLS - 1, z + 1.5); b++) if (Math.hypot(a - y, b - z) * SIZE < ROUND) seen[a * CELLS + b] = max(seen[a * CELLS + b]!, x)
  }
  // The bowl is what has something higher on every side of it.
  let [deepest, bowl] = [-1, 0]
  for (let a = 8; a < CELLS - 8; a++) {
    for (let b = 8; b < CELLS - 8; b++) {
      let least = Infinity
      for (let k = 0; k < 8 && seen[a * CELLS + b]!; k++) {
        const [da, db] = [Math.round(sin((k * PI) / 4)), Math.round(cos((k * PI) / 4))]
        let most = 0
        for (let far = 1; far <= 8; far++) most = max(most, seen[(a + da * far) * CELLS + b + db * far]!)
        least = min(least, most - seen[a * CELLS + b]!)
      }
      if (least < Infinity && least > deepest) [deepest, bowl] = [least, a * CELLS + b]
    }
  }
  const [y, z, deep] = [y0 + Math.floor(bowl / CELLS) * SIZE, z0 + (bowl % CELLS) * SIZE, seen[bowl]!]
  const hole = vector(0, 0, 0)
  let count = 0
  for (let i = 0; i < ear.length; i += 3) {
    if (ear[i]! * side > deep || ear[i + 2]! < z || Math.hypot(ear[i + 1]! - y, ear[i + 2]! - z) > 1.2) continue
    hole.add(vector(ear[i]!, ear[i + 1]!, ear[i + 2]!))
    count++
  }
  return { ear: Float32Array.from(ear), hole: hole.divideScalar(count || 1) }
}

/** Phones without wires: a bulb in the bowl of each ear, and a stem that comes down out of it. */
function buds(rest: Float32Array): THREE.Group {
  const made = new Made()
  const white = alive(new THREE.MeshPhysicalMaterial({ color: '#dcdcdd', roughness: 0.22, clearcoat: 0.5, clearcoatRoughness: 0.1 }), 'frame')
  const black = alive(new THREE.MeshPhysicalMaterial({ color: '#0c0c0e', roughness: 0.45 }), 'frame')
  const steel = alive(new THREE.MeshPhysicalMaterial({ color: '#a9adb2', roughness: 0.24, metalness: 1 }), 'frame')
  for (const side of [1, -1] as const) {
    const { ear, hole } = opening(rest, side)
    const inward = vector(-side * 0.86, 0.05, 0.5).normalize()
    const ahead = vector(0, 0, 1)
    /** Moves the middle of a ball out of the ear, which is all in its corners; or says only whether it is in it. */
    const [p, q] = [vector(0, 0, 0), vector(0, 0, 0)]
    const pressed = (at: THREE.Vector3, off: THREE.Vector3, radius: number, move = true): boolean => {
      p.addVectors(at, off)
      let least = radius * radius
      for (let i = 0; i < ear.length; i += 3) {
        const [x, y, z] = [p.x - ear[i]!, p.y - ear[i + 1]!, p.z - ear[i + 2]!]
        const far = x * x + y * y + z * z
        if (far >= least) continue
        least = far
        q.set(x, y, z)
      }
      if (least === radius * radius) return false
      if (move) at.addScaledVector(q, radius / Math.sqrt(least || 1) - 1)
      return true
    }
    // The bulb is two balls, pressed towards the hole from outside until the ear holds them.
    const middle = hole.clone().add(vector(side * 1.9, 0.1, -0.7))
    const goal = hole.clone().addScaledVector(inward, -0.4)
    const push = vector(0, 0, 0)
    for (let step = 0; step < 50; step++) {
      push.subVectors(goal, middle)
      middle.addScaledVector(push, min(1, 0.06 / (push.length() || 1)))
      for (let turn = 0; turn < 2; turn++) for (const [far, radius] of [[0, 0.6], [0.42, 0.4]] as const) pressed(middle, push.copy(inward).multiplyScalar(far), radius)
    }
    // The stem leans out as far as the ear has it do.
    const root = vector(0, 0, 0).addScaledVector(inward, -0.34).addScaledVector(ahead, 0.12)
    const down = vector(0, 0, 0)
    for (let lean = -0.1; lean < 0.9; lean += 0.05) {
      down.set(side * lean, -1, 0.42).normalize()
      if (![0.9, 1.2, 1.5, 1.8, 2.1, 2.45].some((far) => pressed(middle, push.copy(root).addScaledVector(down, far), 0.32, false))) break
    }
    const turned = new THREE.Quaternion().setFromUnitVectors(vector(0, 0, 1), inward)
    const round = (rows: [out: number, wide: number][], n = 40) => {
      const curve = new THREE.CatmullRomCurve3(rows.map(([out, wide]) => vector(out, wide, 0)), false, 'centripetal')
      return sheet(n, 30, (u, v, into) => {
        const { x, y } = curve.getPoint(v)
        into.set(cos(u * TURN) * y, sin(u * TURN) * y, x).applyQuaternion(turned).add(middle)
      }, true)
    }
    made.add(white, round([[-0.6, 0], [-0.58, 0.2], [-0.45, 0.42], [-0.18, 0.59], [0.12, 0.6], [0.4, 0.48], [0.66, 0.36], [0.76, 0.32]]))
    made.add(black, round([[0.76, 0.33], [0.8, 0.26], [0.81, 0]], 24))
    const foot = root.add(middle)
    const stem = Array.from({ length: 25 }, (_, i) => foot.clone().addScaledVector(down, -0.28 + (i / 24) * 2.93))
    const wide = (i: number) => (0.58 + 0.3 * (1 - smoothstep(i, 1, 10)) - 0.03 * smoothstep(i, 10, 24)) * Math.sqrt(1 - (1 - min(1, (i + 0.1) / 4)) ** 2)
    made.add(white, bar(stem, () => ahead, (i) => [wide(i) * 0.93, wide(i) * 0.93]))
    const end = stem.at(-1)!
    made.add(steel, bar([0, 0.05, 0.1, 0.12].map((far) => end.clone().addScaledVector(down, far)), () => ahead, (i) => [[0.5, 0.5, 0.44, 0.02][i]!, [0.5, 0.5, 0.44, 0.02][i]!]))
    // Where it hears, outside on the stem.
    const outward = vector(side, 0, 0)
    outward.addScaledVector(down, -outward.dot(down)).normalize()
    const slit = (far: number, long: number, broad: number) => {
      const at = foot.clone().addScaledVector(down, far).addScaledVector(outward, 0.28)
      const line = Array.from({ length: 7 }, (_, i) => at.clone().addScaledVector(down, (i / 6 - 0.5) * long))
      made.add(black, bar(line, () => ahead, (i) => { const much = Math.sqrt(max(0.01, 1 - (i / 3 - 1) ** 2)); return [broad * much, 0.03] }))
    }
    slit(0.85, 0.42, 0.17)
  }
  return made.done()
}

/** The headphones of menHats.ts, taken off the ears: the band stands round the back of the neck, and the cups lie on the collar bones. */
function necked(under: Under): THREE.Group {
  const made = new Made()
  // Whoever turns his head turns it inside of them; and they are stiff, and would be bent by what a collar does.
  const still = (look: THREE.MeshPhysicalMaterialParameters) => {
    const material = worn(new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, ...look }), 'necked')
    material.userData.move = { nod: { value: new THREE.Matrix4() } }
    return material
  }
  const shell = still({ color: '#101114', roughness: 0.38, clearcoat: 0.3, clearcoatRoughness: 0.3, specularIntensity: 0.8, envMapIntensity: 0.7 })
  const steel = still({ color: '#8f9298', roughness: 0.28, metalness: 1, envMapIntensity: 0.7 })
  const grain = drawn(128, 128, (pen) => {
    pen.fillStyle = '#808080'
    pen.fillRect(0, 0, 128, 128)
    for (let i = 0; i < 650; i++) {
      pen.fillStyle = i % 3 ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.18)'
      pen.beginPath()
      pen.ellipse(own(i, 1) * 128, own(i, 2) * 128, 3.4, 2.2, own(i, 3) * 3, 0, TURN)
      pen.fill()
    }
  }, false)
  grain.repeat.set(10, 4)
  const leather = still({ color: '#17171a', roughness: 0.5, bumpMap: grain, bumpScale: 0.7, specularIntensity: 0.4, envMapIntensity: 0.7 })

  const [TALL, LONG] = [4.35, 3.65]
  const cups = [-1, 1].map((side) => {
    // Where a cup comes to lie, and how: flat on what is there, but for the band, which draws them together.
    const middle = under.drop(vector(side * 7.3, -4.4, 16), vector(0, -0.71, -0.71), 0.1)
    const out = vector(side * 5, 4, 5)
    for (let i = 0; i < 9; i++) if (under.off(vector(middle.x + ((i % 3) - 1) * 2, middle.y + (Math.floor(i / 3) - 1) * 1.6, middle.z - (Math.floor(i / 3) - 1) * 1.2)) < 3) out.add(under.out)
    out.normalize()
    const up = vector(side * 0.25, 0.75, -0.65)
    up.addScaledVector(out, -up.dot(out)).normalize()
    const across = vector(0, 0, 0).crossVectors(up, out)
    const spot = (angle: number, wide: number, high: number) => middle.clone().addScaledVector(up, cos(angle) * TALL * wide).addScaledVector(across, sin(angle) * LONG * wide).addScaledVector(out, high)
    // Its cushion touches and goes nowhere into anything.
    for (let k = 0; k < 6; k++) {
      let least = 1
      for (let i = 0; i < 16; i++) for (const wide of [0.6, 0.8, 0.98]) least = min(least, under.off(spot((i / 16) * TURN, wide, wide > 0.9 ? 0.55 : 0)))
      if (abs(least - 0.08) < 0.02) break
      middle.addScaledVector(out, 0.08 - least)
    }
    const cup = (rows: [out: number, wide: number][], along: number) => {
      const curve = new THREE.CatmullRomCurve3(rows.map(([far, wide]) => vector(far, wide, 0)), false, 'centripetal')
      return sheet(48, along, (u, v, into) => {
        const { x, y } = curve.getPoint(v)
        into.copy(spot(-u * TURN, y, x + 1.62))
      }, true)
    }
    made.add(leather, cup([[-0.6, 0.56], [-1.35, 0.62], [-1.62, 0.78], [-1.4, 0.94], [-0.7, 1.0], [-0.1, 0.95]], 20))
    made.add(shell, cup([[-0.35, 0.93], [0.1, 0.985], [0.75, 0.97], [1.25, 0.86], [1.5, 0.62], [1.56, 0.3], [1.56, 0.0]], 24))
    made.add(steel, cup([[1.46, 0.72], [1.56, 0.7], [1.58, 0.66], [1.5, 0.64]], 8))
    return { side, spot, out, end: spot(0, 1.42, 1.9) }
  })

  // The band goes as low behind the neck as it can, and as near to it.
  const [left, right] = cups.map(({ end }) => end) as [THREE.Vector3, THREE.Vector3]
  const [from, half] = [left.clone().add(right).multiplyScalar(0.5), (right.x - left.x) / 2]
  const lay = (tilt: number) => {
    const back = vector(0, sin(tilt), -cos(tilt))
    // Over a high collar there is only the neck, which is not known up there but by this.
    const deep = max((from.z + 8.6) / cos(tilt), under.drop(from.clone().addScaledVector(back, 24), back.clone().negate(), 0.95).sub(from).dot(back))
    const above = vector(0, cos(tilt), sin(tilt))
    /** So far round, from the person's left to the right; so much farther out, and higher. */
    return { deep, above, at: (angle: number, out = 0, high = 0) => {
      const [c, s] = [cos(angle), sin(angle)]
      return from.clone().add(vector(Math.sign(c) * abs(c) ** 0.8 * half + c * out, 0, 0)).addScaledVector(back, s ** 0.85 * deep + s * out).addScaledVector(above, high)
    } }
  }
  let laid = lay(0.5)
  for (let tilt = 0.5; tilt > 0; tilt -= 0.05) {
    const lower = lay(tilt)
    if (!Array.from({ length: 21 }, (_, i) => lower.at((i / 20) * PI, -0.4, -1.35)).some((p) => under.off(p) < 0.12)) laid = lower
  }
  const { at, above } = laid
  const arc = (from: number, out: number) => Array.from({ length: 61 }, (_, i) => at(lerp(from, PI - from, i / 60), out))
  made.add(shell, bar(arc(0.12, 0), () => above, (i) => [2.7 * ended(i, 60), 0.42 * ended(i, 60)]))
  made.add(leather, bar(arc(0.5, -0.38), () => above, (i) => [2.5 * sin(PI * clamp(i / 60, 0.03, 0.97)) ** 0.2, 0.62]))
  for (const { side, spot, out, end } of cups) {
    // The fork a cup hangs in, and the arm of it that slides into the band.
    made.add(steel, bar(Array.from({ length: 33 }, (_, i) => spot((i / 16 - 1) * PI * 0.52, 1.045 - 0.055 * smoothstep(abs(i - 16), 11, 16), 1.75)), () => out, (i) => [0.85 * ended(i, 32), 0.22]))
    const angle = (far: number) => (side > 0 ? far : PI - far)
    const way = new THREE.CatmullRomCurve3([at(angle(0.5)), at(angle(0.2)), end, spot(0, 1.2, 1.8), spot(0, 1.04, 1.75)], false, 'centripetal').getPoints(30)
    made.add(steel, bar(way, (i) => above.clone().lerp(out, smoothstep(i, 6, 26)), (i) => [lerp(1.6, 1.05, smoothstep(i, 6, 26)), 0.24]))
  }
  return made.done()
}
/** Round at both its ends. */
const ended = (i: number, last: number) => Math.sqrt(clamp(min(i, last - i) / 2.5, 0.02, 1))

/** On the skin at rest, and what is worn at the neck. */
export function extra(name: Extra, rest: Float32Array, neck: Neck): THREE.Group {
  if (name === 'buds') return buds(rest)
  const over = new Under(rest, neck.cloth)
  if (name === 'necked') return lying(necked(over))
  const under = neck[name] === neck.cloth ? over : new Under(rest, neck[name])
  // In an open collar it is shorter.
  if (name === 'chain') return lying(chain(under, over, neck.open ? -18.5 : -24))
  // A hood is shut in front: there it is met long before what is under it.
  const met = (it: Under) => it.drop(vector(0, -17, 20), vector(0, 0, -1), 0.5).z
  const shut = under !== over && met(over) > met(under) + 1
  return lying(scarf(under, over, shut))
}
