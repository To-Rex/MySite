import * as THREE from 'three'
import { finite } from '@/lib/scroll'
import type { Limb } from './menArms'
import { HANGING, hands, type Grip } from './menHands'
import { bent, limb } from './menPoses'
import { LEGS, WAIST_AT, stand, standsStill, type Foot } from './menLegs'
import { STAND } from './menRoom'

/**
 * How the whole person of `/men` is held, as one row of numbers: whatever is
 * asked of it, each of them goes there as a weight on a spring would, so that
 * nothing it does begins or ends with a jerk, however it is interrupted.
 */

export type Three = readonly [number, number, number]

/** Told as somebody would: what is left out is as when it stands there and does nothing. */
export interface Pose {
  /** How far the hips have gone from where they are, in the room, in centimetres. */
  at?: Three
  /** Bent forward, turned to its left, leaning to its right; radians, in the room. */
  hips?: Three
  chest?: Three
  /** Of the head, on top of what it does by itself; and how far it slides to its left over the shoulders, in centimetres. */
  head?: Three | readonly [...Three, slide: number]
  /** Left and right: how far it has gone from where it stands, where the toes point, how far the heel is up, how far the knee goes out. */
  feet?: readonly [Step, Step]
  arms?: readonly [Limb | null, Limb | null]
  grips?: readonly [Grip | null, Grip | null]
  /** How much each hand and the shoulders tremble. */
  shakes?: Three
}
/** The same by whoever stands in a mirror: what the left side did the right one does. */
export function mirrored({ at, hips, chest, head, feet, arms, grips, shakes }: Pose): Pose {
  const flip = ([a, b, c, slide = 0]: readonly number[]) => [a, -b!, -c!, -slide] as unknown as Three
  const step = ([x, y, z, yaw = 0, heel = 0, out = 0]: Step): Step => [-x, y, z, -yaw, heel, out]
  return {
    ...(at && { at: [-at[0], at[1], at[2]] as const }),
    ...(hips && { hips: flip(hips).slice(0, 3) as unknown as Three }),
    ...(chest && { chest: flip(chest).slice(0, 3) as unknown as Three }),
    ...(head && { head: flip(head) }),
    ...(feet && { feet: [step(feet[1]), step(feet[0])] as const }),
    ...(arms && { arms: [arms[1], arms[0]] as const }),
    ...(grips && { grips: [grips[1], grips[0]] as const }),
    ...(shakes && { shakes: [shakes[1], shakes[0], shakes[2]] as const }),
  }
}
export type Step = readonly [x: number, y: number, z: number, yaw?: number, heel?: number, out?: number]

const HEAD = 9
const FEET = 13
const SHAKES = FEET + 12
const BODY = SHAKES + 3
const ARM = 12
const GRIP = 21
const SIZE = BODY + 2 * ARM + 2 * GRIP
/** The turns about the upright: of the hips, the chest and both feet. */
const YAWS = [4, 7, FEET + 3, FEET + 9]
const ARMS_AT = BODY
const GRIPS_AT = BODY + 2 * ARM
/** Where in an arm's row it says how much of it there is, and how far the wrist is from the shoulder. */
const MUCH = 10
const FAR = 11
/** Which way the thumb goes on to the palm. */
const ON = 17

/**
 * How late each of them is beside the hips. Nobody moves all at once: the head goes first, the arm goes after the
 * chest, the hand is drawn along by the wrist, and the fingers come last, the little one after the others.
 */
const LATE = Float64Array.from({ length: SIZE }, (_, i) => {
  if (i < ARMS_AT) return i >= HEAD && i < FEET ? 0.85 : i >= 6 && i < HEAD ? 1.1 : i >= FEET ? 0.9 : 1
  if (i < GRIPS_AT) return [1.05, 1.05, 1.05, 1.4, 1.4, 1.4, 1.35, 1.35, 1.35, 1.15, 1, 1.05][(i - ARMS_AT) % ARM]!
  const at = (i - GRIPS_AT) % GRIP
  return at < 16 ? 1 + 0.09 * (at >> 2) + 0.05 * (at & 3) : 1
})
const SHOULDER = new THREE.Vector3(18.547, -21.107, 0.113)

const flat = ({ fingers, thumb }: Grip) => [...fingers.flat(), ...thumb]
const HANGS = flat(HANGING)

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const turned = (tell: ArrayLike<number>, at: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(tell[at]!, tell[at + 1]!, -tell[at + 2]!, 'YXZ'))

/** Where the chest is in the room: turned about the waist, which has gone somewhere. */
export function chestAt(at: ArrayLike<number>, chest: THREE.Quaternion, into = new THREE.Matrix4()): THREE.Matrix4 {
  return into.compose(v(at[0], at[1], at[2]).add(WAIST_AT).sub(WAIST_AT.clone().applyQuaternion(chest)), chest, v(1, 1, 1))
}
/** A place in the room as the chest of somebody has it who is held like that. */
export const inChest = ({ at = [0, 0, 0], hips = [0, 0, 0], chest = hips }: Pose, [x, y, z]: Three): Three => v(x, y, z).applyMatrix4(chestAt(at, turned(chest, 0)).invert()).toArray()
/** A hand somewhere in the room, all of it told as the room has it, for whoever is held like that. */
export function inRoom(pose: Pose, at: Three, way: Three, back: Three, elbow?: Three): Limb {
  const [x, y, z] = inChest(pose, [0, 0, 0])
  const turned = (to: Three) => inChest(pose, to).map((v, i) => v - [x, y, z][i]!) as unknown as Three
  return elbow ? bent(inChest(pose, at), turned(way), turned(back), inChest(pose, elbow)) : limb(inChest(pose, at), turned(way), turned(back))
}
/** An arm of whoever bends down hangs from its shoulder, a little behind it. */
export function dangles({ at = [0, 0, 0], hips = [0, 0, 0], chest = hips }: Pose): Limb {
  const from = SHOULDER.clone().applyMatrix4(chestAt(at, turned(chest, 0)))
  return inRoom({ at, chest }, [from.x + 7, from.y - 51, from.z - 9], [0.05, -0.99, -0.05], [0.6, 0, 0.8])
}

export class Stance {
  private readonly is = new Float64Array(SIZE)
  private readonly speed = new Float64Array(SIZE)
  private readonly to = new Float64Array(SIZE)
  /** What each is drawn to, which goes there by itself: a muscle does not pull with all it has from the first moment. */
  private readonly pulls = new Float64Array(SIZE)
  private lived = 0
  /** Neither here nor on its way. */
  still = true

  constructor() {
    for (const row of [this.is, this.pulls, this.to]) row.set([...HANGS, ...HANGS], GRIPS_AT)
  }

  /** Where all of it is going from now on. */
  aim({ at = [0, 0, 0], hips = [0, 0, 0], chest = hips, head = [0, 0, 0], feet = [[0, 0, 0], [0, 0, 0]], arms = [null, null], grips = [null, null], shakes = [0, 0, 0] }: Pose): void {
    const { is, to, pulls, speed } = this
    // An arm weighs what it weighs: the back goes a little the other way.
    const [left, right] = arms.map((limb) => (limb ? limb.much * (limb.at.x - 20) : 0)) as [number, number]
    const [ahead, high] = arms.reduce(([z, y], limb) => (limb ? [z + limb.much * Math.max(0, limb.at.z), y + limb.much * Math.max(0, limb.at.y + 21)] : [z, y]), [0, 0])
    to.set([...at, ...hips, chest[0] - 0.0004 * ahead - 0.0005 * high, chest[1], chest[2] + 0.0007 * (left! - right!), ...head, 0].slice(0, FEET))
    feet.forEach(([x, y, z, yaw = 0, heel = 0, out = 0], side) => to.set([x, y, z, yaw, heel, out], FEET + side * 6))
    to.set(shakes, SHAKES)
    // Whoever has gone all the way round stands as before, and does not go back.
    for (const i of YAWS) {
      const rounds = 2 * Math.PI * Math.round((to[i]! - is[i]!) / (2 * Math.PI))
      is[i]! += rounds
      pulls[i]! += rounds
    }
    arms.forEach((limb, side) => {
      const o = ARMS_AT + side * ARM
      // An arm that hangs goes back from wherever it was, and one that has hung goes straight there.
      if (!limb) return void (to[o + MUCH] = 0)
      to.set([...limb.at, ...limb.way, ...limb.back, limb.swing, limb.much, limb.at.distanceTo(SHOULDER)], o)
      if (is[o + MUCH]! > 0.004) return
      for (let i = o; i < o + ARM; i++) {
        if (i === o + MUCH) continue
        is[i] = pulls[i] = to[i]!
        speed[i] = 0
      }
    })
    grips.forEach((grip, side) => to.set(grip ? flat(grip) : HANGS, GRIPS_AT + side * GRIP))
  }

  /** One step on. `soon` is about how many seconds it takes to get there; at none it is there. */
  step(dt: number, soon: number): void {
    const { is, to, pulls, speed } = this
    this.lived += dt
    let off = 0
    // A thumb waits for the fingers it is laid on, and is out of their way before they open.
    const thumbs = [0, 1].map((side) => {
      const gap = to[GRIPS_AT + side * GRIP + ON]! - is[GRIPS_AT + side * GRIP + ON]!
      return gap < -3 ? 1.9 : gap > 3 ? 0.65 : 1
    })
    for (let i = 0; i < SIZE; i++) {
      if (soon <= 0) {
        is[i] = pulls[i] = to[i]!
        speed[i] = 0
      } else {
        const at = i - GRIPS_AT
        const late = soon * LATE[i]! * (at >= 0 && at % GRIP > 15 ? thumbs[Math.floor(at / GRIP)]! : 1)
        pulls[i]! += finite((to[i]! - pulls[i]!) * (1 - Math.exp(-dt / (0.3 * late))), 0)
        const gap = finite(is[i]! - pulls[i]!, 0)
        // As stiff as gets there without going past it.
        const pull = 2 / (0.7 * late)
        const much = Math.exp(-pull * dt)
        const push = (speed[i]! + pull * gap) * dt
        is[i] = pulls[i]! + (gap + push) * much
        speed[i] = finite((speed[i]! - pull * push) * much, 0)
      }
      // A finger's degree is not a centimetre.
      if (i < ARMS_AT || (i < GRIPS_AT && (i - ARMS_AT) % ARM === MUCH)) off = Math.max(off, Math.abs(is[i]!), Math.abs(speed[i]!) * 0.1)
      else if (i >= GRIPS_AT) off = Math.max(off, Math.abs(is[i]! - HANGS[(i - GRIPS_AT) % GRIP]!) * 0.01)
    }
    this.still = off < 0.002
  }

  /** The head, on top of what it does by itself. */
  head = (): readonly [...Three, number] => [this.is[HEAD]!, this.is[HEAD + 1]!, this.is[HEAD + 2]!, this.is[HEAD + 3]!]

  /** What is held up is never quite still. */
  private drift = (i: number) => Math.sin(this.lived * 0.8 + i * 1.7) + 0.6 * Math.sin(this.lived * 2.1 + i * 2.9)

  /** What each arm does, or null if it hangs. */
  limbs(): [Limb | null, Limb | null] {
    return [0, 1].map((side) => {
      const o = ARMS_AT + side * ARM
      const is = this.is.subarray(o, o + ARM)
      if (is[MUCH]! < 0.004) return null
      const shakes = this.is[SHAKES + side]! * Math.sin(this.lived * 52 + side * 2)
      const at = (i: number, much: number) => is[i]! + much * this.drift(i + side * 7)
      // From one place to another a hand goes round its shoulder, and not straight through.
      const reach = v(is[0]!, is[1]!, is[2]!).sub(SHOULDER)
      reach.multiplyScalar(THREE.MathUtils.clamp(is[FAR]! / Math.max(1, reach.length()), 0.7, 1.7)).add(SHOULDER)
      reach.x += 0.18 * this.drift(side * 7)
      reach.y += 0.18 * this.drift(1 + side * 7)
      return { at: reach, way: v(at(3, 0.012), at(4, 0.012) + 0.3 * shakes, is[5]! + 0.1 * shakes), back: v(is[6]!, is[7]!, is[8]!), swing: is[9]!, much: Math.min(1, is[MUCH]!) }
    }) as [Limb | null, Limb | null]
  }

  /** Puts the hips, the legs and the fingers there, and the chest in the room. */
  apply(): void {
    const { is, still } = this
    LEGS.legsOut.value = still ? 0 : 1
    STAND.still = still
    if (still) {
      STAND.matrix.identity()
      standsStill()
    } else {
      const shiver = is[SHAKES + 2]! * 0.07 * Math.sin(this.lived * 38)
      const [hips, chest] = [turned(is, 3), turned([is[6]!, is[7]! + shiver, is[8]! + 0.25 * shiver], 0)]
      chestAt(is, chest, STAND.matrix)
      const feet = [0, 1].map((side): Foot => {
        const o = FEET + side * 6
        // A foot that goes somewhere is lifted, whether or not anybody has thought of it.
        const goes = Math.hypot(this.speed[o]!, this.speed[o + 2]!)
        return { at: v(is[o], is[o + 1]! + Math.max(0, Math.min(4, (goes - 25) * 0.05) - 0.8 * Math.max(0, is[o + 1]!)), is[o + 2]), yaw: is[o + 3]!, heel: is[o + 4]!, out: is[o + 5]! }
      }) as [Foot, Foot]
      stand(STAND.matrix, chest.clone().invert().multiply(hips), feet)
    }
    hands()?.hold(
      [0, 1].map((side) => {
        const o = GRIPS_AT + side * GRIP
        const shakes = is[SHAKES + side]!
        const up = still ? 0 : Math.min(1, is[ARMS_AT + side * ARM + MUCH]!)
        // They tremble one after another, as a ripple goes, and are never quite still while the arm is up.
        const all = Array.from(is.subarray(o, o + GRIP), (x, i) => (i < 16 && i % 4 < 2 ? x + shakes * 14 * Math.sin(this.lived * 44 + (i >> 2) * 1.3 + side) + up * 1.1 * this.drift(i + side * 5) : x))
        return { fingers: [0, 4, 8, 12].map((i) => all.slice(i, i + 4)), thumb: all.slice(16) } as unknown as Grip
      }) as [Grip, Grip],
    )
  }
}

/** Where both feet are when the body goes along a path: one after the other they go to where it will be, `every` so many seconds. */
export function walks(t: number, every: number, path: (t: number) => { x: number; z: number; yaw: number }, high = 5): [Step, Step] {
  return [0, 1].map((side): Step => {
    const phase = t / every + side / 2
    const n = Math.floor(phase)
    // Each stands where the body is in the middle of the time that it stands.
    const stands = (k: number) => {
      const { x, z, yaw } = path(Math.max(0, (k + 0.75 - side / 2) * every))
      const k_ = side ? -1 : 1
      const [a, b] = [LEGS.legAt.value[2]!.x * k_, LEGS.legAt.value[2]!.z]
      return [x + a * Math.cos(yaw) + b * Math.sin(yaw) - a, z - a * Math.sin(yaw) + b * Math.cos(yaw) - b, yaw] as const
    }
    const [from, to] = [stands(n - 1), stands(n)]
    const u = Math.min(1, (phase - n) / 0.5)
    const s = u * u * (3 - 2 * u)
    const mix = (i: 0 | 1 | 2) => from[i] + (to[i] - from[i]) * s
    const moves = Math.hypot(to[0] - from[0], to[1] - from[1]) + 14 * Math.abs(to[2] - from[2])
    return [mix(0), high * Math.sin(Math.PI * u) * Math.min(1, moves / 5), mix(1), mix(2), 0.35 * Math.sin(Math.PI * u) * Math.min(1, moves / 8), 0]
  }) as [Step, Step]
}
