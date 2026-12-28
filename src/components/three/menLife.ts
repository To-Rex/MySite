import * as THREE from 'three'
import { CHOICES, type Face } from '@/lib/men'
import { POSES, type Mouth } from '@/lib/lips'
import { menFacesFile, menFoldsFile, menLidsFile, menSpeechFile } from '@/lib/menFiles'
import { MIEN, SMILES, createMien, type Mien } from '@/lib/mien'
import { finite } from '@/lib/scroll'
import { hearsNow, saidNow, voiceNow, type VoiceState } from '@/lib/voice'
import { EYES_AT, FOLDS, FORWARD, LIDS, LASHES, LOOKED_AT, VISITOR, lidPoints, lookAt, paint, still, strands, unpack, type Figure, type Grown, type Tables } from './menFigure'
import type { Vec } from './menMath'
import { MOVE, alive, fleshShade } from './menMove'

/**
 * What makes the portrait a person: it blinks, breathes, looks at whoever is
 * looking, and makes the faces its subject made for the camera (README → The
 * /men page). Its file comes after the head's, which is on the page by then.
 *
 * A shape is how far every corner goes from the face at rest; a face is one or
 * more of them, each so much. They are added up here and not on the graphics
 * card, because the lashes, the lids' shade on the eyes and the brows have to
 * know where the skin has gone.
 */

const FACES = CHOICES.face
type Made = Exclude<Face, 'calm'>
const EYES = ['eyeBlink_L', 'eyeBlink_R', 'eyeHalf_L', 'eyeHalf_R', 'up', 'down'] as const
const MADE = FACES.filter((face): face is Made => face !== 'calm')
type Shape = (typeof EYES)[number] | 'brows' | 'wince' | Made
const SHAPES: Shape[] = [...EYES, 'brows', 'wince', ...MADE]
type Part = Shape | `in_${Made}` | 'mouth' | 'mouthTone' | 'mouthIndex' | 'wall' | 'browsOn' | 'lashesOn' | 'lashesShut' | 'lashesMore' | 'lids' | 'lidsLaid'
type Weights = Partial<Record<Shape | Face | keyof Mouth | keyof Mien, number>>

interface LifeFile extends Tables<Part> {
  /** What one step of a shape's first three numbers is in centimetres, and one of the fourth in light. */
  step: number
  tone: number
}

/** How far each face lets a lid come down in a blink, for some have it half way already; and how the head is held in it. */
export const HELD: Record<Face, { shut: number; pitch: number; roll?: number }> = {
  calm: { shut: 1, pitch: 0 },
  smile: { shut: 0.92, pitch: -0.01, roll: 0.02 },
  broad: { shut: 0.85, pitch: -0.02, roll: 0.02 },
  laugh: { shut: 0.88, pitch: -0.09, roll: -0.03 },
  bared: { shut: 0.88, pitch: -0.05 },
  open: { shut: 1, pitch: -0.07 },
  tongue: { shut: 1, pitch: -0.07 },
  stern: { shut: 0.93, pitch: 0.07 },
}

/** How much of each is left in a conversation, for nobody talks with their mouth wide open; and how much room it leaves for what goes with the words (`mien.ts`). */
const TALKING: Record<Face, [number, number]> = {
  calm: [1, 1],
  smile: [0.5, 0.75],
  broad: [0.35, 0.6],
  laugh: [0.3, 0.6],
  bared: [0.12, 0.8],
  open: [0, 1],
  tongue: [0, 1],
  stern: [0.8, 0.6],
}

/**
 * What comes at an eye, in centimetres from the middle of its lids: nearer than the first they are shut, farther than
 * the second they are open again, and up to the third it is wary of it, with its eyes narrowed.
 */
const POKED = [2.1, 3.3, 5] as const
/** So many seconds ahead it sees it coming. */
const SEES = 0.09

/** A surface that changes its shape, with the light on it. */
class Flesh {
  readonly at: Float32Array
  /** The same by the shapes alone, before `after` moved any. */
  readonly shaped: Float32Array
  readonly shift: Float32Array
  private tilt: Float32Array
  private moves = new Map<string, { where: Uint16Array; by: Int16Array }>()
  /** Corners in the same place, on the two sides of a seam of the picture, are one corner to the light. */
  private same: Uint16Array
  private flat: Float32Array
  private round: Float32Array
  private gone: Float32Array
  private stirred: Uint8Array
  private attributes: THREE.BufferAttribute[]

  constructor(
    geometry: THREE.BufferGeometry,
    private rest: Float32Array,
    private index: Uint16Array,
    private step: number,
    private tone: number,
  ) {
    this.at = rest.slice()
    this.shaped = rest.slice()
    this.attributes = [geometry.attributes.shift as THREE.BufferAttribute, geometry.attributes.tilt as THREE.BufferAttribute]
    this.shift = this.attributes[0]!.array as Float32Array
    this.tilt = this.attributes[1]!.array as Float32Array
    const corners = rest.length / 3
    this.same = new Uint16Array(corners)
    const first = new Map<string, number>()
    for (let i = 0; i < corners; i++) {
      const key = `${rest[i * 3]},${rest[i * 3 + 1]},${rest[i * 3 + 2]}`
      if (!first.has(key)) first.set(key, i)
      this.same[i] = first.get(key)!
    }
    this.flat = new Float32Array(index.length)
    this.round = new Float32Array(rest.length)
    this.gone = new Float32Array(rest.length)
    this.stirred = new Uint8Array(corners)
    for (let t = 0; t < index.length; t += 3) {
      this.face(rest, t, this.flat, t)
      for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) this.round[this.same[index[t + k]!]! * 3 + c]! += this.flat[t + c]!
    }
  }

  /** What a triangle adds to the normals of its corners: a vector across it, as long as it is large. */
  private face(at: Float32Array, t: number, into: Float32Array, o: number) {
    const a = this.index[t]! * 3
    const b = this.index[t + 1]! * 3
    const c = this.index[t + 2]! * 3
    const ux = at[b]! - at[a]!
    const uy = at[b + 1]! - at[a + 1]!
    const uz = at[b + 2]! - at[a + 2]!
    const vx = at[c]! - at[a]!
    const vy = at[c + 1]! - at[a + 1]!
    const vz = at[c + 2]! - at[a + 2]!
    into[o] = uy * vz - uz * vy
    into[o + 1] = uz * vx - ux * vz
    into[o + 2] = ux * vy - uy * vx
  }

  /** A shape: what it does to each corner, of which one that is `held` goes only so much of the way. */
  learn(name: string, table: Uint16Array<ArrayBuffer>, held: (at: Vec) => number = () => 1) {
    const all = new Int16Array(table.buffer).map((v, i, own) => (v && i % 4 < 3 ? v * held(this.rested((i - (i % 4)) / 4)) : own[i]!))
    const where: number[] = []
    for (let i = 0; i < all.length; i += 4) if (all[i] || all[i + 1] || all[i + 2] || all[i + 3]) where.push(i / 4)
    const by = new Int16Array(where.length * 4)
    where.forEach((i, k) => by.set(all.subarray(i * 4, i * 4 + 4), k * 4))
    this.moves.set(name, { where: Uint16Array.from(where), by })
  }

  /** The corners a shape moves. */
  touched = (name: string) => this.moves.get(name)!.where

  /** For whoever moves a corner in `after`. */
  stir = (i: number) => void (this.stirred[i] = 1)

  rested = (i: number): Vec => [this.rest[i * 3]!, this.rest[i * 3 + 1]!, this.rest[i * 3 + 2]!]

  private now = new Float32Array(3)

  /** Every shape so much, and then whatever `after` still has to say about where a corner is. */
  bend(weights: Record<string, number | undefined>, after?: () => void) {
    const { shift, at, rest, stirred, index, same, gone, flat, round, tilt, now } = this
    shift.fill(0)
    stirred.fill(0)
    for (const [name, { where, by }] of this.moves) {
      const much = weights[name]
      if (!much) continue
      const step = much * this.step
      const tone = much * this.tone
      for (let k = 0, o = 0; k < where.length; k++, o += 4) {
        const i = where[k]!
        stirred[i] = 1
        shift[i * 4]! += by[o]! * step
        shift[i * 4 + 1]! += by[o + 1]! * step
        shift[i * 4 + 2]! += by[o + 2]! * step
        shift[i * 4 + 3]! += by[o + 3]! * tone
      }
    }
    this.settle(this.shaped)
    after?.()
    this.settle(at)
    // Only what the triangles that moved add to the light is worked out again.
    gone.fill(0)
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t]!
      const b = index[t + 1]!
      const c = index[t + 2]!
      if (!(stirred[a]! | stirred[b]! | stirred[c]!)) continue
      this.face(at, t, now, 0)
      const x = now[0]! - flat[t]!
      const y = now[1]! - flat[t + 1]!
      const z = now[2]! - flat[t + 2]!
      for (let k = 0; k < 3; k++) {
        const o = same[index[t + k]!]! * 3
        gone[o]! += x
        gone[o + 1]! += y
        gone[o + 2]! += z
      }
    }
    for (let i = 0, v = 0; i < rest.length; i += 3, v++) {
      const o = same[v]! * 3
      if (gone[o] === 0 && gone[o + 1] === 0 && gone[o + 2] === 0) {
        tilt[i] = tilt[i + 1] = tilt[i + 2] = 0
        continue
      }
      const rx = round[o]!
      const ry = round[o + 1]!
      const rz = round[o + 2]!
      const x = rx + gone[o]!
      const y = ry + gone[o + 1]!
      const z = rz + gone[o + 2]!
      const was = 1 / (Math.sqrt(rx * rx + ry * ry + rz * rz) + 1e-12)
      const is = 1 / (Math.sqrt(x * x + y * y + z * z) + 1e-12)
      tilt[i] = x * is - rx * was
      tilt[i + 1] = y * is - ry * was
      tilt[i + 2] = z * is - rz * was
    }
    for (const attribute of this.attributes) attribute.needsUpdate = true
  }

  private settle(into: Float32Array) {
    const { rest, shift } = this
    for (let i = 0, o = 0; i < rest.length; i += 3, o += 4) {
      into[i] = rest[i]! + shift[o]!
      into[i + 1] = rest[i + 1]! + shift[o + 1]!
      into[i + 2] = rest[i + 2]! + shift[o + 2]!
    }
  }

  /** The whole normal at rest, for a surface whose file has none. */
  normals(): Float32Array<ArrayBuffer> {
    const out = new Float32Array(this.rest.length)
    for (let i = 0, v = 0; i < out.length; i += 3, v++) {
      const o = this.same[v]! * 3
      const size = Math.hypot(this.round[o]!, this.round[o + 1]!, this.round[o + 2]!) + 1e-12
      for (let c = 0; c < 3; c++) out[i + c] = this.round[o + c]! / size
    }
    return out
  }
}

/** Three directions at a triangle, the first along its side and the last out of it, one after another. */
function frame(at: Float32Array, a: number, b: number, c: number, into: Float32Array) {
  let ux = at[b * 3]! - at[a * 3]!
  let uy = at[b * 3 + 1]! - at[a * 3 + 1]!
  let uz = at[b * 3 + 2]! - at[a * 3 + 2]!
  const vx = at[c * 3]! - at[a * 3]!
  const vy = at[c * 3 + 1]! - at[a * 3 + 1]!
  const vz = at[c * 3 + 2]! - at[a * 3 + 2]!
  let nx = uy * vz - uz * vy
  let ny = uz * vx - ux * vz
  let nz = ux * vy - uy * vx
  const u = 1 / (Math.hypot(ux, uy, uz) + 1e-9)
  const n = 1 / (Math.hypot(nx, ny, nz) + 1e-9)
  ux *= u
  uy *= u
  uz *= u
  nx *= n
  ny *= n
  nz *= n
  into[0] = ux
  into[1] = uy
  into[2] = uz
  into[3] = ny * uz - nz * uy
  into[4] = nz * ux - nx * uz
  into[5] = nx * uy - ny * ux
  into[6] = nx
  into[7] = ny
  into[8] = nz
}

/**
 * Hairs carried by the skin: each stands in one triangle, and keeps its place and its lean there. Where a lid only gives
 * way to the eye turning under it, a lash goes out with the lid and leans as it did: the triangle at its root is so
 * small that it tips over there, and would stand the lash on end. For how the lashes hang when the lid is down there is
 * no telling from that triangle either: `hung` has it, each of its three points from the skin it stands in, in steps of `step`.
 */
class Carried {
  private own: Float32Array
  /** How much a root goes with the second and the third corner of its triangle. */
  private share: Float32Array
  private points: Uint16Array
  private buffer: THREE.InstancedInterleavedBuffer
  private axes = new Float32Array(9)

  constructor(
    { points, mesh }: Grown,
    private on: Uint16Array,
    private index: Uint16Array,
    private skin: Flesh,
    private low: Vec,
    private span: number,
    private hung?: Int16Array,
    private step = 0,
  ) {
    this.points = points
    this.buffer = ((mesh.geometry as THREE.InstancedBufferGeometry).attributes.root as THREE.InterleavedBufferAttribute).data as THREE.InstancedInterleavedBuffer
    this.buffer.setUsage(THREE.DynamicDrawUsage)
    this.own = new Float32Array(points.length)
    this.share = new Float32Array(on.length * 2)
    for (let hair = 0; hair < on.length; hair++) {
      const [a, b, c] = this.corners(hair)
      frame(skin.at, a, b, c, this.axes)
      const inFrame = (at: (i: number) => number) => [0, 1, 2].map((j) => [0, 1, 2].reduce((sum, i) => sum + (at(i) - skin.at[a * 3 + i]!) * this.axes[j * 3 + i]!, 0)) as Vec
      for (let k = 0; k < 3; k++) this.own.set(inFrame((i) => low[i]! + (points[hair * 9 + k * 3 + i]! / 65535) * span), hair * 9 + k * 3)
      const [long] = inFrame((i) => skin.at[b * 3 + i]!)
      const [over, high] = inFrame((i) => skin.at[c * 3 + i]!)
      const third = THREE.MathUtils.clamp(this.own[hair * 9 + 1]! / high, 0, 1)
      this.share.set([THREE.MathUtils.clamp((this.own[hair * 9]! - third * over) / long, 0, 1 - third), third], hair * 2)
    }
  }

  private corners = (hair: number) => {
    const t = this.on[hair]! * 3
    return [this.index[t]!, this.index[t + 1]!, this.index[t + 2]!] as const
  }

  /** `down` is how far the lids are shut. */
  follow(down: number) {
    const { axes, own, share, points, skin, low, span, hung, step } = this
    const stay = hung ? 1 - down : 1
    const { shift, at, shaped } = skin
    const out = this.buffer.array as Uint16Array
    const moved = (i: number) => shift[i * 4] !== 0 || shift[i * 4 + 1] !== 0 || shift[i * 4 + 2] !== 0
    for (let hair = 0; hair < this.on.length; hair++) {
      const [a, b, c] = this.corners(hair)
      const o = hair * 9
      if (!(moved(a) || moved(b) || moved(c))) {
        for (let i = 0; i < 9; i++) out[o + i] = points[o + i]!
        continue
      }
      frame(shaped, a, b, c, axes)
      const second = share[hair * 2]!
      const third = share[hair * 2 + 1]!
      for (let i = 0; i < 3; i++) {
        const [p, q, r] = [a * 3 + i, b * 3 + i, c * 3 + i]
        const pushed = (at[p]! - shaped[p]!) * (1 - second - third) + (at[q]! - shaped[q]!) * second + (at[r]! - shaped[r]!) * third
        // The skin at its root: all there is to go by for how a lash hangs, as the lean it has is told from the triangle's first corner.
        const skinned = stay === 1 ? 0 : (shaped[q]! - shaped[p]!) * second + (shaped[r]! - shaped[p]!) * third
        for (let k = 0; k < 9; k += 3) {
          const lean = own[o + k]! * axes[i]! + own[o + k + 1]! * axes[3 + i]! + own[o + k + 2]! * axes[6 + i]!
          const v = shaped[p]! + pushed + (stay === 1 ? lean : lean * stay + (skinned + hung![o + k + i]! * step) * down)
          out[o + k + i] = Math.min(65535, Math.max(0, ((v - low[i]!) / span) * 65535))
        }
      }
    }
    this.buffer.needsUpdate = true
  }
}

/** The clear dome over the iris stands out this far from the ball: `eyeGeometry` says the same. */
const dome = (across: number) => 0.17 * Math.max(0, 1 - (across / 0.655) ** 2) ** 1.25

/** One eye: which way it looks, and the lids that go over it. */
class Look {
  private centre: THREE.Vector3
  private turned = new THREE.Quaternion()
  private gaze = new THREE.Vector3()
  private rims: { at: Uint16Array; rest: Vec[]; own: THREE.Vector3[] }[]
  private near: Uint16Array
  private spare: Float32Array
  private wetRest: Float32Array

  constructor(
    private eye: Figure['eyes'][number],
    private its: Figure['file']['eyes'][number],
    lids: [Uint16Array, Uint16Array],
    private skin: Flesh,
    blink: Uint16Array,
  ) {
    const { center, upper, lower } = its
    this.centre = new THREE.Vector3(...center)
    this.rims = [
      { at: lids[0], rest: upper, own: eye.lids.upper.value },
      { at: lids[1], rest: lower, own: eye.lids.lower.value },
    ]
    this.wetRest = ((eye.wet.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array).slice()
    // The corners that can lie on the dome, and how far into it they are let to be, which is as far as they are at rest.
    this.near = blink.filter((i) => Math.hypot(...[0, 1, 2].map((c) => skin.at[i * 3 + c]! - center[c]!)) < 1.9)
    lookAt(its, LOOKED_AT, this.turned)
    this.spare = Float32Array.from(this.near, (i) => Math.max(0, this.under(i)))
    this.turned.copy(eye.ball.quaternion)
  }

  private p = new THREE.Vector3()

  /** How far a corner of the lid is below the surface of the eye, as it is turned now. */
  private under(i: number, shift?: Float32Array) {
    const { at } = this.skin
    this.p.set(at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!)
    if (shift) this.p.fromArray(this.skin.rested(i)).add(this.q.set(shift[i * 4]!, shift[i * 4 + 1]!, shift[i * 4 + 2]!))
    this.p.sub(this.centre)
    const far = this.p.length()
    const ahead = this.p.dot(this.gaze.copy(FORWARD).applyQuaternion(this.turned))
    if (ahead <= 0) return -1
    return 1.5 + dome(Math.sqrt(Math.max(0, far * far - ahead * ahead)) * (1.5 / far)) + 0.025 - far
  }

  private q = new THREE.Vector3()

  /** Looks at a place, told as the head has it. */
  at(place: THREE.Vector3) {
    this.eye.ball.quaternion.copy(lookAt(this.its, place, this.turned))
  }

  /** The lids give way to the dome where it has turned under them. */
  give() {
    const { shift } = this.skin
    for (let k = 0; k < this.near.length; k++) {
      const i = this.near[k]!
      const out = this.under(i, shift) - this.spare[k]!
      if (out <= 0) continue
      const size = out / this.p.length()
      shift[i * 4]! += this.p.x * size
      shift[i * 4 + 1]! += this.p.y * size
      shift[i * 4 + 2]! += this.p.z * size
      this.skin.stir(i)
    }
  }

  /** Tells the eye where its lids are now, and lays the wet line along the lower one. */
  tell() {
    const { shift } = this.skin
    const back = this.turned.clone().invert()
    for (const { at, rest, own } of this.rims) {
      lidPoints(rest.length).forEach((from, k) => {
        const i = at[from]! * 4
        own[k]!.set(...rest[from]!).add(this.q.set(shift[i]!, shift[i + 1]!, shift[i + 2]!)).sub(this.centre).applyQuaternion(back)
      })
    }
    const nose = this.eye.lids.nose.value
    nose.set(-Math.sign(this.centre.x), -0.12, 0.35).applyQuaternion(back).normalize()
    const { at } = this.rims[1]!
    const position = this.eye.wet.geometry.attributes.position as THREE.BufferAttribute
    const out = position.array as Float32Array
    const ring = out.length / 3 / 41
    for (let i = 0; i < out.length / 3; i++) {
      const along = (Math.floor(i / ring) / 40) * (at.length - 1)
      const from = Math.min(at.length - 2, Math.floor(along))
      for (let c = 0; c < 3; c++) {
        const a = shift[at[from]! * 4 + c]!
        out[i * 3 + c] = this.wetRest[i * 3 + c]! + a + (shift[at[from + 1]! * 4 + c]! - a) * (along - from)
      }
    }
    position.needsUpdate = true
  }
}

/** Teeth, gums, tongue and cheeks from within: all wet, and lit only as far as the lips let the light in. */
function mouthMaterial(): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({ roughness: 0.3, ior: 1.42, envMapIntensity: 0.8, side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 tone;\nvarying vec4 vTone;\nvarying float vOpen;\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTone = tone;\nvOpen = shift.w;\nvRest = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec4 vTone;
        varying float vOpen;
        varying vec3 vRest;
        float speck(vec3 p) { return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.72))) * 43758.5453); }
        float grainy(vec3 p) {
          vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(speck(p), speck(p + vec3(1, 0, 0)), f.x), mix(speck(p + vec3(0, 1, 0)), speck(p + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(speck(p + vec3(0, 0, 1)), speck(p + vec3(1, 0, 1)), f.x), mix(speck(p + vec3(0, 1, 1)), speck(p + 1.0), f.x), f.y), f.z);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        // 1: a tooth, 2: the tongue, whose top is a carpet of small bumps, 0 and 3: gums and cheeks.
        float tooth = step(abs(vTone.w - 1.0), 0.3), tongue = step(abs(vTone.w - 2.0), 0.3);
        float bumps = grainy(vRest * vec3(16.0, 16.0, 13.0));
        diffuseColor.rgb = vTone.rgb * mix(1.0, 0.9 + 0.2 * bumps, tongue) * mix(1.0, 0.94 + 0.12 * grainy(vRest * 5.0), 1.0 - tooth);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(0.34, 0.42 - 0.2 * bumps, tongue), 0.22, tooth);')
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        float open = clamp(vOpen, 0.0, 1.0);
        // Light that gets in goes about in there, off one red thing on to the next.
        reflectedLight.indirectDiffuse *= pow(vec3(open), vec3(0.8, 1.05, 1.05));
        reflectedLight.directDiffuse *= smoothstep(0.0, 0.45, open);
        reflectedLight.indirectSpecular *= open * open;
        reflectedLight.directSpecular *= smoothstep(0.08, 0.4, open);`,
      )
  }
  return material
}

/** The neck in a collar stays in it, whatever the jaw does over it: how free the skin is, from just above where the highest of them ends. */
const collared = ([, y, z]: Vec) => THREE.MathUtils.smoothstep(0.86 * (y + 12.2 + 0.59 * (z - 4.5)), 0.2, 3.2)

const ease = (x: number) => x * x * (3 - 2 * x)
/** How far to the side a direction goes, and how far up. */
const way = ({ x, y, z }: THREE.Vector3) => [finite(Math.atan2(x, z)), finite(Math.atan2(y, Math.hypot(x, z)))] as const
const between = (low: number, high: number) => low + Math.random() * (high - low)

export interface Watcher {
  /** What there is to look at: whoever looks, or what they point to. */
  at: THREE.Vector3
  face: Face
  /** The line along which something is held out at it: a pointer, or a finger. */
  poke?: THREE.Ray | null
  /** How far it shuts its left eye and its right one because it wants to. */
  lids?: readonly [number, number] | null
  /** What its face does because it was told to, on top of what goes with its words; and whether the face it makes is one it was told to make. */
  mien?: Partial<Mien> | null
  told?: boolean
  /** How the head is held for what the rest of it does: bent, turned and tilted, and how far it slides aside on the neck. */
  bow?: readonly [number, number, number, number]
}

export interface Life {
  /** One step on. Says whether the face has changed so that its shadows are out of date. */
  live: (delta: number, watcher: Watcher) => boolean
  /** With motion reduced: the face asked for, at once, and the eyes as high as whoever looks. Nothing else. */
  pose: (face: Face, at: THREE.Vector3) => void
  /** Until this is done it talks with its mouth shut. Begins by itself with a conversation, and again with the next if it fails. */
  learnToTalk: () => Promise<void>
}

export async function createLife(figure: Figure): Promise<Life> {
  const [file, folds, asleep] = await Promise.all([unpack<LifeFile>(menFacesFile()), paint(menFoldsFile()), paint(menLidsFile())])
  folds.colorSpace = THREE.NoColorSpace
  FOLDS.folds.value = folds
  LIDS.lids.value = asleep
  const { low, span } = figure.file

  // ---- the skin, and the wall behind the lips, which was there so that nobody could look in between them, gone
  const headIndex = figure.file.part('headIndex')
  const drawn = figure.head.geometry.index!
  for (const t of file.part('wall')) (drawn.array as Uint16Array).fill(0, t * 3, t * 3 + 3)
  drawn.needsUpdate = true
  const skin = new Flesh(figure.head.geometry, figure.rest(), headIndex, file.step, file.tone)
  for (const name of SHAPES) skin.learn(name, file.part(name), collared)

  // ---- the picture of the shut lids, on the skin that shows it
  const on = file.part('lidsLaid')
  const laid = figure.head.geometry.attributes.laid as THREE.BufferAttribute
  for (let i = 0; i < on.length; i += 4) for (let c = 0; c < 3; c++) laid.array[on[i]! * 3 + c] = on[i + 1 + c]! / 32767
  laid.needsUpdate = true

  // ---- the mouth
  const inside = new THREE.BufferGeometry()
  const rest = Float32Array.from(file.part('mouth'), (v) => (v / 32767) * 40 - 20)
  const mouthIndex = file.part('mouthIndex')
  inside.setAttribute('position', new THREE.BufferAttribute(rest, 3))
  inside.setAttribute('tone', new THREE.BufferAttribute(Float32Array.from(file.part('mouthTone'), (v, i) => (i % 4 === 3 ? v : v / 1000)), 4))
  inside.setIndex(new THREE.BufferAttribute(mouthIndex, 1))
  still(inside)
  const mouth = new Flesh(inside, rest, mouthIndex, file.step, file.tone)
  inside.setAttribute('normal', new THREE.BufferAttribute(mouth.normals(), 3))
  for (const face of MADE) mouth.learn(face, file.part(`in_${face}`))
  const teeth = new THREE.Mesh(inside, alive(mouthMaterial(), 'mouth', true))
  teeth.customDepthMaterial = fleshShade()
  teeth.castShadow = teeth.receiveShadow = true
  // Behind closed lips there is nothing to draw.
  teeth.visible = false
  figure.root.add(teeth)
  figure.surfaces = () => (teeth.visible ? [skin.at, mouth.at] : [skin.at])

  // ---- what goes with the skin
  const hairs = [
    new Carried(figure.tufts.brows, file.part('browsOn'), headIndex, skin, low, span),
    new Carried(figure.tufts.lashes, file.part('lashesOn'), headIndex, skin, low, span, new Int16Array(file.part('lashesShut').buffer), file.step),
  ]
  // Those there are only when the lids are down: as long as nothing before that.
  const more = file.part('lashesMore')
  const many = more.length / 12
  const roots = new Uint16Array(many * 9)
  for (let hair = 0; hair < many; hair++) {
    const [a, b, c] = [0, 1, 2].map((k) => skin.rested(headIndex[more[hair * 12]! * 3 + k]!)) as [Vec, Vec, Vec]
    const [second, third] = [more[hair * 12 + 1]! / 1000, more[hair * 12 + 2]! / 1000]
    for (let i = 0; i < 9; i++) {
      const c3 = i % 3
      roots[hair * 9 + i] = ((a[c3]! + (b[c3]! - a[c3]!) * second + (c[c3]! - a[c3]!) * third - low[c3]!) / span) * 65535
    }
  }
  const lashes = strands(figure.file, roots.slice(), LASHES)
  figure.root.add(lashes)
  const signed = new Int16Array(more.buffer)
  hairs.push(new Carried({ points: roots, mesh: lashes }, more.filter((_, i) => i % 12 === 0), headIndex, skin, low, span, signed.filter((_, i) => i % 12 > 2), file.step))
  const lids = file.part('lids')
  let read = 0
  const looks = figure.eyes.map((eye, k) => {
    const its = figure.file.eyes[k]!
    const take = (count: number) => lids.slice(read, (read += count))
    return new Look(eye, its, [take(its.upper.length), take(its.lower.length)], skin, skin.touched(its.center[0] > 0 ? 'eyeBlink_L' : 'eyeBlink_R'))
  })

  // ---- how it stands
  const much = Object.fromEntries(FACES.map((face) => [face, face === 'calm' ? 1 : 0])) as Record<Face, number>
  const blink = { in: between(1.5, 3), at: -1, since: 0 }
  const glance = { in: 0.8, x: 0, y: 0 }
  // The head and the lids are at rest as they were for what the eyes looked at then.
  const [, LEVEL] = way(LOOKED_AT.clone().sub(EYES_AT))
  const [, AHEAD] = way(VISITOR.clone().sub(EYES_AT))
  const LENS = LOOKED_AT.distanceTo(EYES_AT)
  const eyes = { x: 0, y: AHEAD }
  const head = { x: 0, y: 0, roll: 0 }
  const lift = { value: 0, to: 0, in: 4 }
  const extra = Object.fromEntries(MIEN.map((name) => [name, 0])) as Mien
  /** Something is about to get into its eye: how far that is and was, how far the lids are down for it, how much it shies away, and to which side. */
  const flinch = { far: Infinity, for: 0, shut: 0, much: 0, side: 0 }
  /** How far each eye is shut because it wants it to be. */
  const shuts: [number, number] = [0, 0]
  /** What it does in a conversation. */
  const mien = createMien()
  // Whoever is quick has begun a conversation before any of this was here: it hears of it on its first step.
  let state: VoiceState = 'off'
  const lips = Object.fromEntries(POSES.map((pose) => [pose, 0])) as Mouth
  let [canSay, worn] = [false, '']
  let learning: Promise<void> | undefined
  const learnToTalk = () =>
    (learning ??= learn().catch((error: unknown) => {
      learning = undefined
      console.warn(error)
    }))
  const learn = async () => {
    const file = await unpack<Tables<keyof Mouth | keyof Mien | `in_${keyof Mouth | keyof Mien}`>>(menSpeechFile())
    for (const pose of POSES) {
      skin.learn(pose, file.part(pose), collared)
      mouth.learn(pose, file.part(`in_${pose}`))
    }
    for (const name of MIEN) skin.learn(name, file.part(name), collared)
    for (const name of SMILES) mouth.learn(name, file.part(`in_${name}`))
    canSay = true
  }
  let clock = Math.random() * 100
  let drawnAs = ''
  const nod = MOVE.nod.value
  const PIVOT = new THREE.Vector3(0, -6.5, -1.5)
  const turn = new THREE.Matrix4()
  const euler = new THREE.Euler(0, 0, 0, 'YXZ')
  const aim = new THREE.Vector3()
  /** As far up and down as eyes go. */
  const raised = (y: number) => THREE.MathUtils.clamp(y, LEVEL - 0.3, LEVEL + 0.26)
  /** Both of them on the place that far off where they are turned to; but none nearer than the lens of the photographs, or they cross. */
  const aimed = (far: number) => {
    aim.set(Math.sin(eyes.x) * Math.cos(eyes.y), Math.sin(eyes.y), Math.cos(eyes.x) * Math.cos(eyes.y)).multiplyScalar(Math.max(LENS, finite(far, 50))).add(EYES_AT)
    looks.forEach((look) => look.at(aim))
  }

  /** Puts the shapes where they are asked to be, if that is anywhere else than where they are. */
  const shape = (weights: Weights): boolean => {
    const key = Object.values(weights).map((w) => Math.round(w * 500)).join() + looksKey()
    if (key === drawnAs) return false
    drawnAs = key
    skin.bend(weights, () => looks.forEach((look) => look.give()))
    const down = (LIDS.shut.value = weights.eyeBlink_L ?? 0)
    hairs.forEach((hair) => hair.follow(down))
    lashes.visible = down > 0.02
    // A smile with the lips closed folds the cheeks half as much as one that shows the teeth.
    const { smileL = 0, smileR = 0, frown = 0, nose = 0, browL = 0, browR = 0, inner = 0, brows = 0 } = weights
    FOLDS.folded.value.set(
      Math.min(1.2, much.broad + much.smile * 0.45 + (smileL + smileR) * 0.55),
      much.laugh,
      Math.min(1, much.bared + 0.45 * flinch.much + 0.35 * frown + 0.3 * nose),
      THREE.MathUtils.clamp(0.6 * (browL + browR) + 0.4 * inner + brows - 0.12, 0, 1),
    )
    looks.forEach((look) => look.tell())
    return true
  }
  const looksKey = () => `${Math.round(eyes.x * 400)},${Math.round(eyes.y * 400)}`
  const within = (mine?: Mien) => {
    teeth.visible = FACES.some((face) => face !== 'calm' && face !== 'smile' && face !== 'stern' && much[face] > 0.002) || POSES.some((pose) => lips[pose] > 0.002)
    if (teeth.visible) mouth.bend({ ...much, ...lips, ...mine })
  }

  /** Listens, thinks and says as the conversation goes. */
  const converse = (dt: number) => {
    const now = voiceNow().state
    if (state === 'off' && now !== 'off') void learnToTalk()
    state = now
    const said = saidNow()
    const manner = mien.step(dt, state, said, hearsNow())
    let moving = false
    for (const pose of POSES) {
      // A laugh shows the teeth, however little there is to be heard of it.
      const grin = pose === 'part' ? 0.6 * manner.laugh : pose === 'jaw' ? 0.18 * manner.laugh : 0
      // A mouth is opened wide for a shout, and hardly for a whisper.
      const wide = pose === 'jaw' ? 1 + 0.45 * manner.shouts - 0.35 * manner.whispers : pose === 'part' ? 1 + 0.3 * manner.shouts : 1
      const to = canSay ? finite(Math.max(wide * (said?.mouth[pose] ?? 0), grin * (1 - (said?.mouth.press ?? 0)))) : 0
      const next = lips[pose] + (to - lips[pose]) * (1 - Math.exp(-dt * 42))
      lips[pose] = to === 0 && next < 0.002 ? 0 : next
      moving ||= lips[pose] > 0
    }
    const wears = MIEN.map((name) => Math.round(manner.face[name] * 150)).join()
    moving ||= wears !== worn
    worn = wears
    mute = said ? 0 : mute + dt
    return { manner, moving }
  }
  let spoke = false
  /** For how long nothing has been said: nobody talks with their tongue out, and it is out again when they have. */
  let mute = Infinity

  /** How far the line passes from the nearer eye, of those that can be seen along it. */
  const passes = ({ origin, direction }: THREE.Ray) => {
    let nearest = Infinity
    for (const { center } of figure.file.eyes) {
      const front = aim.set(center[0], center[1], center[2] + 1.5).applyMatrix4(nod).sub(origin)
      const along = front.dot(direction)
      // From the side the farther eye is behind the nose, and from behind there is neither.
      if (FORWARD.dot(direction) > -0.1 || along <= 0) continue
      const far = Math.sqrt(Math.max(0, front.lengthSq() - along * along))
      if (far >= nearest) continue
      nearest = far
      flinch.side = finite(origin.x + direction.x * along) > 0 ? 1 : -1
    }
    return finite(nearest, Infinity)
  }

  /** Shuts its eyes before something gets in, shies away from it, and trusts it again only by and by. */
  const shy = (dt: number, poke: THREE.Ray | null | undefined) => {
    const far = poke ? passes(poke) : Infinity
    const [near, clear, wary] = POKED
    const coming = dt > 0 && flinch.far < Infinity ? Math.min(0, (far - flinch.far) / dt) * SEES : 0
    flinch.far = far
    if (far < wary && far + coming < near) flinch.for = 0.14
    else if (far > clear) flinch.for -= dt
    const threat = flinch.for > 0 ? 1 : 0
    const squint = 0.34 * (1 - THREE.MathUtils.smoothstep(far, near, wary))
    const lid = Math.max(threat, squint)
    flinch.shut += (lid - flinch.shut) * (1 - Math.exp(-dt * (lid > flinch.shut ? 34 : 5.5)))
    const shies = threat || squint
    flinch.much += (shies - flinch.much) * (1 - Math.exp(-dt * (shies > flinch.much ? 15 : 3)))
    if (flinch.shut < 0.002) flinch.shut = 0
  }

  /** The lids go with an eye that looks up or down, as far as they are open. */
  const lidded = (open: number) => ({ up: Math.max(0, (eyes.y - LEVEL) / 0.36) * open, down: Math.max(0, (LEVEL - eyes.y) / 0.5) * open })

  const live = (delta: number, { at, face, poke, bow = [0, 0, 0, 0], lids: wants, mien: does, told }: Watcher): boolean => {
    const dt = finite(Math.min(Math.max(delta, 0), 0.25), 0)
    clock += dt

    const { manner, moving } = converse(dt)
    const talks = state !== 'off'

    // The face goes over into the next one, the quicker the farther it has to go.
    let changed = moving || spoke
    spoke = moving
    const [share, room] = talks && !(told && mute > 0.7) ? TALKING[face] : [1, 1]
    for (const name of FACES) {
      const to = face === 'calm' ? (name === 'calm' ? 1 : 0) : name === face ? share : name === 'calm' ? 1 - share : 0
      if (much[name] === to) continue
      changed = true
      const way = to - much[name]
      much[name] = Math.abs(way) < 0.004 ? to : much[name] + way * (1 - Math.exp(-dt * 7))
    }

    // Where to look, as long as the neck lets it.
    const [around, above] = way(aim.copy(at).sub(EYES_AT))
    // Past this it stops trying, and looks ahead again: a profile is for looking at.
    const cares = 1 - THREE.MathUtils.smoothstep(Math.abs(around), 0.75, 1.35)
    const yaw = THREE.MathUtils.clamp(around, -0.9, 0.9) * cares
    const pitch = THREE.MathUtils.clamp(above - LEVEL, -0.5, 0.5) * cares

    // The eyes get there at once and in jumps, the head a while after and only part of the way.
    if ((glance.in -= dt) < 0) Object.assign(glance, { in: between(0.35, 2.2), x: between(-0.022, 0.022), y: between(-0.014, 0.014) })
    const { with: heeds, nod: nods, aside } = manner
    const held = FACES.reduce((sum, name) => ({ shut: sum.shut + HELD[name].shut * much[name], pitch: sum.pitch + HELD[name].pitch * much[name], roll: sum.roll + (HELD[name].roll ?? 0) * much[name] }), { shut: 0, pitch: 0, roll: 0 })
    const slow = 1 - Math.exp(-dt * 2.6)
    head.x += (yaw * 0.42 + Math.sin(clock * 0.31) * 0.016 + Math.sin(clock * 0.83 + 1) * 0.006 + manner.yaw - head.x) * slow
    head.y += (pitch * 0.4 - held.pitch + Math.sin(clock * 0.43 + 2) * 0.01 - manner.pitch - head.y) * slow
    head.roll += (held.roll + Math.sin(clock * 0.37 + 4) * 0.012 + manner.roll - head.roll) * slow
    shy(dt, poke)
    const away = flinch.much * flinch.side
    euler.set(finite(nods - head.y - 0.05 * flinch.much + bow[0]), finite(head.x - 0.07 * away + bow[1]), finite(head.roll + 0.03 * away - bow[2]))
    nod.makeTranslation(PIVOT.x + finite(bow[3]), PIVOT.y, PIVOT.z).multiply(turn.makeRotationFromEuler(euler)).multiply(turn.makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z))
    // The rest of the way is for the eyes, which are in the head: where the place is for them, as that stands now.
    const [side, height] = way(aim.copy(at).applyMatrix4(turn.copy(nod).invert()).sub(EYES_AT))
    const far = aim.length()
    const x = THREE.MathUtils.clamp(side * cares + glance.x * (1 - 0.5 * heeds) + aside[0], -0.42, 0.42)
    const y = raised(THREE.MathUtils.lerp(AHEAD, height, cares) + glance.y + aside[1])
    const jump = Math.hypot(x - eyes.x, y - eyes.y)
    const quick = 1 - Math.exp(-dt * 38)
    eyes.x += (x - eyes.x) * quick
    eyes.y += (y - eyes.y) * quick
    // A long look somewhere else is mostly begun with a blink.
    if (jump > 0.25 && blink.at < 0 && blink.in < 4) blink.in = 0
    // And between two parts of a sentence, unless that has only just been.
    if (manner.blink && blink.since > 1.6) blink.in = 0
    aimed(far)

    let shut = 0
    if (blink.at < 0) {
      blink.since += dt
      if ((blink.in -= dt) <= 0) blink.at = 0
    } else {
      blink.at += dt
      const t = blink.at
      shut = t < 0.075 ? ease(t / 0.075) : t < 0.11 ? 1 : t < 0.29 ? 1 - ease((t - 0.11) / 0.18) : 0
      if (t >= 0.29) Object.assign(blink, { at: -1, since: 0, in: Math.random() < 0.12 ? 0.12 : between(2, 6.5) })
    }
    const mine = Object.fromEntries(MIEN.map((name) => [name, canSay ? finite(manner.face[name]) * room + (extra[name] += ((does?.[name] ?? 0) - extra[name]) * (1 - Math.exp(-dt * 9))) : 0])) as Mien
    shut = Math.max(shut, flinch.shut) * held.shut * (1 - 0.15 * mine.squint)
    // Lids that are shut are not wide open.
    mine.stare *= 1 - shut

    // The brows are never quite still.
    if ((lift.in -= dt) < 0) Object.assign(lift, { in: between(1.5, 6), to: Math.random() < 0.3 ? between(0.1, 0.28) : between(-0.04, 0.06) })
    lift.value += (lift.to * (0.3 + 0.7 * much.calm) - lift.value) * (1 - Math.exp(-dt * 5))

    // In over two seconds, out over two and a half, and a rest.
    const breath = (clock % 5) / 5
    MOVE.breath.value = finite(breath < 0.4 ? ease(breath / 0.4) : breath < 0.88 ? 1 - ease((breath - 0.4) / 0.48) : 0, 0)

    const [left, right] = shuts.map((is, side) => {
      const to = wants?.[side] ?? 0
      shuts[side] = Math.abs(to - is) < 0.002 ? to : is + (to - is) * (1 - Math.exp(-dt * (to > is ? 16 : 11)))
      return Math.max(shut, shuts[side]! * held.shut)
    }) as [number, number]
    // One eye alone is shut with the cheek under it, and the other brow goes up.
    const [only, sole] = [shuts[0] * (1 - shuts[1]), shuts[1] * (1 - shuts[0])]
    if (canSay && only + sole > 0) {
      mine.smileL += 0.3 * only
      mine.smileR += 0.3 * sole
      mine.browR += 0.3 * only
      mine.browL += 0.3 * sole
    }
    const half = (one: number) => 4 * one * (1 - one)
    const weights = { eyeBlink_L: left, eyeBlink_R: right, eyeHalf_L: half(left), eyeHalf_R: half(right), ...lidded(1 - Math.max(left, right)), brows: lift.value * (1 - flinch.much), wince: flinch.much, ...much, ...lips, ...mine }
    shape(weights)
    if (changed) {
      within(mine)
      figure.stirred()
    }
    return changed
  }

  const pose = (face: Face, at: THREE.Vector3) => {
    for (const name of FACES) much[name] = name === face ? 1 : 0
    Object.assign(eyes, { x: 0, y: raised(way(aim.copy(at).sub(EYES_AT))[1]) })
    aimed(aim.length())
    shape({ ...lidded(1), ...much })
    within()
    figure.stirred()
  }

  return { live, pose, learnToTalk }
}
