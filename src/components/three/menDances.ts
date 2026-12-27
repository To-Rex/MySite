import type { Dance } from '@/lib/acts'
import { GRIPS, LIMBS, limb } from './menPoses'
import { walks, type Pose, type Step } from './menStance'

/**
 * Three dances for the person of `/men`, each told by the beat of its drum
 * (features/sound/doira.ts): the trembling hands and shoulders of a Khorezm
 * lazgi, the quick steps of a polka from Andijon, and one that belongs nowhere.
 */

const TAU = Math.PI * 2
const swing = (beat: number, every: number) => Math.sin((TAU * beat) / every)
/** Down on the beat and up between. */
const dips = (beat: number, deep: number) => -deep * (0.5 + 0.5 * Math.cos(TAU * beat))
const ease = (t: number) => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}

const OUT = limb([57, -17, 13], [0.55, 0.72, 0.3], [0.1, 0.45, -0.85], 0.1)
const HIGH = limb([21, 27, 9], [-0.5, 0.82, 0.1], [0.35, 0.3, -0.85], 0.3)
const EAR = limb([33, -4, 15], [-0.25, 0.92, 0.2], [0.35, 0.15, -0.9], 0.25)
const FRONT = limb([13, -31, 30], [-0.65, 0.6, 0.4], [-0.2, 0.45, 0.85], 0.35)
const LOW = limb([36, -56, 16], [0.55, -0.35, 0.6], [0.2, 0.85, 0.3], 0.1)
const { hip: HIP, heart: HEART, thumb: THUMB, point: POINT } = LIMBS
const { flat, spread, open, fist, point, thumb, snap } = GRIPS

/** One foot to the side and the other after it, and back: four beats, so wide. */
function aside(beat: number, wide: number, high = 4): { x: number; feet: [Step, Step] } {
  const b = ((beat % 4) + 4) % 4
  const goes = (there: number, back: number): Step => {
    const [a, c] = [(b - there) / 0.7, (b - back) / 0.7]
    const up = (u: number) => (u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0)
    return [wide * (ease(a) - ease(c)), high * Math.max(up(a), up(c)), 0, 0, 0.4 * Math.max(up(a), up(c)), 0]
  }
  return { x: wide * 0.5 * (1 - Math.cos((TAU * (b - 0.15)) / 4)), feet: [goes(0, 3), goes(1, 2)] }
}

/** All the way round, in so many beats. */
const round = (beat: number, beats: number, step: number) => {
  const yaw = (b: number) => TAU * ease(b / beats)
  return { yaw: yaw(beat), feet: walks(beat, step, (b) => ({ x: 0, z: 0, yaw: yaw(b) })) }
}

/** Heels to the front, one and then the other. */
const heels = (beat: number, far = 15): [Step, Step] => {
  const one = (off: number): Step => {
    const u = Math.max(0, swing(beat / 2 + off, 1))
    return [0, 1.5 * u, far * u, 0, -0.45 * u, 0.15]
  }
  return [one(0), one(0.5)]
}

const lazgi = (b: number): Pose => {
  const lean = swing(b, 4)
  // It begins in the fingers of one hand.
  if (b < 3) return { arms: [null, { ...OUT, much: ease(b / 2.5) }], grips: [null, open], head: [0, -0.5 * ease(b), 0.05], shakes: [0, 0.9, 0], at: [-1.5, 0, 0] }
  if (b < 6) return { arms: [OUT, OUT], grips: [open, open], head: [0, 0.45, -0.05], shakes: [0.9, 0.7, 0.25], at: [1.5, dips(b, 1.5), 0] }
  if (b < 14) {
    const { x, feet } = aside(b - 6, 11, 3)
    return { at: [x - 5, -3 + dips(b, 3), 0], hips: [0, 0, 0.07 * lean], chest: [0.03, 0.12 * lean, -0.05 * lean], arms: [OUT, OUT], grips: [open, open], head: [-0.03, 0.3 * lean, 0.1 * swing(b, 2)], shakes: [0.8, 0.8, 0.9], feet }
  }
  if (b < 22) {
    // One hand over the head and the other away from it, changing places every other beat.
    const left = Math.floor((b - 14) / 2) % 2 === 0
    const to = left ? 1 : -1
    return { at: [4 * to, -4 + dips(b, 4), 0], hips: [0, 0.1 * to, 0.06 * to], chest: [0, 0.16 * to, 0.13 * to], arms: left ? [OUT, HIGH] : [HIGH, OUT], grips: [open, open], head: [-0.06, 0.35 * to, 0.08 * to], shakes: [0.8, 0.8, 0.8], feet: heels(b, 9) }
  }
  if (b < 28) {
    const { yaw, feet } = round(b - 22, 6, 1)
    return { at: [0, -3 + dips(b, 2), 0], hips: [0, yaw, 0], arms: [HIGH, HIGH], grips: [open, open], head: [-0.05, 0.2, 0], shakes: [0.7, 0.7, 0.4], feet }
  }
  if (b < 34) {
    // Down with trembling shoulders, and up again.
    const deep = Math.sin((Math.PI * (b - 28)) / 6)
    return { at: [0, -30 * deep + dips(b, 2), -3 * deep], hips: [0.12 * deep, 0, 0], chest: [-0.06 * deep, 0.1 * lean, 0.06 * lean], arms: [FRONT, FRONT], grips: [open, open], head: [-0.05, 0.12 * swing(b, 2), 0.1 * swing(b, 2)], shakes: [1, 1, 1.3], feet: [[7, 0, 5, 0.45, 0.25 * deep, 0.55], [-7, 0, 5, -0.45, 0.25 * deep, 0.55]] }
  }
  if (b < 36) return { arms: [HIGH, OUT], grips: [spread, spread], chest: [-0.07, 0, 0.05], head: [-0.12, 0.1, 0], shakes: [0.5, 0.5, 0] }
  return { arms: [null, HEART], grips: [null, flat], hips: [0.1, 0, 0], chest: [0.32, 0, 0], head: [0.15, 0, 0], at: [0, -1, -4] }
}

const polka = (b: number): Pose => {
  const bob = dips(b, 3.5)
  if (b < 8 || (b >= 28 && b < 36)) {
    const late = b >= 28
    const { x, feet } = aside(b, 17, 7)
    const to = swing(b - 0.5, 4)
    return { at: [x - 8, bob - 1, 0], hips: [0, 0.12 * to, 0], chest: [0.03, 0.2 * to, 0.05 * to], arms: late ? [HIP, EAR] : [EAR, HIP], grips: late ? [flat, snap] : [snap, flat], head: [-0.03, (late ? -0.3 : 0.3) * Math.abs(to), 0.09 * swing(b, 2)], shakes: [0, 0, 0.35], feet }
  }
  if (b < 16) {
    // Claps on every other beat, now by one ear and now by the other.
    const to = Math.floor(b / 4) % 2 ? 1 : -1
    const wide = 2.6 + 9 * (0.5 - 0.5 * Math.cos((TAU * (b % 2)) / 2)) ** 0.7
    const hand = (side: 1 | -1) => limb([wide + side * to * 9, -22, 23], [-0.12, 0.85, 0.5], [1, 0.05, 0.1], 0.35)
    return { at: [3 * to, bob, 0], chest: [0, 0.22 * to, 0.05 * to], arms: [hand(1), hand(-1)], grips: [flat, flat], head: [0, 0.15 * to, 0.12 * to], shakes: [0, 0, 0.3], feet: heels(b, 17) }
  }
  if (b < 22) {
    const { yaw, feet } = round(b - 16, 6, 1)
    return { at: [0, bob, 0], hips: [0, yaw, 0], arms: [HIGH, HIP], grips: [snap, flat], head: [0, 0.25, 0.05], feet }
  }
  if (b < 28) {
    const to = swing(b, 2)
    return { at: [2 * to, bob - 2, 0], chest: [0.04, 0.2 * to, 0], arms: [{ ...OUT, at: OUT.at.clone().setY(-17 + 9 * to) }, { ...OUT, at: OUT.at.clone().setY(-17 - 9 * to) }], grips: [snap, snap], head: [0, 0, 0.14 * to], shakes: [0, 0, 1], feet: heels(b, 12) }
  }
  return { arms: [OUT, HIGH], grips: [spread, spread], chest: [-0.06, 0.12, 0], head: [-0.1, 0.1, 0.06], at: [3, 0, 0], feet: [[6, 0, 9, 0.4, -0.4], [0, 0, 0]] }
}

const modern = (b: number): Pose => {
  const bob = dips(b, 4)
  const to = swing(b, 4)
  if (b < 8) {
    const { x, feet } = aside(b, 18)
    const arm = (up: number) => limb([22 - 6 * up, -44 + 14 * up, 18 + 10 * up], [-0.35, 0.35 + 0.5 * up, 0.75], [0.75, 0.3, 0.3], 0.2)
    return { at: [x - 9, bob - 2, 0], hips: [0, 0.12 * to, 0.05 * to], chest: [0.05, 0.25 * to, 0], arms: [arm(swing(b, 2)), arm(-swing(b, 2))], grips: [fist, fist], head: [0.08 * Math.cos(TAU * b), 0.1 * to, 0], feet }
  }
  if (b < 16) {
    const left = b < 12
    const pump = limb([17, 20 + 7 * Math.cos(TAU * b), 11], [-0.1, 1, 0.15], [0.35, 0, -0.9], 0.35)
    const side = left ? 1 : -1
    return { at: [5 * side * Math.abs(swing(b, 2)), bob - 3, 0], hips: [0, 0, 0.09 * side * swing(b, 2)], chest: [-0.03, -0.15 * side, 0.08 * side], arms: left ? [pump, LOW] : [LOW, pump], grips: left ? [point, open] : [open, point], head: [0.09 * Math.cos(TAU * b), 0, 0], feet: heels(b, 8) }
  }
  if (b < 22) {
    // A wave from the fingers of one hand to those of the other.
    const goes = (late: number) => Math.sin(TAU * (b / 2 - late))
    const arm = (late: number) => limb([55, -18 + 11 * goes(late), 12], [0.9, 0.75 * goes(late - 0.13), 0.2], [-0.3, 0.9, 0.1], 0.5 + 0.35 * goes(late + 0.12))
    return { at: [4 * goes(0.25), -3 + 1.5 * goes(0.25), 0], chest: [0.05 * goes(0.3), 0, 0.1 * goes(0.25)], hips: [0, 0, -0.05 * goes(0.35)], arms: [arm(0.5), arm(0)], grips: [flat, flat], head: [0, 0.4 * goes(0.25), 0.05 * goes(0.3)], feet: [[4, 0, 0, 0.1], [-4, 0, 0, -0.1]] }
  }
  if (b < 26) {
    const { yaw, feet } = round(b - 22, 3.4, 0.8)
    return { at: [0, bob, 0], hips: [0, yaw, 0], arms: [FRONT, FRONT], grips: [fist, fist], head: [0, 0.3 * (yaw < 6 ? 1 : 0), 0], feet }
  }
  if (b < 34) {
    // By halves of a beat, as a machine would.
    const n = Math.floor(b * 2) % 4
    const up = limb([33, -13, 17], [0, 1, 0.1], [0.2, 0, -1], 1.1)
    const down = limb([35, -58, 13], [0, -1, 0.15], [0.2, 0.2, 0.95], 1.2)
    return { at: [n < 2 ? 4 : -4, bob - 4, 0], hips: [0, 0, n < 2 ? 0.08 : -0.08], chest: [0, n % 2 ? 0.2 : -0.2, 0], arms: n < 2 ? [up, down] : [down, up], grips: [flat, flat], head: [0, n % 2 ? -0.2 : 0.2, 0], feet: [[4, 0, 0, 0.2, 0, 0.2], [-4, 0, 0, -0.2, 0, 0.2]] }
  }
  if (b < 36) return { arms: [HIP, POINT], grips: [fist, point], at: [3, -2, 3], chest: [0.05, 0.15, 0.05], head: [0.02, 0, 0.1], feet: [[3, 0, 0, 0.25], [-3, 0, 10, 0]] }
  return { arms: [HIP, THUMB], grips: [fist, thumb], at: [3, 0, 0], head: [-0.05, 0, 0.09], hips: [0, 0, 0.04] }
}

export const STEPS: Record<Dance, (beat: number) => Pose> = { lazgi, polka, modern }

