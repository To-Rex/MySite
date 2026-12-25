import * as THREE from 'three'
import { back, glass, UP } from './menGlasses'
import { own } from './menMath'
import { alive } from './menMove'
import { bar, cutOut, drawn, Made, outside, pictured, sheet, type Picture } from './menShape'
import { HAT } from './menStrands'

/**
 * Masks for the face of `/men` that keep a shape of their own: cut out of
 * something stiff that was moulded on this face, and held by what goes round
 * the head. And what else is put on a face that is no cloth.
 */

type Flat = [x: number, y: number]
export type Mould = 'respirator' | 'shield' | 'carnival' | 'half' | 'plague' | 'clown'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const { abs, cos, exp, floor, hypot, max, min, sin, PI } = Math
const vector = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

const [LEFT, LOW, STEP, WIDE, HIGH] = [-9, -13, 0.25, 73, 97]
/** How far forward the face is at every place of it, seen from in front. */
export class Front {
  readonly far = new Float32Array(WIDE * HIGH)
  private readonly first = new Float32Array(WIDE * HIGH)
  /** The triangles of the skin that are to be seen from there. */
  private readonly index: number[] = []

  constructor(rest: Float32Array, index: ArrayLike<number>) {
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3]
      if (rest[a + 2]! > -1 && max(rest[a + 1]!, rest[b + 1]!) > LOW - 1 && (rest[b]! - rest[a]!) * (rest[c + 1]! - rest[a + 1]!) - (rest[c]! - rest[a]!) * (rest[b + 1]! - rest[a + 1]!) > 0) this.index.push(a, b, c)
    }
  }

  /** As the skin is now; and what else there is to go round, of which only the corners are told. */
  measure([skin, ...others]: Float32Array[]): this {
    const { far, index } = this
    far.fill(-Infinity)
    const at = skin!
    // At every step of a smile: no table is made in here.
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!]
      const x0 = (at[a]! - LEFT) / STEP
      const y0 = (at[a + 1]! - LOW) / STEP
      const x1 = (at[b]! - LEFT) / STEP - x0
      const y1 = (at[b + 1]! - LOW) / STEP - y0
      const x2 = (at[c]! - LEFT) / STEP - x0
      const y2 = (at[c + 1]! - LOW) / STEP - y0
      const all = x1 * y2 - x2 * y1
      if (all <= 1e-9) continue
      const [z0, z1, z2] = [at[a + 2]!, at[b + 2]!, at[c + 2]!]
      const last = min(WIDE - 1, x0 + max(0, x1, x2))
      for (let j = max(0, Math.ceil(y0 + min(0, y1, y2))); j <= min(HIGH - 1, y0 + max(0, y1, y2)); j++) {
        for (let k = max(0, Math.ceil(x0 + min(0, x1, x2))); k <= last; k++) {
          const p = ((k - x0) * y2 - x2 * (j - y0)) / all
          const q = (x1 * (j - y0) - (k - x0) * y1) / all
          if (p < -1e-6 || q < -1e-6 || p + q > 1 + 1e-6) continue
          const z = z0 + p * (z1 - z0) + q * (z2 - z0)
          if (z > far[j * WIDE + k]!) far[j * WIDE + k] = z
        }
      }
    }
    for (const table of others) {
      // Only the foremost of its corners at each place.
      const { first } = this
      first.fill(0)
      for (let i = 0; i < table.length; i += 3) {
        const x = Math.round((table[i]! - LEFT) / STEP)
        const y = Math.round((table[i + 1]! - LOW) / STEP)
        if (x >= 0 && x < WIDE && y >= 0 && y < HIGH) first[y * WIDE + x] = max(first[y * WIDE + x]!, table[i + 2]!)
      }
      for (let o = 0; o < first.length; o++) {
        const z = first[o]!
        const x = o % WIDE
        const y = (o - x) / WIDE
        // Beside each corner it falls away roundly, as whatever is drawn over it does.
        if (z > 0) for (let j = max(0, y - 5); j <= min(HIGH - 1, y + 5); j++) for (let k = max(0, x - 5); k <= min(WIDE - 1, x + 5); k++) far[j * WIDE + k] = max(far[j * WIDE + k]!, z - 0.03 * ((j - y) ** 2 + (k - x) ** 2))
      }
    }
    // Beside the face it is as far out as at its edge.
    let bare: number[] = []
    for (let i = 0; i < far.length; i++) if (far[i] === -Infinity) bare.push(i)
    for (let pass = 0; pass < 8; pass++) {
      const next: number[] = []
      const left: number[] = []
      for (const i of bare) {
        const col = i % WIDE
        let [sum, count] = [0, 0]
        for (let way = 0; way < 4; way++) {
          const v = way === 0 ? (col ? far[i - 1]! : -Infinity) : way === 1 ? (col < WIDE - 1 ? far[i + 1]! : -Infinity) : (far[way === 2 ? i - WIDE : i + WIDE] ?? -Infinity)
          if (v > -Infinity) [sum, count] = [sum + v, count + 1]
        }
        if (count) next.push(i, sum / count)
        else left.push(i)
      }
      // All of a ring at once, by what was there before it.
      for (let i = 0; i < next.length; i += 2) far[next[i]!] = next[i + 1]!
      bare = left
    }
    return this
  }

  at(x: number, y: number): number {
    const [u, v] = [clamp((x - LEFT) / STEP, 0, WIDE - 1.01), clamp((y - LOW) / STEP, 0, HIGH - 1.01)]
    const o = floor(v) * WIDE + floor(u)
    const { far } = this
    return lerp(lerp(far[o]!, far[o + 1]!, u % 1), lerp(far[o + WIDE]!, far[o + WIDE + 1]!, u % 1), v % 1)
  }
}

/** The face with something drawn tight over it, that bridges the eyes and what is beside the nose. */
class Cast {
  private readonly far: Float32Array

  /** So far off the skin, and no less far forward than `least`. */
  constructor(head: Head, off: (y: number) => number, least: (x: number, y: number) => number) {
    const under = new Front(head.rest(), head.index).measure([head.rest()]).far.map((z, i) => {
      const y = LOW + floor(i / WIDE) * STEP
      return max(z + off(y), least(LEFT + (i % WIDE) * STEP, y), -20)
    })
    const far = (this.far = under.slice())
    for (let pass = 0; pass < 110; pass++) {
      for (let j = 1; j < HIGH - 1; j++) {
        // Drawn tight, and at last a little smoother than what it was moulded on.
        for (let i = j * WIDE + 1; i < j * WIDE + WIDE - 1; i++) {
          const level = (far[i - 1]! + far[i + 1]! + far[i - WIDE]! + far[i + WIDE]!) / 4
          far[i] = pass < 100 ? max(under[i]!, far[i]! + 1.8 * (level - far[i]!)) : level
        }
      }
    }
  }

  at = (x: number, y: number): number => {
    const [u, v] = [clamp((x - LEFT) / STEP, 1, WIDE - 2.01), clamp((y - LOW) / STEP, 1, HIGH - 2.01)]
    const [i, j] = [floor(u), floor(v)]
    const [a, b] = [spline(u - i), spline(v - j)]
    let z = 0
    for (let m = 0; m < 4; m++) for (let k = 0; k < 4; k++) z += a[k]! * b[m]! * this.far[(j + m - 1) * WIDE + i + k - 1]!
    return z
  }
}
const spline = (t: number) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6]

/** A closed line through so many places. */
const closed = (n: number, ...places: Flat[]): Flat[] =>
  new THREE.CatmullRomCurve3(places.map(([x, y]) => vector(x, y, 0)), true, 'centripetal').getPoints(n).slice(0, -1).map(({ x, y }) => [x, y])
/** The same on both sides: told from the middle above down the person's left to the middle below. */
const mirrored = (n: number, ...places: Flat[]): Flat[] => closed(n, ...places, ...places.slice(1, -1).reverse().map(([x, y]): Flat => [-x, y]))
const flipped = (line: Flat[]): Flat[] => line.map(([x, y]) => [-x, y])

/** A pen that counts in centimetres, up being up, on a picture of that part of the face. */
function measured(pen: CanvasRenderingContext2D, [cx, cy, wide, high]: Picture) {
  const { width: w, height: h } = pen.canvas
  pen.setTransform(w / wide, 0, 0, -h / high, w / 2 - (cx * w) / wide, h / 2 + (cy * h) / high)
  pen.lineCap = pen.lineJoin = 'round'
}

/** What all of these are made of goes under a hat: so much of it as would come through one is not drawn. What is only a band about the head hides nothing. */
function physical(given: THREE.MeshPhysicalMaterialParameters) {
  const material = new THREE.MeshPhysicalMaterial(given)
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, HAT)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 crown;\nvarying float vUnder;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUnder = worn > 0.5 ? dot((modelMatrix * vec4(position, 1.0)).xyz, crown.xyz) - crown.w : -1.0;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float covered, band;\nvarying float vUnder;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (covered > 0.5 && vUnder > 0.0 && band > 99.0) discard;')
  }
  return alive(material, 'moulded')
}
/** What is before the brow and goes higher than that would come through a peak or a brim, which are lower than the hat's edge tells: from the brow up it is not drawn then. */
function brimmed(material: THREE.MeshPhysicalMaterial, name: string) {
  const own = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    own.call(material, shader, renderer)
    Object.assign(shader.uniforms, HAT)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float covered, band;\nvarying float vBrow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat aside = position.x * position.x;\nvBrow = worn > 0.5 && covered > 0.5 && band > 99.0 ? position.y - min(5.35, 6.1 - 0.01 * aside - 0.00036 * aside * aside) : -1.0;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBrow;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vBrow > 0.0) discard;')
  }
  material.customProgramCacheKey = () => `men brimmed ${name}`
  return material
}
const plastic = (color: string, roughness = 0.5) => physical({ color, roughness })
const BRASS = { color: '#a3803f', roughness: 0.32, metalness: 1 }

/** Hide: small hills with folds between them. */
function hide(color: string, dark: string): THREE.MeshPhysicalMaterialParameters {
  const speckled = (pen: CanvasRenderingContext2D, tones: [string, string], back: string) => {
    pen.fillStyle = back
    pen.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 5200; i++) {
      const [x, y, r] = [own(i, 1) * 512, own(i, 2) * 512, 3 + 5 * own(i, 3)]
      pen.fillStyle = tones[i % 2]!
      for (const [a, b] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]] as const) {
        if (x + a < -9 || x + a > 521 || y + b < -9 || y + b > 521) continue
        pen.beginPath()
        pen.ellipse(x + a, y + b, r, r * (0.4 + 0.5 * own(i, 4)), own(i, 5) * 3, 0, 7)
        pen.fill()
      }
    }
  }
  return {
    map: drawn(512, 512, (pen) => speckled(pen, [`${dark}38`, `${color}40`], color), true),
    bumpMap: drawn(512, 512, (pen) => speckled(pen, ['rgba(0,0,0,0.3)', 'rgba(255,255,255,0.3)'], '#808080'), false),
    bumpScale: 1.4,
    roughness: 0.52,
    clearcoat: 0.12,
    clearcoatRoughness: 0.45,
  }
}

/** Whom it is put on: the places of the skin at rest, and now with what else is there; and its triangles. */
export interface Head {
  rest: () => Float32Array
  surfaces: () => Float32Array[]
  index: ArrayLike<number>
  /** How thick what grows on it is where it is pressed flat. */
  under: () => number
}

/** A band that lies on the skin and moves with it, but at its two ends with what it holds. */
export class Band {
  readonly mesh: THREE.Mesh
  private was = new Float32Array(0)
  /** What of the skin is nearest to it, all along; and where that was. */
  private on: number[] = []
  private skin = new Float32Array(0)

  constructor(material: THREE.Material) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material)
    this.mesh.castShadow = this.mesh.receiveShadow = true
  }

  tie(line: THREE.Vector3[], flat: (i: number) => THREE.Vector3, size: [number, number], skin: Float32Array) {
    this.mesh.geometry.dispose()
    this.mesh.geometry = bar(line, flat, () => size)
    this.was = (this.mesh.geometry.attributes.position!.array as Float32Array).slice()
    this.skin = skin.slice()
    this.on = line.map((p) => {
      let [near, on] = [Infinity, 0]
      // Behind the ears nothing moves.
      if (p.z > -1) for (let i = 0; i < skin.length; i += 3) {
        const away = (skin[i]! - p.x) ** 2 + (skin[i + 1]! - p.y) ** 2 + (skin[i + 2]! - p.z) ** 2
        if (away < near) [near, on] = [away, i]
      }
      return near < 4 ? on : -1
    })
    return this
  }

  /** With the skin as it is now, and its ends gone so far from where they were tied. */
  follow(skin: Float32Array, first: THREE.Vector3, last = first) {
    const position = this.mesh.geometry.attributes.position as THREE.BufferAttribute
    const place = position.array as Float32Array
    const each = place.length / this.on.length
    const long = this.on.length - 1
    for (let c = 0; c < 3; c++) {
      const by = this.on.map((on) => (on < 0 ? 0 : skin[on + c]! - this.skin[on + c]!))
      // It is stiffer than what is under it.
      for (let pass = 0; pass < 12; pass++) for (let i = 1; i < long; i++) by[i] = (by[i - 1]! + 2 * by[i]! + by[i + 1]!) / 4
      by.forEach((much, i) => {
        const [a, b] = [1 - smoothstep(i, 0, 0.16 * long), smoothstep(i, 0.84 * long, long)]
        const goes = a * first.getComponent(c) + b * last.getComponent(c) + (1 - a - b) * much
        for (let k = i * each + c; k < (i + 1) * each; k += 3) place[k] = this.was[k]! + goes
      })
    }
    position.needsUpdate = true
  }
}

class Moulded extends Made {
  private readonly straps: Band[] = []
  /** Corners of the skin that are under it or may come there. */
  private under: number[] = []
  /** How far forward one may go, and the same on a grid, each place of it once it is asked for: this is asked at every step of a smile. */
  private most: ((x: number, y: number) => number) | null = null
  private readonly told = new Float32Array(WIDE * HIGH).fill(NaN)
  private least?: number

  constructor(readonly head: Head) {
    super()
  }

  /** It gives way to what is under it: cheeks push it out. */
  over(rim: Flat[], holes: Flat[][], at: (x: number, y: number) => number) {
    const rest = this.head.rest()
    const [out, ...open] = [rim, ...holes].map(outside)
    this.most = (x, y) => (out!(x, y) < -0.1 && open.every((hole) => hole(x, y) > 0.1) ? at(x, y) - 0.2 : Infinity)
    for (let i = 0; i < rest.length; i += 3) if (rest[i + 2]! > 3) this.under.push(i)
    return this
  }
  private pushed(skin: Float32Array): number {
    const { most, told } = this
    if (!most) return 0
    let push = 0
    for (const i of this.under) {
      const [col, row] = [Math.round((skin[i]! - LEFT) / STEP), Math.round((skin[i + 1]! - LOW) / STEP)]
      if (col < 0 || row < 0 || col >= WIDE || row >= HIGH) continue
      const o = row * WIDE + col
      if (Number.isNaN(told[o]!)) told[o] = most(LEFT + col * STEP, LOW + row * STEP)
      push = max(push, skin[i + 2]! - told[o]!)
    }
    return push
  }
  follow = () => {
    const skin = this.head.surfaces()[0]!
    // At rest it lies as it was moulded, close as that is.
    const by = vector(0, 0, clamp(this.pushed(skin) - (this.least ??= this.pushed(this.head.rest())), 0, 1.5))
    for (const it of this.root.children) if (!this.straps.some(({ mesh }) => mesh === it)) it.position.copy(by)
    for (const strap of this.straps) strap.follow(skin, by)
  }

  /** Drawn tight round the head from one side of it to the other: so high it is over the ears or under them, and behind. */
  strap(from: THREE.Vector3, [ear, nape]: [number, number], [high, thick]: [number, number], material: THREE.Material) {
    const [N, Z] = [48, 0.5]
    const rest = this.head.rest()
    const first = Math.atan2(from.x, from.z - Z)
    const way = Array.from({ length: N + 1 }, (_, i) => {
      const angle = lerp(first, PI, i / N)
      return { angle, y: angle < 1.75 ? lerp(from.y, ear, sin((PI / 2) * ((angle - first) / (1.75 - first)))) : lerp(ear, nape, smoothstep(angle, 1.75, PI)) }
    })
    // As far out as the skin is there; the ears are not in the way, for it goes past them.
    const far = way.map(({ angle, y }) => {
      let most = 0
      for (let i = 0; i < rest.length; i += 3) {
        const [px, py, pz] = [abs(rest[i]!), rest[i + 1]!, rest[i + 2]! - Z]
        if (abs(py - y) > 0.55 || (px > 7.7 && pz < 2.2)) continue
        if (abs(Math.atan2(px, pz) - angle) < 0.07) most = max(most, hypot(px, pz))
      }
      return most
    })
    far[0] = hypot(from.x, from.z - Z)
    for (let pass = 0; pass < 400; pass++) for (let i = 1; i <= N; i++) far[i] = max(far[i]!, (far[i - 1]! + far[min(N, i + 1) - (i === N ? 1 : 0)]!) / 2)
    const half = way.map(({ angle, y }, i) => vector(sin(angle) * (far[i]! + (i ? 0.2 : 0)), y, Z + cos(angle) * (far[i]! + (i ? 0.2 : 0))))
    const line = new THREE.CatmullRomCurve3([...half, ...half.slice(0, -1).reverse().map((p) => p.clone().setX(-p.x))], false, 'centripetal').getPoints(200)
    const strap = new Band(material).tie(line, UP, [high, thick], rest)
    this.straps.push(strap)
    this.root.add(strap.mesh)
  }
}

/** Over the mouth and the nose, of rubber, with two filters. */
function respirator(it: Moulded) {
  const RIM = mirrored(120, [0, 3.35], [0.95, 2.75], [1.75, 1.2], [3.05, -0.7], [4.35, -3.3], [4.3, -6.2], [2.9, -8.5], [0, -9.6])
  // Under the chin it is farther off, for a beard to lie in.
  const { at } = new Cast(it.head, (y) => 0.42 + 0.28 * smoothstep(-y, 7, 8.5), (x, y) => 14.9 - 5.6 * hypot(x / 3.9, (y + 2.4) / 5.3) ** 2.6)
  const rubber = physical({ color: '#24262a', roughness: 0.62, sheen: 0.2, sheenRoughness: 0.5 })
  it.add(rubber, cutOut(RIM, [], 0.3, at, { step: 0.2 })).over(RIM, [], at)
  // Its lip lies on the skin all round.
  const lip = RIM.map(([x, y]) => vector(x, y, at(x, y) - 0.24))
  it.add(plastic('#5b5f64', 0.6), bar(lip, (i) => vector(RIM[i]![0], RIM[i]![1] + 3, 0), () => [0.62, 0.42], true))
  /** Turned about an axis, whose way out of the mask is `way`: the outline of half of it, from the middle. */
  const turned = (material: THREE.Material, from: THREE.Vector3, way: THREE.Vector3, ...half: Flat[]) =>
    it.add(material, new THREE.LatheGeometry(half.map(([r, h]) => new THREE.Vector2(r, h)), 56).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(vector(0, 1, 0), way.clone().normalize())).translate(from.x, from.y, from.z))
  const felt = physical({ color: '#d8d5cc', roughness: 0.95, sheen: 0.3, ...ribbed() })
  const [dark, grey, black] = [plastic('#1b1c1f'), plastic('#3a3d42', 0.42), plastic('#0c0d0e', 0.7)]
  for (const side of [-1, 1]) {
    const [from, way] = [vector(side * 3.3, -3.1, 11.9), vector(side * 0.74, -0.14, 0.66)]
    turned(dark, from, way, [0, 0], [2.1, 0], [2.1, 1.05], [2.4, 1.1], [2.4, 1.5], [0, 1.5])
    turned(felt, from, way, [0, 1.35], [3.3, 1.35], [3.55, 1.5], [3.62, 1.8], [3.62, 2.5], [3.5, 2.8], [3.25, 2.92], [0, 2.92])
    turned(grey, from, way, [1.35, 2.9], [1.35, 3.06], [1.2, 3.14], [0, 3.16])
    turned(grey, from, way, [3.6, 1.25], [3.74, 1.32], [3.76, 1.95], [3.6, 2.02])
  }
  // Where the breath goes out: a lid with slits.
  const out0 = vector(0, -2.9, at(0, -2.9) + 0.05)
  turned(grey, out0, vector(0, -0.16, 1), [0, 0], [1.62, 0], [1.62, 0.42], [1.48, 0.58], [0, 0.62])
  for (let i = -2; i <= 2; i++) it.add(black, new THREE.BoxGeometry(2 * Math.sqrt(1.3 ** 2 - (i * 0.44) ** 2), 0.16, 0.06).rotateX(0.16).translate(0, -2.96 + i * 0.44, out0.z + 0.62 + i * 0.07))
  const web = physical({ color: '#7c8086', roughness: 0.9 })
  it.strap(vector(2.9, 0.1, at(2.9, 0.1)), [5.4, 7.6], [1.1, 0.12], web)
  it.strap(vector(4.2, -5.6, at(4.2, -5.6)), [-4, -4.6], [1.1, 0.12], web)
}
/** Rings pressed into felt, seen from in front. */
const ribbed = () => ({
  bumpMap: drawn(4, 256, (pen) => {
    for (let y = 0; y < 256; y++) {
      const v = 128 + 60 * sin(y * 0.9)
      pen.fillStyle = `rgb(${v},${v},${v})`
      pen.fillRect(0, y, 4, 1)
    }
  }, false),
  bumpScale: 1.5,
})

/** A clear pane before the whole face, that hangs on the ears as glasses do. */
function visor(it: Moulded) {
  const [TOP, LOW, WIDE] = [7.6, -11.2, 8.5]
  const HALF = 1.42
  const spot = (u: number, v: number) => {
    const a = HALF * (1 - 2 * u)
    // Its lower corners are cut round.
    const low = LOW + 5.5 * max(0, abs(1 - 2 * u) - 0.55) ** 2 * 4
    const y = lerp(low, TOP - 0.9 * smoothstep(abs(1 - 2 * u), 0.7, 1), v)
    // It leans out below, with room for a beard.
    return vector(WIDE * sin(a), y, 6.1 + 9 * cos(a) + (TOP - y) * 0.11 * cos(a))
  }
  it.add(brimmed(glass({ dark: 0.018, color: '#e8f0f4', coat: '#a9b7bd' }), 'pane'), sheet(72, 12, (u, v, into) => into.copy(spot(u, v))), { order: 2.2, casts: false })
  // It is seen by its edge.
  const edge = [...Array.from({ length: 72 }, (_, i) => spot(i / 72, 0)), ...Array.from({ length: 12 }, (_, i) => spot(1, i / 12)), ...Array.from({ length: 72 }, (_, i) => spot(1 - i / 72, 1)), ...Array.from({ length: 12 }, (_, i) => spot(0, 1 - i / 12))]
  it.add(brimmed(physical({ color: '#c9d6da', roughness: 0.15, transparent: true, opacity: 0.6, envMapIntensity: 1.3 }), 'edge'), bar(edge, (i) => vector(edge[i]!.x * 0.05, 0.2, edge[i]!.z * 0.1), () => [0.05, 0.07], true), { order: 2.15, casts: false })
  // What it hangs on: a bar before the brow, and arms to the ears.
  const frame = plastic('#1a1c1f', 0.4)
  const brow = Array.from({ length: 61 }, (_, i) => {
    const x = lerp(-7.75, 7.75, i / 60)
    return vector(x, 6.1 - 0.01 * x * x - 0.00036 * x ** 4, 11.7 - 0.0014 * x ** 4 - 0.012 * x * x)
  })
  it.add(frame, bar(brow, UP, () => [0.55, 0.3]))
  for (const side of [-1, 1]) {
    const from = brow[side > 0 ? 60 : 0]!
    it.add(frame, bar(back(side, 7.75, from.y, from.z), UP, (i) => [lerp(0.6, 0.42, i / 80), 0.26]))
    // A button through both, where they meet.
    const at = brow[side > 0 ? 56 : 4]!
    it.add(frame, new THREE.CylinderGeometry(0.4, 0.4, 1.35, 24).rotateZ(PI / 2).translate(side * 7.95, at.y, at.z + 0.1))
  }
}

/** Scrolls, from their stems to where they are rolled up. */
function scrolls(pen: CanvasRenderingContext2D, ink: string, wide: number) {
  pen.strokeStyle = pen.fillStyle = ink
  const scroll = (x: number, y: number, way: number, long: number, bend: number, roll: number) => {
    const steps = 70
    for (let i = 0; i < steps; i++) {
      const t = i / steps
      pen.lineWidth = wide * (0.5 + 0.9 * sin(PI * min(1, t * 1.15)) ** 0.7)
      pen.beginPath()
      pen.moveTo(x, y)
      way += ((bend + roll * t ** 3) * long) / steps
      x += (cos(way) * long) / steps
      y += (sin(way) * long) / steps
      pen.lineTo(x, y)
      pen.stroke()
    }
    pen.beginPath()
    pen.arc(x, y, wide * 1.35, 0, 7)
    pen.fill()
  }
  for (const side of [-1, 1]) {
    pen.save()
    pen.scale(side, 1)
    scroll(0.25, 4.7, 1.35, 3.4, -0.25, -5)
    scroll(0.55, 5.6, 0.5, 3.6, 0.28, -4.4)
    scroll(2.5, 6.25, 0.05, 3.9, 0.12, 4.2)
    scroll(3.4, 6.5, 0.5, 2.9, 0.1, -5.5)
    scroll(5.4, 6.7, 0.35, 2.5, 0.25, 5.2)
    scroll(6.1, 4.9, 1.25, 2.6, 0.1, -5.8)
    scroll(6.35, 4.2, -1.75, 2.8, 0.05, -4.6)
    scroll(5.2, 2.35, -2.8, 2.7, 0.18, 4.6)
    scroll(5.7, 2.6, 0.5, 1.5, 0.4, 6.5)
    for (const [x, y, r] of [[0.62, 3.2, 0.11], [1.1, 6.55, 0.09], [4.9, 6.35, 0.1], [6.9, 6.2, 0.1], [6.7, 7.9, 0.12], [4.3, 1.55, 0.09]] as const) {
      pen.beginPath()
      pen.arc(x, y, r, 0, 7)
      pen.fill()
    }
    pen.restore()
  }
}

/** For the eyes, as in Venice: velvet, and gold on it. */
function carnival(it: Moulded) {
  const RIM = mirrored(150, [0, 6.75], [1.4, 7.4], [3.4, 7.9], [5.5, 8.2], [7.7, 9.3], [7.75, 7.3], [7.2, 4.9], [6.75, 2.8], [5.7, 1.3], [4.1, 0.75], [2.7, 1.15], [1.7, 1.75], [0.95, 2.25], [0, 2.4])
  const EYE = closed(56, [1.85, 3.72], [2.45, 4.6], [3.5, 5.02], [4.7, 4.95], [5.45, 4.5], [4.85, 3.55], [3.6, 3.05], [2.5, 3.15])
  const picture: Picture = [0, 5, 17, 9]
  const eyes = [EYE, flipped(EYE)]
  const { at } = new Cast(it.head, () => 0.43, (x) => 10.96 - 0.082 * x * x)
  const [W, H] = [1500, 794]
  const picturing = (back: string, colour: boolean, ...inks: [string, number][]) =>
    drawn(W, H, (pen) => {
      pen.fillStyle = back
      pen.fillRect(0, 0, W, H)
      measured(pen, picture)
      for (const [ink, wide] of inks) scrolls(pen, ink, wide)
    }, colour)
  // Rough and no metal, or smooth and gold: green is the one and blue the other.
  const sorts = picturing('rgb(0,235,0)', false, ['rgb(0,78,255)', 0.13])
  const velvet = physical({ map: picturing('#0b0a10', true, ['#b08a42', 0.13]), roughnessMap: sorts, metalnessMap: sorts, metalness: 1, roughness: 1, bumpMap: picturing('#404040', false, ['#7a7a7a', 0.15], ['#b4b4b4', 0.11], ['#ffffff', 0.05]), bumpScale: 5, sheen: 0.7, sheenRoughness: 0.4, sheenColor: new THREE.Color('#3b3650') })
  it.add(velvet, pictured(cutOut(RIM, eyes, 0.18, at, { step: 0.17 }), picture)).over(RIM, eyes, at)
  // Two cords twisted into one, all round and about the eyes.
  const gold = physical(BRASS)
  for (const rim of [RIM, ...eyes]) {
    const line = new THREE.CatmullRomCurve3(rim.map(([x, y]) => vector(x, y, at(x, y) + 0.03)), true).getPoints(rim.length * 5).slice(0, -1)
    const turns = Math.round(rim.length * 0.9)
    for (const half of [0, PI]) {
      const wound = line.map((p, i) => {
        const [a, b] = [line[(i + line.length - 1) % line.length]!, line[(i + 1) % line.length]!]
        const side = vector(b.y - a.y, a.x - b.x, 0).normalize()
        const angle = (i / line.length) * turns * 2 * PI + half
        return p.clone().addScaledVector(side, 0.062 * cos(angle)).add(vector(0, 0, 0.062 * sin(angle)))
      })
      it.add(gold, bar(wound, () => vector(0, 0, 1), () => [0.13, 0.13], true))
    }
  }
  it.strap(vector(7.35, 5.7, at(7.35, 5.7)), [5.9, 6.4], [0.16, 0.14], physical({ color: '#121114', roughness: 0.85 }))
}

/** Half a face in white, as on the stage: nobody sees what holds it. */
function half(it: Moulded) {
  const RIM = closed(170, [-0.8, 8.7], [1.6, 9.35], [4.4, 9], [6.6, 7.3], [7.35, 4.4], [7.2, 1.2], [6.5, -1.6], [5.2, -3.9], [4.1, -4.2], [3.3, -3], [2.95, -1.5], [2.5, 0.1], [1.65, 1.15], [0.55, 1.6], [-0.4, 2], [-0.8, 3.1], [-0.7, 5.6])
  const EYE = closed(60, [1.75, 3.7], [2.35, 4.75], [3.5, 5.2], [4.75, 4.95], [5.5, 4.05], [4.7, 3.2], [3.5, 2.85], [2.4, 3])
  const cast = new Cast(it.head, () => 0.44, (x) => 10.95 - 0.088 * x * x)
  // The brow is raised over the eye, as they are carved.
  const at = (x: number, y: number) => cast.at(x, y) + 0.24 * exp(-(((y - 6.4 + 0.085 * (x - 4) ** 2) / 0.62) ** 2)) * smoothstep(x, 0.8, 2.6) * (1 - smoothstep(x, 5.4, 7))
  it.add(physical({ color: '#d2ccc0', roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.25 }), cutOut(RIM, [EYE], 0.24, at, { round: 0.12, step: 0.15 })).over(RIM, [EYE], at)
}

/** What doctors wore against the plague: hide, two round panes, and a beak that was filled with herbs. */
function plague(it: Moulded) {
  const RIM = mirrored(130, [0, 8.2], [2.8, 8.45], [5.4, 7.9], [7.1, 6], [7.3, 3], [6.9, 0.2], [5.9, -2.5], [4, -4.5], [1.8, -5.3], [0, -5.5])
  const [CX, CY, R] = [3.4, 4, 1.42]
  const eyes = [-1, 1].map((side) => Array.from({ length: 48 }, (_, i): Flat => [side * CX + R * cos((i / 24) * PI), CY + R * sin((i / 24) * PI)]))
  const { at } = new Cast(it.head, () => 0.47, (x, y) => max(11.15 - 0.085 * x * x, 13.25 - 3.4 * hypot(x / 2.7, (y + 0.6) / 4) ** 3))
  const skin = physical(hide('#33200f', '#0d0603'))
  it.add(skin, pictured(cutOut(RIM, eyes, 0.3, at, { round: 0.13, step: 0.2 }), [0, 0, 9, 9])).over(RIM, eyes, at)
  // The beak: rings along a line that comes down, each square to it.
  const line = new THREE.CatmullRomCurve3([vector(0, 0.1, 11.2), vector(0, 0.35, 14.6), vector(0, -0.55, 18.6), vector(0, -2.6, 22.6), vector(0, -5.6, 25.6)], false, 'centripetal')
  const ring = (t: number) => {
    const [middle, along] = [line.getPoint(t), line.getTangent(t)]
    const less = (1 - t) ** 0.72
    return { middle, up: vector(0, along.z, -along.y).normalize(), wide: 0.16 + 2.75 * less, high: 0.18 + 3.55 * less }
  }
  const beak = (angle: number, t: number, out = 0) => {
    const { middle, up, wide, high } = ring(t)
    const [c, s] = [cos(angle), sin(angle)]
    // A keel above, and narrower below.
    return middle.add(vector((wide * (1 - 0.16 * max(0, -s)) + out) * c, 0, 0)).addScaledVector(up, (high + out) * (s + 0.1 * max(0, s) ** 8))
  }
  it.add(skin, sheet(64, 72, (u, v, into) => into.copy(beak(u * 2 * PI, v ** 0.9)), true))
  it.add(skin, new THREE.SphereGeometry(0.17, 16, 12).translate(...line.getPoint(1).toArray()))
  // Sewn together above and along both its sides: a seam, and thread over it.
  const thread = physical({ color: '#b59a6a', roughness: 0.9 })
  const seam = physical({ color: '#170d06', roughness: 0.8 })
  for (const angle of [PI / 2, -0.32, PI + 0.32]) {
    const sewn = Array.from({ length: 80 }, (_, i) => beak(angle, lerp(0.16, 0.985, i / 79), 0.02))
    it.add(seam, bar(sewn, (i) => vector(sin(angle) * 0.9 + 0.1, 0.1, i * 0), () => [0.34, 0.1]))
    for (let i = 2; i < 78; i += 2) {
      const [p, q] = [sewn[i]!, sewn[i + 1]!]
      const way = vector(cos(angle), sin(angle), 0)
      const across = q.clone().sub(p).normalize().cross(way).normalize()
      it.add(thread, new THREE.CapsuleGeometry(0.035, 0.36, 2, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(vector(0, 1, 0), across.addScaledVector(q.clone().sub(p).normalize(), 0.35).normalize())).translate(p.x + way.x * 0.07, p.y + way.y * 0.07, p.z), { casts: false })
    }
  }
  // Two slits to breathe through.
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const t = 0.52 + i * 0.05
    const p = beak(side > 0 ? 0.28 : PI - 0.28, t, 0.01)
    it.add(seam, new THREE.SphereGeometry(1, 12, 8).scale(0.05, 0.3 - i * 0.05, 0.1).rotateX(0.4).translate(p.x, p.y, p.z), { casts: false })
  }
  const brass = physical(BRASS)
  for (const side of [-1, 1]) {
    const [x, y] = [side * CX, CY]
    // As flat as the pane is that it holds.
    const [z, turn] = [at(x, y) + 0.24, side * 0.4]
    const round = (geometry: THREE.BufferGeometry) => geometry.rotateY(turn).translate(x, y, z + 0.16)
    it.add(brass, round(new THREE.TorusGeometry(R + 0.12, 0.2, 14, 64)))
    it.add(brass, round(new THREE.TorusGeometry(R + 0.36, 0.07, 10, 64)))
    for (let k = 0; k < 10; k++) it.add(brass, round(new THREE.SphereGeometry(0.075, 10, 8).translate((R + 0.24) * cos((k / 10) * 2 * PI), (R + 0.24) * sin((k / 10) * 2 * PI), 0.14)))
    it.add(glass({ dark: 0.34, color: '#1b2410', coat: '#a8b49a' }), round(new THREE.SphereGeometry(3.4, 48, 12, 0, 2 * PI, 0, 0.44).rotateX(PI / 2).translate(0, 0, -3.02)), { order: 2.1, casts: false })
  }
  const belt = physical({ color: '#24150a', roughness: 0.62 })
  it.strap(vector(7, 5.6, at(7, 5.6)), [6, 7], [1.3, 0.16], belt)
  it.strap(vector(6.6, -0.6, at(6.6, -0.6)), [-3.6, -4.2], [1.3, 0.16], belt)
}

/** A red nose of foam. */
function clown(it: Moulded) {
  const foam = drawn(256, 256, (pen) => {
    pen.fillStyle = '#9a9a9a'
    pen.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2600; i++) {
      pen.fillStyle = `rgba(0,0,0,${0.1 + 0.4 * own(i, 3)})`
      pen.beginPath()
      pen.arc(own(i, 1) * 256, own(i, 2) * 256, 0.6 + 1.6 * own(i, 4), 0, 7)
      pen.fill()
    }
  }, false)
  foam.repeat.set(4, 2)
  const ball = new THREE.SphereGeometry(2.15, 64, 48).scale(1, 0.96, 0.9)
  it.add(physical({ color: '#b30d12', roughness: 0.8, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ff6a5a'), bumpMap: foam, bumpScale: 1.6 }), ball.translate(0, 0.55, 13))
}

const MADE: Record<Mould, (it: Moulded) => void> = { respirator, shield: visor, carnival, half, plague, clown }

export function mould(name: Mould, head: Head): { root: THREE.Group; follow: () => void } {
  const it = new Moulded(head)
  MADE[name](it)
  it.done()
  return it
}
