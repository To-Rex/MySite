import * as THREE from 'three'
import type { Order } from '@/lib/acts'
import type { Limb } from './menArms'
import { GRIPS, LIMBS, bent, limb } from './menPoses'
import type { Doing } from './menActs'
import { walks, type Pose, type Step, type Three } from './menStance'

/**
 * What the person of `/men` does with its body because somebody told it to (README → The /men page → Moving): each is
 * held as long as anybody would hold it, or until it is told something else.
 */

const TAU = Math.PI * 2
const { smootherstep } = THREE.MathUtils
/** Up from `from` to `to`, and down again as fast before it is over. */
const within = (t: number, from: number, to: number, end: number, back = to - from) => smootherstep(t, from, to) * (1 - smootherstep(t, end - back, end))

/** The hand over the head, the palm to whoever looks. */
const HIGH = bent([25, 26, 6], [0.04, 1, 0.08], [0.05, 0.08, -1], [30, 3, 8])
const SHOWN = limb([14, -15, 25], [0.05, 1, 0.1], [0.05, 0.08, -1], 0.3)
const NOSE = bent([10.5, -13.2, 18.8], [-0.62, 0.72, -0.24], [0.5, 0.2, 0.84], [30, -36, 18])
const EAR = bent([18, -8, 12.5], [-0.33, 0.44, -0.84], [0.91, 0.38, -0.16], [36, -34, 16])
const CROWN = bent([18.5, 13, -1], [-0.93, 0.3, -0.12], [0.3, 0.94, 0.05], [38, -4, 3])
const FIST = limb([14, -22, 27], [0, 1, 0.05], [0.1, 0.1, -1], 0.3)
const BROW = bent([22, 0.5, 10.5], [-0.84, 0.5, 0.02], [0.45, 0.82, -0.32], [44, -14, 8])
const FLEX = bent([33, 2, 7], [-0.55, 0.8, 0.1], [0.75, 0.35, -0.5], [46, -19, 2])
const BEHIND = bent([7, -57, -17], [-0.72, -0.68, 0.08], [0.2, -0.1, -0.97], [29, -44, -13])
/** One forearm over the other before the chest, and the other under it. */
const OVER = bent([-9.5, -36, 20.5], [-0.92, 0.2, -0.34], [-0.14, 0.42, 0.9], [27, -47, 9])
const UNDER = bent([-7, -41.5, 16], [-0.9, 0.36, -0.24], [-0.1, 0.4, 0.9], [27, -48, 7])
const FORTH = bent([17, -34, 40], [-0.1, 0.05, 1], [0.1, 1, 0], [25, -44, 14])

const right = (arm: Limb): Pose['arms'] => [null, arm]
const shows = (grip: keyof typeof GRIPS): Doing => ({ long: 4.6, soon: 0.24, pose: () => ({ arms: right(SHOWN), grips: [null, GRIPS[grip]], head: [0, 0.04, 0.03] }) })
const LEFT_KNEE = (up: number): [Step, Step] => [[-3 * up, 24 * up, 15 * up, 0.05, 0.3 * up, 0.12], [2.5 * up, 0, 0]]
const swung = (much: number): Limb => limb([24, -73.5, 5 + 9 * much], [0.05, -0.98, 0.16 + 0.12 * much], [0.6, 0, 0.8])

export const ORDERED: Record<Order, Doing> = {
  right: { long: 9, soon: 0.34, pose: () => ({ arms: right(HIGH), grips: [null, GRIPS.flat], head: [0, 0, 0.03] }) },
  left: { long: 9, soon: 0.34, pose: () => ({ arms: [HIGH, null], grips: [GRIPS.flat, null], head: [0, 0, -0.03] }) },
  hands: { long: 8, soon: 0.36, pose: () => ({ arms: [HIGH, HIGH], grips: [GRIPS.spread, GRIPS.spread], head: [-0.03, 0, 0] }) },
  lower: { long: 0.9, soon: 0.4, pose: () => ({}) },
  nod: { long: 1.7, soon: 0.16, pose: (t) => ({ head: [0.17 * Math.max(0, Math.sin(t * 8.4)) * within(t, 0, 0.12, 1.55), 0, 0] }) },
  shake: { long: 1.9, soon: 0.17, pose: (t) => ({ head: [0.02, 0.3 * Math.sin(t * 8.8) * within(t, 0, 0.2, 1.75), 0.02] }) },
  eyes: { long: 4.4, soon: 0.4, lids: (t) => (t < 4 ? [1, 1] : [0, 0]), pose: () => ({ head: [0.05, 0, 0.02] }) },
  wink: { long: 1.3, soon: 0.2, face: () => 'smile', lids: (t) => (t > 0.25 && t < 0.62 ? [1, 0] : [0, 0]), pose: (t) => ({ head: [t < 0.8 ? 0.05 : 0, 0.05, t < 0.8 ? -0.09 : 0] }) },
  nose: { long: 2.6, soon: 0.3, pose: (t) => (t < 1.9 ? { arms: right(NOSE), grips: [null, GRIPS.point], head: [0.03, 0, 0] } : {}) },
  ear: { long: 2.8, soon: 0.3, pose: (t) => (t < 2.1 ? { arms: right(EAR), grips: [null, GRIPS.pinch], head: [0, 0, 0.07] } : {}) },
  head: { long: 3, soon: 0.34, pose: (t) => (t < 2.3 ? { arms: right(CROWN), grips: [null, GRIPS.open], head: [0.05, 0, 0.03] } : {}) },
  one: shows('one'),
  two: shows('two'),
  three: shows('three'),
  four: shows('four'),
  five: shows('spread'),
  fist: { long: 3.4, soon: 0.22, pose: (t) => ({ arms: right({ ...FIST, at: FIST.at.clone().add(new THREE.Vector3(0, 0.8 * Math.sin(t * 9) * within(t, 0.4, 0.6, 1.5), 0)) }), grips: [null, GRIPS.fist], chest: [0, 0.05, 0] }) },
  cross: { long: 9, soon: 0.36, pose: () => ({ arms: [UNDER, OVER], grips: [GRIPS.hangs, GRIPS.hangs], chest: [-0.03, 0, 0], head: [-0.03, 0, 0.03] }) },
  hips: { long: 8, soon: 0.34, pose: () => ({ arms: [LIMBS.hip, LIMBS.hip], grips: [GRIPS.flat, GRIPS.flat], chest: [-0.03, 0, 0] }) },
  behind: { long: 8, soon: 0.42, pose: () => ({ arms: [BEHIND, { ...BEHIND, at: BEHIND.at.clone().add(new THREE.Vector3(0, -2.5, -2.5)) }], grips: [GRIPS.hangs, GRIPS.hangs], chest: [-0.04, 0, 0] }) },
  bow: { long: 3, soon: 0.42, pose: (t) => (t < 1.7 ? { arms: right(LIMBS.heart), grips: [null, GRIPS.flat], hips: [0.16, 0, 0], at: [0, -0.6, -4], chest: [0.46, 0, 0], head: [0.22, 0, 0] } : {}) },
  squat: { long: 4.4, soon: 0.4, pose: (t) => (t < 2.8 ? { at: [0, -38, -13], hips: [0.42, 0, 0], chest: [0.36, 0, 0], head: [-0.3, 0, 0], arms: [FORTH, FORTH], grips: [GRIPS.flat, GRIPS.flat], feet: [[6, 0, 3, 0.4, 0.05, 0.42], [-6, 0, 3, -0.4, 0.05, 0.42]] } : {}) },
  jump: { long: 2.4, soon: 0.12, pose: (t) => {
    // Down, off the floor for as long as eighteen centimetres take, and down again to catch the weight.
    const air = t - 0.62
    const flies = air > 0 && air < 0.38 ? 490 * air * (0.38 - air) : 0
    const deep = t < 0.62 ? smootherstep(t, 0, 0.42) * (1 - smootherstep(t, 0.5, 0.62)) : t > 1 ? Math.exp(-((t - 1.13) ** 2) / 0.025) : 0
    const off = air > 0 && air < 0.38 ? 0.55 : 0
    return { at: [0, flies - 15 * deep, -3 * deep], hips: [0.2 * deep, 0, 0], chest: [0.24 * deep, 0, 0], arms: [swung(t < 0.5 ? -1.6 * deep : 1.5 * off - 0.4 * deep), swung(t < 0.5 ? -1.6 * deep : 1.5 * off - 0.4 * deep)], feet: [[0, flies, 0, 0.1, off, 0.2 * deep], [0, flies, 0, -0.1, off, 0.2 * deep]] }
  } },
  leg: { long: 5, soon: 0.36, pose: (t) => {
    const up = t < 3.6 ? 1 : 0
    return { at: [-7 * up, -0.4 * up, 0], hips: [0, 0, 0.04 * up], chest: [0.02, 0, -0.05 * up + 0.015 * Math.sin(t * 5)], feet: LEFT_KNEE(up), arms: up ? [limb([38, -50, 8], [0.5, -0.75, 0.3], [0.4, 0.75, 0.3]), limb([41, -48, 8], [0.5, -0.72, 0.3], [0.4, 0.75, 0.3])] : [null, null], grips: up ? [GRIPS.open, GRIPS.open] : [null, null] }
  } },
  walk: { long: 6.2, soon: 0.2, pose: (t) => {
    // Four steps forward, and back to where it was.
    const path = (s: number) => ({ x: 0, z: 46 * smootherstep(s, 0.2, 2.6) * (1 - smootherstep(s, 3.3, 5.8)), yaw: 0 })
    const goes = (t > 0.2 && t < 2.6) || (t > 3.3 && t < 5.8)
    const swing = goes ? Math.sin((t / 0.8) * TAU + 0.6) : 0
    return { at: [0, goes ? -1 + 0.8 * Math.abs(swing) : 0, path(t).z], hips: [0, 0.07 * swing, 0.02 * swing], chest: [0.03, -0.06 * swing, 0], feet: walks(t, 0.8, path, 6), arms: goes ? [swung(swing), swung(-swing)] : [null, null] }
  } },
  salute: { long: 3, soon: 0.2, pose: (t) => (t < 2.1 ? { arms: right(BROW), grips: [null, GRIPS.flat], chest: [-0.05, 0, 0], head: [-0.05, 0, 0], feet: [[-3, 0, 0, 0.3], [3, 0, 0, -0.3]] } : {}) },
  flex: { long: 4.2, soon: 0.3, face: (t) => (t < 2.6 ? 'stern' : 'broad'), pose: (t) => (t < 3.4 ? { arms: [FLEX, FLEX], grips: [GRIPS.fist, GRIPS.fist], shakes: t > 0.6 && t < 2.6 ? [0.12, 0.12, 0.1] : [0, 0, 0], chest: [-0.06, 0.12 * Math.sin(t * 1.7), 0], head: [0.02, t < 1.7 ? 0.45 : -0.45, 0] } : {}) },
  back: { long: 8.2, soon: 0.22, pose: (t) => {
    const path = (s: number) => ({ x: 0, z: 0, yaw: Math.PI * (smootherstep(s, 0.2, 2) + smootherstep(s, 5.8, 7.8)) })
    const turns = (t > 0.2 && t < 2) || (t > 5.8 && t < 7.8)
    const cross = t > 1.9 && t < 5.7
    return { at: [0, turns ? -0.8 : 0, 0], hips: [0, path(t).yaw, 0], head: [0, turns ? 0.3 : t > 3.6 && t < 4.6 ? 0.55 : 0, 0], feet: walks(t, 0.7, path), arms: cross ? [UNDER, OVER] : [null, null], grips: [GRIPS.hangs, GRIPS.hangs] }
  } },
  tongue: { long: 2.4, soon: 0.3, face: () => 'tongue', pose: () => ({ head: [-0.03, 0, 0.06] }) },
  mouth: { long: 2.6, soon: 0.3, face: () => 'open', pose: () => ({ head: [-0.06, 0, 0] }) },
  smile: { long: 3.4, soon: 0.3, face: () => 'broad', pose: () => ({ head: [0, 0, 0.05] }) },
  up: looks([0, 0.05], [10, 150, 160], [-0.3, 0]),
  down: looks([0, 0], [0, -170, 110], [0.36, 0]),
  leftward: looks([0, 0], [260, 0, 130], [0, 0.62]),
  rightward: looks([0, 0], [-260, 0, 130], [0, -0.62]),
}

/** Looks somewhere until it has seen it. */
function looks([, roll]: [number, number], at: Three, [bent, turned]: [number, number]): Doing {
  return { long: 2.8, soon: 0.3, look: (t) => (t < 2.1 ? at : null), pose: (t) => (t < 2.1 ? { head: [bent, turned, roll], chest: [0.2 * bent, 0.12 * turned, 0] } : {}) }
}
