import * as THREE from 'three'
import { menWearFile } from '@/lib/menFiles'
import { unpack, type Tables } from './menFigure'
import type { Vec } from './menMath'

/**
 * The fingers of `/men`. They are bent here, as the hands hang, and what the arm
 * does with the hand comes after (menArms.ts). Which bones each corner of the
 * skin goes with was worked out once (tools/portrait/arms/fingers.py), and is
 * sent for when a finger is to move for the first time.
 */

interface HandsFile extends Tables<'on' | 'bones' | 'shares'> {
  /** The left hand and the right one: index, middle, ring and little finger and the thumb, three joints and the tip of each. */
  joints: [Vec[][], Vec[][]]
}

/**
 * How a hand is held: index, middle, ring and little finger, how far each is bent at its three joints, 0 for a straight
 * one, and how far it is spread; and the thumb: across the palm, down on to it and about itself, and how far its two ends are bent. Degrees.
 */
export interface Grip {
  fingers: readonly (readonly [number, number, number, number])[]
  thumb: readonly [number, number, number, number, number]
}

/** How the two of them hang (tools/portrait/arms/relaxed.py). */
const HANGS: readonly [Grip, Grip] = [
  { fingers: [[17, 24, 10, 12], [21, 30, 13, 4], [25, 33, 15, -5], [28, 30, 14, -20]], thumb: [0, 0, 0, 0, 0] },
  { fingers: [[20, 27, 12, 11], [24, 33, 15, 3], [28, 36, 17, -5], [31, 33, 16, -21]], thumb: [0, 0, 0, 0, 0] },
]
export const HANGING = HANGS[0]

/** Where the back of a hand that hangs looks, as the left one has it, and the way to its knuckles. */
const BACK = [new THREE.Vector3(0.6, 0, 0.8), new THREE.Vector3(0.64, 0, 0.77)] as const
const WAY = [new THREE.Vector3(0.075, -0.98, 0.165), new THREE.Vector3(0.045, -0.98, 0.15)] as const

const BONES = 16
const rad = THREE.MathUtils.degToRad

/** A turn about a place, after another. */
const about = (at: THREE.Vector3, turn: THREE.Quaternion, after: THREE.Matrix4) =>
  after.clone().multiply(new THREE.Matrix4().makeTranslation(at)).multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn)).multiply(new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z))

/** How thick they are, from the bone to the skin: a finger at each of its bones, the thumb at the two that are free, and the hand between wrist and knuckles, whose middle is a little under its bones. */
const THICK = { finger: [0.9, 0.86, 0.76], thumb: [0.96, 0.86], palm: 1.55, under: 0.45 }
/** So much skin gives way where two of them touch. */
const SOFT = 0.12

/** A bone with skin on it: from, to, and how thick. */
type Bone = readonly [THREE.Vector3, THREE.Vector3, number]

/** How far it is between the skins of two bones; less than nothing where one is in the other. */
export function apart([a, b, thick]: Bone, [c, d, wide]: Bone): number {
  const [ux, uy, uz, vx, vy, vz, wx, wy, wz] = [b.x - a.x, b.y - a.y, b.z - a.z, d.x - c.x, d.y - c.y, d.z - c.z, a.x - c.x, a.y - c.y, a.z - c.z]
  const [uu, uv, vv, uw, vw] = [ux * ux + uy * uy + uz * uz, ux * vx + uy * vy + uz * vz, vx * vx + vy * vy + vz * vz, ux * wx + uy * wy + uz * wz, vx * wx + vy * wy + vz * wz]
  const square = uu * vv - uv * uv
  const s0 = square > 1e-6 ? THREE.MathUtils.clamp((uv * vw - vv * uw) / square, 0, 1) : 0
  const t = THREE.MathUtils.clamp((uv * s0 + vw) / vv, 0, 1)
  const s = THREE.MathUtils.clamp((uv * t - uw) / uu, 0, 1)
  return Math.hypot(wx + s * ux - t * vx, wy + s * uy - t * vy, wz + s * uz - t * vz) - thick - wide
}

/** What the thumb's three bones do. */
function thumbOf(at: readonly THREE.Vector3[], back: THREE.Vector3, [across, on, roll, middle, end]: Grip['thumb']): THREE.Matrix4[] {
  let done = new THREE.Matrix4()
  return [0, 1, 2].map((i) => {
    const along = at[i + 1]!.clone().sub(at[i]!).normalize()
    const down = back.clone().cross(along).normalize()
    const turn = new THREE.Quaternion()
    if (i === 0) turn.setFromAxisAngle(back, rad(across)).multiply(new THREE.Quaternion().setFromAxisAngle(down, rad(-on))).multiply(new THREE.Quaternion().setFromAxisAngle(along, rad(roll)))
    // The thumb's own hinge is not the fingers': it shuts across the palm.
    else turn.setFromAxisAngle(along.clone().cross(new THREE.Vector3().crossVectors(along, down)).normalize().lerp(back.clone().negate(), 0.75).normalize(), rad(-(i === 1 ? middle : end)))
    return (done = about(at[i]!, turn, done))
  })
}

/** The two bones of a thumb that are free, there. */
export const thumbBones = (at: readonly THREE.Vector3[], turns: readonly THREE.Matrix4[]): [Bone, Bone] => {
  const [knuckle, joint, tip] = [at[1]!.clone().applyMatrix4(turns[0]!), at[2]!.clone().applyMatrix4(turns[1]!), at[3]!.clone().applyMatrix4(turns[2]!)]
  // Its end is round, and not where the nail is.
  return [[knuckle, joint, THICK.thumb[0]!], [joint, tip.lerp(joint, 0.25), THICK.thumb[1]!]]
}

/**
 * The thumb, no farther in than the skin of the others: whatever the hand is on its way from and to, it lies on them,
 * and is pushed aside or off the palm by as little as that takes.
 */
function clear(at: readonly THREE.Vector3[], back: THREE.Vector3, thumb: Grip['thumb'], others: readonly Bone[]): THREE.Matrix4[] {
  const is = [...thumb] as [number, number, number, number, number]
  const gap = (across: number, on: number) => {
    const bones = thumbBones(at, thumbOf(at, back, [across, on, is[2], is[3], is[4]]))
    return Math.min(...bones.flatMap((bone, i) => others.map((other, k) => (i === 0 && k < 1 ? 1 : apart(bone, other)))))
  }
  for (let round = 0; round < 8; round++) {
    const now = gap(is[0], is[1]) + SOFT
    if (now > -0.01) break
    const [x, y] = [gap(is[0] - 2, is[1]) + SOFT - now, gap(is[0], is[1] - 2) + SOFT - now]
    // Out of the hand, and never deeper into it to come out at the back.
    const size = Math.max(0.004, x * x + y * y)
    is[0] -= THREE.MathUtils.clamp((-now * x) / size, 0, 5) * 2
    is[1] -= THREE.MathUtils.clamp((-now * Math.max(y, 0.02)) / size, 0, 5) * 2
  }
  // Caught between two fingers there is no way out by little steps: then it is wherever there is room nearest to where it was to be.
  if (gap(is[0], is[1]) < -2 * SOFT) {
    let best = -Infinity
    for (let far = 6; far <= 42 && best < -SOFT; far += 6) {
      for (let k = 0; k < 8; k++) {
        const [x, y] = [thumb[0] + far * Math.cos((k * Math.PI) / 4), thumb[1] + far * Math.sin((k * Math.PI) / 4)]
        const room = gap(x, y)
        if (room > best) [best, is[0], is[1]] = [room, x, y]
      }
    }
  }
  return thumbOf(at, back, is)
}

/** What each bone does to the skin on it, in a hand that is held so. */
export function bonesOf(joints: readonly (readonly Vec[])[], side: 0 | 1, { fingers, thumb }: Grip): THREE.Matrix4[] {
  // Reckoned as a left hand, and turned over at the end.
  const k = side ? -1 : 1
  const back = BACK[side].clone()
  const way = WAY[side].clone().normalize()
  back.addScaledVector(way, -back.dot(way)).normalize()
  const out: THREE.Matrix4[] = [new THREE.Matrix4()]
  const others: Bone[] = []
  joints.forEach((finger, f) => {
    const at = finger.map(([x, y, z]) => new THREE.Vector3(x * k, y, z))
    if (f === 4) return void out.push(...clear(at, back, thumb, others))
    const palm = back.clone().multiplyScalar(-THICK.under)
    others.push([at[0]!.clone().addScaledVector(way, -4.6).add(palm), at[0]!.clone().addScaledVector(way, -0.9).add(palm), THICK.palm])
    let done = new THREE.Matrix4()
    for (let i = 0; i < 3; i++) {
      const [now, rest] = [fingers[f]!, HANGS[side].fingers[f]!]
      // Bending about this shuts the hand.
      const first = at[1]!.clone().sub(at[0]!)
      const turn = new THREE.Quaternion().setFromAxisAngle(back.clone().cross(first.addScaledVector(back, -first.dot(back))).normalize(), rad(now[i]! - rest[i]!))
      if (!i) turn.premultiply(new THREE.Quaternion().setFromAxisAngle(back, rad(rest[3] - now[3])))
      const from = at[i]!.clone().applyMatrix4(done)
      done = about(at[i]!, turn, done)
      out.push(done)
      others.push([from, at[i + 1]!.clone().applyMatrix4(done), THICK.finger[i]!])
    }
  })
  return k > 0 ? out : out.map(turnedOver)
}

/** The same in a mirror that stands in the middle. */
function turnedOver(m: THREE.Matrix4): THREE.Matrix4 {
  const flip = new THREE.Matrix4().makeScale(-1, 1, 1)
  return flip.clone().multiply(m).multiply(flip)
}

class Hands {
  private readonly places: Float32Array
  private readonly normals: Int16Array
  private readonly rest: { places: Float32Array; normals: Int16Array }
  private readonly on: Uint16Array
  private readonly bones: Uint16Array
  private readonly shares: Uint16Array
  private readonly right: Uint8Array
  private held = ''

  /** `mesh` is of both arms, whose corners are told in shares of `span` from `low`. */
  constructor(
    private readonly geometry: THREE.BufferGeometry,
    private readonly file: HandsFile,
    private readonly low: Vec,
    private readonly span: number,
  ) {
    this.places = geometry.attributes.position!.array as Float32Array
    this.normals = geometry.attributes.normal!.array as Int16Array
    this.rest = { places: this.places.slice(), normals: this.normals.slice() }
    this.on = file.part('on')
    this.bones = file.part('bones')
    this.shares = file.part('shares')
    this.right = Uint8Array.from(this.on, (i) => (this.places[i * 3]! * span + low[0] < 0 ? 1 : 0))
  }

  /** Bends the fingers. Says whether that is anything new. */
  hold(grips: readonly [Grip, Grip]): boolean {
    const key = grips.map(({ fingers, thumb }) => [...fingers.flat(), ...thumb].map((x) => Math.round(x * 4)).join()).join(';')
    if (key === this.held) return false
    this.held = key
    const { on, bones, shares, right, places, normals, rest, low, span } = this
    // Two quaternions to a bone, and a corner goes with a mean of those: a mean of matrices would pinch the knuckles.
    const duals = grips.map((grip, side) => dualsOf(bonesOf(this.file.joints[side]!, side as 0 | 1, grip)))
    const q = new Float64Array(8)
    for (let n = 0; n < on.length; n++) {
      const dual = duals[right[n]!]!
      const which = bones[n]!
      const [a, b] = [shares[n * 2]!, shares[n * 2 + 1]!]
      q.fill(0)
      const first = (which & 15) * 8
      for (let j = 0; j < 4; j++) {
        const share = (j < 2 ? a >> (8 * j) : b >> (8 * (j - 2))) & 255
        if (!share) continue
        const d = ((which >> (4 * j)) & 15) * 8
        const same = dual[d]! * dual[first]! + dual[d + 1]! * dual[first + 1]! + dual[d + 2]! * dual[first + 2]! + dual[d + 3]! * dual[first + 3]!
        const much = same < 0 ? -share : share
        for (let c = 0; c < 8; c++) q[c]! += dual[d + c]! * much
      }
      const size = 1 / Math.hypot(q[0]!, q[1]!, q[2]!, q[3]!)
      const [x, y, z, w, ox, oy, oz, ow] = [q[0]! * size, q[1]! * size, q[2]! * size, q[3]! * size, q[4]! * size, q[5]! * size, q[6]! * size, q[7]! * size]
      const i = on[n]! * 3
      const o = on[n]! * 4
      const [px, py, pz] = [rest.places[i]! * span + low[0], rest.places[i + 1]! * span + low[1], rest.places[i + 2]! * span + low[2]]
      let [tx, ty, tz] = [2 * (y * pz - z * py), 2 * (z * px - x * pz), 2 * (x * py - y * px)]
      places[i] = (px + w * tx + y * tz - z * ty + 2 * (w * ox - ow * x + y * oz - z * oy) - low[0]) / span
      places[i + 1] = (py + w * ty + z * tx - x * tz + 2 * (w * oy - ow * y + z * ox - x * oz) - low[1]) / span
      places[i + 2] = (pz + w * tz + x * ty - y * tx + 2 * (w * oz - ow * z + x * oy - y * ox) - low[2]) / span
      const [nx, ny, nz] = [rest.normals[o]!, rest.normals[o + 1]!, rest.normals[o + 2]!]
      ;[tx, ty, tz] = [2 * (y * nz - z * ny), 2 * (z * nx - x * nz), 2 * (x * ny - y * nx)]
      normals[o] = nx + w * tx + y * tz - z * ty
      normals[o + 1] = ny + w * ty + z * tx - x * tz
      normals[o + 2] = nz + w * tz + x * ty - y * tx
    }
    this.geometry.attributes.position!.needsUpdate = true
    this.geometry.attributes.normal!.needsUpdate = true
    return true
  }
}

/** Eight numbers to a bone: how it turns, and half of how far it goes times that. */
function dualsOf(bones: THREE.Matrix4[]): Float64Array {
  const out = new Float64Array(BONES * 8)
  const [at, turn, size] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()]
  bones.forEach((bone, i) => {
    bone.decompose(at, turn, size)
    const half = new THREE.Quaternion(at.x / 2, at.y / 2, at.z / 2, 0).multiply(turn)
    out.set([turn.x, turn.y, turn.z, turn.w, half.x, half.y, half.z, half.w], i * 8)
  })
  return out
}

/** The skin of both arms, while there is any (menWear.ts), and its fingers once somebody has asked for them. */
let skin: { root: THREE.Object3D; geometry: THREE.BufferGeometry; low: Vec; span: number; hands?: Hands } | null = null
/** Whether they are to be seen: on a slow line sleeves are there before the hands in them, and nobody lifts an empty one. */
export const handsSeen = () => !!skin?.root.parent
export function bareArms(arms: typeof skin): void {
  skin = arms
  if (!arms) return
  // Bent fingers reach out of the box that all of it was measured in, so their
  // places are plain numbers; and are from before anything is drawn. An
  // attribute put in later is one three may take for sent when it is not, in a
  // frame without shadows after one with them: the hands were never seen again.
  const position = arms.geometry.attributes.position as THREE.BufferAttribute
  const places = Float32Array.from({ length: position.count * 3 }, (_, i) => position.getComponent(Math.floor(i / 3), i % 3))
  arms.geometry.setAttribute('position', new THREE.BufferAttribute(places, 3).setUsage(THREE.DynamicDrawUsage))
}

let file: HandsFile | null = null
let coming: Promise<void> | undefined
/** Sends for what the fingers need. It can be asked for again if that fails. */
export const fingersToo = () =>
  (coming ??= unpack<HandsFile>(menWearFile('hands.bin.gz')).then(
    (it) => void (file = it),
    (error: unknown) => {
      coming = undefined
      throw error
    },
  ))

/** The fingers, if they can be moved by now. */
export function hands(): Hands | null {
  if (!skin || !file) return null
  return (skin.hands ??= new Hands(skin.geometry, file, skin.low, skin.span))
}
