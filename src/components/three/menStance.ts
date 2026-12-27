import * as THREE from 'three'
import { finite } from '@/lib/scroll'
import type { Limb } from './menArms'
import { HANGING, hands, type Grip } from './menHands'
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
  /** Of the head, on top of what it does by itself. */
  head?: Three
  /** Left and right: how far it has gone from where it stands, where the toes point, how far the heel is up, how far the knee goes out. */
  feet?: readonly [Step, Step]
  arms?: readonly [Limb | null, Limb | null]
  grips?: readonly [Grip | null, Grip | null]
  /** How much each hand and the shoulders tremble. */
  shakes?: Three
}
export type Step = readonly [x: number, y: number, z: number, yaw?: number, heel?: number, out?: number]

const BODY = 27
const ARM = 11
const GRIP = 21
const SIZE = BODY + 2 * ARM + 2 * GRIP
const FEET = 12
/** The turns about the upright: of the hips, the chest and both feet. */
const YAWS = [4, 7, FEET + 3, FEET + 9]
const ARMS_AT = BODY
const GRIPS_AT = BODY + 2 * ARM
/** Where in an arm's row it says how much of it there is. */
const MUCH = 10

const flat = ({ fingers, thumb }: Grip) => [...fingers.flat(), ...thumb]
const HANGS = flat(HANGING)

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const turned = (tell: ArrayLike<number>, at: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(tell[at]!, tell[at + 1]!, -tell[at + 2]!, 'YXZ'))

export class Stance {
  private readonly is = new Float64Array(SIZE)
  private readonly speed = new Float64Array(SIZE)
  private readonly to = new Float64Array(SIZE)
  private lived = 0
  /** Neither here nor on its way. */
  still = true

  constructor() {
    this.is.set([...HANGS, ...HANGS], GRIPS_AT)
  }

  /** Where all of it is going from now on. */
  aim({ at = [0, 0, 0], hips = [0, 0, 0], chest = hips, head = [0, 0, 0], feet = [[0, 0, 0], [0, 0, 0]], arms = [null, null], grips = [null, null], shakes = [0, 0, 0] }: Pose): void {
    const { is, to, speed } = this
    to.set([...at, ...hips, ...chest, ...head])
    feet.forEach(([x, y, z, yaw = 0, heel = 0, out = 0], side) => to.set([x, y, z, yaw, heel, out], FEET + side * 6))
    to.set(shakes, FEET + 12)
    // Whoever has gone all the way round stands as before, and does not go back.
    for (const i of YAWS) is[i]! += 2 * Math.PI * Math.round((to[i]! - is[i]!) / (2 * Math.PI))
    arms.forEach((limb, side) => {
      const o = ARMS_AT + side * ARM
      // An arm that hangs goes back from wherever it was, and one that has hung goes straight there.
      if (!limb) return void (to[o + MUCH] = 0)
      to.set([...limb.at, ...limb.way, ...limb.back, limb.swing, limb.much], o)
      if (is[o + MUCH]! > 0.004) return
      is.set(to.subarray(o, o + MUCH), o)
      speed.fill(0, o, o + ARM)
    })
    grips.forEach((grip, side) => to.set(grip ? flat(grip) : HANGS, GRIPS_AT + side * GRIP))
  }

  /** One step on. `soon` is about how many seconds it takes to get there; at none it is there. */
  step(dt: number, soon: number): void {
    const { is, to, speed } = this
    this.lived += dt
    let off = 0
    for (let i = 0; i < SIZE; i++) {
      const gap = finite(is[i]! - to[i]!, 0)
      if (soon <= 0) {
        is[i] = to[i]!
        speed[i] = 0
      } else {
        // As stiff as gets there without going past it.
        const pull = 2 / soon
        const much = Math.exp(-pull * dt)
        const push = (speed[i]! + pull * gap) * dt
        is[i] = to[i]! + (gap + push) * much
        speed[i] = finite((speed[i]! - pull * push) * much, 0)
      }
      // A finger's degree is not a centimetre.
      if (i < ARMS_AT || (i < GRIPS_AT && (i - ARMS_AT) % ARM === MUCH)) off = Math.max(off, Math.abs(is[i]!), Math.abs(speed[i]!) * 0.1)
      else if (i >= GRIPS_AT) off = Math.max(off, Math.abs(is[i]! - HANGS[(i - GRIPS_AT) % GRIP]!) * 0.01)
    }
    this.still = off < 0.002
  }

  /** The head, on top of what it does by itself. */
  head = (): Three => [this.is[9]!, this.is[10]!, this.is[11]!]

  /** What each arm does, or null if it hangs. */
  limbs(): [Limb | null, Limb | null] {
    return [0, 1].map((side) => {
      const o = ARMS_AT + side * ARM
      const is = this.is.subarray(o, o + ARM)
      if (is[MUCH]! < 0.004) return null
      const shakes = this.is[FEET + 12 + side]! * Math.sin(this.lived * 52 + side * 2)
      return { at: v(is[0], is[1], is[2]), way: v(is[3], is[4]! + 0.3 * shakes, is[5]! + 0.1 * shakes), back: v(is[6], is[7], is[8]), swing: is[9]!, much: Math.min(1, is[MUCH]!) }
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
      const shiver = is[FEET + 14]! * 0.07 * Math.sin(this.lived * 38)
      const [hips, chest] = [turned(is, 3), turned([is[6]!, is[7]! + shiver, is[8]! + 0.25 * shiver], 0)]
      const waist = v(is[0], is[1], is[2]).add(WAIST_AT)
      STAND.matrix.compose(waist.clone().sub(WAIST_AT.clone().applyQuaternion(chest)), chest, v(1, 1, 1))
      const feet = [0, 1].map((side): Foot => {
        const o = FEET + side * 6
        return { at: v(is[o], is[o + 1], is[o + 2]), yaw: is[o + 3]!, heel: is[o + 4]!, out: is[o + 5]! }
      }) as [Foot, Foot]
      stand(STAND.matrix, chest.clone().invert().multiply(hips), feet)
    }
    hands()?.hold(
      [0, 1].map((side) => {
        const o = GRIPS_AT + side * GRIP
        const shakes = this.is[FEET + 12 + side]!
        const all = Array.from(is.subarray(o, o + GRIP), (x, i) => (i < 16 && i % 4 < 2 ? x + shakes * 14 * Math.sin(this.lived * 44 + i * 1.1 + side) : x))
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
