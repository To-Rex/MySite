import * as THREE from 'three'
import { PARTS, type Order, type Part, type Posture } from '@/lib/acts'
import type { Mien } from '@/lib/mien'
import type { Limb } from './menArms'
import { GRIPS, LIMBS, bent, limb } from './menPoses'
import type { Doing } from './menActs'
import { REACHES, type HandOrder } from './menReach'
import { dangles, inChest, mirrored, walks, type Pose, type Step, type Three } from './menStance'

/**
 * What the person of `/men` does with its body because somebody told it to (README → The /men page → Moving). What
 * `keeps` a part of it goes on while other parts are told other things, until that part is told something else, is
 * let go, or tires. What a hand is put to is in menReach.ts, how it stands, sits or lies and which way it is turned in menPosture.ts.
 */

const TAU = Math.PI * 2
const { smootherstep } = THREE.MathUtils
/** So many seconds an arm is held up, and so many it looks where it was told to, before that is enough. */
const TIRES = 18
const LOOKS = 11
/** And an eye is shut for as long as anybody waits for it to open, almost. */
const SHUT = 60
/** Up from `from` to `to`, and down again as fast before it is over. */
const within = (t: number, from: number, to: number, end: number, back = to - from) => smootherstep(t, from, to) * (1 - smootherstep(t, end - back, end))

/** The hand over the head, the palm to whoever looks. */
const HIGH = bent([25, 26, 6], [0.04, 1, 0.08], [0.05, 0.08, -1], [30, 3, 8])
const BROW = bent([22, 0.5, 10.5], [-0.84, 0.5, 0.02], [0.45, 0.82, -0.32], [44, -14, 8])
const FLEX = bent([33, 2, 7], [-0.55, 0.8, 0.1], [0.75, 0.35, -0.5], [46, -19, 2])
const BEHIND = bent([7, -57, -17], [-0.72, -0.68, 0.08], [0.2, -0.1, -0.97], [29, -44, -13])
/** One forearm over the other before the chest, and the other under it. */
const OVER = bent([-9.5, -36, 20.5], [-0.92, 0.2, -0.34], [-0.14, 0.42, 0.9], [27, -47, 9])
const UNDER = bent([-7, -41.5, 16], [-0.9, 0.36, -0.24], [-0.1, 0.4, 0.9], [27, -48, 7])
const FORTH = bent([17, -34, 40], [-0.1, 0.05, 1], [0.1, 1, 0], [25, -44, 14])

const WIDE = bent([70, -20.5, 2], [1, 0.03, 0.04], [0, 1, 0], [45, -21, -1])
const AHEAD = bent([17.5, -23, 50], [-0.02, 0.03, 1], [0.12, 1, 0], [21, -27, 25])
const HIDES = bent([6.4, -12.5, 14.5], [-0.24, 0.96, -0.12], [0.22, 0.1, 0.97], [24, -38, 17])
const BENT: Pose = { at: [0, -5, -15], hips: [0.72, 0, 0], chest: [1.38, 0, 0], head: [0.25, 0, 0], feet: [[1, 0, 0, 0.08, 0, 0.05], [-1, 0, 0, -0.08, 0, 0.05]] }
const TOES = bent(inChest(BENT, [15, -108, 17]), [-0.05, 0.25, 1], [0.45, 0.9, -0.1], inChest(BENT, [22, -82, 16]))

const right = (arm: Limb): Pose['arms'] => [null, arm]
/** The same with its other side. */
const other = (does: Doing): Doing => ({
  ...does,
  keeps: does.keeps?.map((part) => (part.startsWith('left') ? part.replace('left', 'right') : part.replace('right', 'left')) as Part),
  pose: (t) => mirrored(does.pose(t)),
  ...(does.lids && { lids: (t) => [...does.lids!(t)].reverse() as [number, number] }),
  ...(does.look && { look: (t) => (([x, y, z]) => [-x, y, z] as const)(does.look!(t)!) }),
})
/** One arm of the two, or both. */
const holds = (arm: Limb, grip: keyof typeof GRIPS, sides: 'left' | 'right' | 'both', rest: Pose = {}): Doing => {
  const has = [sides !== 'right', sides !== 'left'] as const
  return { long: TIRES, soon: 0.34, keeps: (['left', 'right'] as const).filter((_, i) => has[i]), pose: () => ({ ...rest, arms: [has[0] ? arm : null, has[1] ? arm : null], grips: [has[0] ? GRIPS[grip] : null, has[1] ? GRIPS[grip] : null] }) }
}
const lifts = (k: 1 | -1): Doing => ({ long: 9, soon: 0.36, keeps: ['feet'], pose: (t) => {
  const [up, stays]: [Step, Step] = [[-3 * k, 24, 15, 0.05 * k, 0.3, 0.12], [2.5 * k, 0, 0]]
  return { at: [-7 * k, -0.4, 0], hips: [0, 0, 0.04 * k], chest: [0.02, 0, -0.05 * k + 0.015 * Math.sin(t * 5)], feet: k > 0 ? [up, stays] : [stays, up], arms: [limb([38, -50, 8], [0.5, -0.75, 0.3], [0.4, 0.75, 0.3]), limb([41, -48, 8], [0.5, -0.72, 0.3], [0.4, 0.75, 0.3])], grips: [GRIPS.open, GRIPS.open] }
} })
/** On one leg, the left one off the floor and there. */
const legs = (up: Step, rest: Pose): Doing => ({ long: 9, soon: 0.36, keeps: ['feet'], pose: (t) => ({ at: [-7, -0.4, 0], ...rest, chest: [rest.chest?.[0] ?? 0.02, 0, (rest.chest?.[2] ?? -0.05) + 0.015 * Math.sin(t * 5)], feet: [up, [2.5, 0, 0]], arms: [limb([38, -50, 8], [0.5, -0.75, 0.3], [0.4, 0.75, 0.3]), limb([41, -48, 8], [0.5, -0.72, 0.3], [0.4, 0.75, 0.3])], grips: [GRIPS.open, GRIPS.open] }) })
const KICK = legs([-3, 22, 59, 0.05, -0.55, 0.04], { hips: [-0.06, 0, 0.03], chest: [-0.1, 0, -0.05] })
const ASIDE = legs([37, 13, 0, 0.1, -0.05, 0], { hips: [0, 0, 0.1], chest: [0, 0, 0.12] })
const REAR = legs([-3, 13, -42, 0.05, 0.6, 0.02], { hips: [0.16, 0, 0.03], chest: [0.2, 0, -0.04] })
/** A step to there, where it stays for a while before it comes back. */
const steps = (x: number, z: number): Doing => ({ long: 11, soon: 0.2, keeps: ['feet'], pose: (t) => {
  const path = (s: number) => {
    const u = smootherstep(s, 0.1, 1.2) * (1 - smootherstep(s, 9.2, 10.3))
    return { x: x * u, z: z * u, yaw: 0 }
  }
  const { x: gone, z: far } = path(t)
  return { at: [gone, 0, far], feet: walks(t, 0.7, path) }
} })
const leans = (hips: Three, chest: Three, head: Three, at: Three = [0, 0, 0]): Doing => ({ long: LOOKS, soon: 0.45, keeps: ['waist'], pose: () => ({ at, hips, chest, head, ...(chest[0] > 0.3 && { arms: [dangles({ at, chest }), dangles({ at, chest })] }) }) })
/** With the eyes alone: the head would go some of the way by itself, and is held back. */
const gazes = (side: number, up: number): Doing => ({ long: LOOKS, soon: 0.3, keeps: ['gaze'], look: () => [200 * Math.sin(side), 4 + 200 * Math.sin(up), 200 * Math.cos(side) * Math.cos(up)], pose: () => ({ head: [0.4 * up, -0.42 * side, 0] }) })
const makes = (face: Doing['face'], head: Three, long = 9): Doing => ({ long, soon: 0.3, keeps: ['face'], face, pose: () => ({ head }) })
const brows = (mien: Partial<Mien>): Doing => ({ long: 8, soon: 0.3, keeps: ['brows'], mien: () => mien, pose: () => ({}) })
const shuts = (left: number, right: number): Doing => ({ long: SHUT, soon: 0.4, keeps: [...(left ? ['leftlid' as const] : []), ...(right ? ['rightlid' as const] : [])], lids: () => [left, right], pose: () => ({}) })
const waves: Doing = { long: 2.4, face: () => 'smile', soon: 0.2, pose: (t) => {
  const { at, way } = LIMBS.wave
  const swings = Math.sin(t * 11)
  return { arms: right({ ...LIMBS.wave, at: at.clone().setX(at.x + 3.5 * swings), way: way.clone().setX(way.x + 0.42 * swings) }), grips: [null, GRIPS.spread], head: [0, 0, 0.05], chest: [0, 0, 0.02] }
} }
const DEEP = limb([27, -72, 3], [0.1, -0.98, 0.1], [0.6, 0, 0.8])
const WINK: Doing = { long: 1.3, soon: 0.2, face: () => 'smile', lids: (t) => (t > 0.25 && t < 0.62 ? [1, 0] : [0, 0]), pose: (t) => ({ head: [t < 0.8 ? 0.05 : 0, 0.05, t < 0.8 ? -0.09 : 0] }) }
const tilts = (much: number): Doing => ({ long: LOOKS, soon: 0.36, keeps: ['head'], pose: () => ({ head: [0.02, 0, much] }) })
const swung = (much: number): Limb => limb([24, -73.5, 5 + 9 * much], [0.05, -0.98, 0.16 + 0.12 * much], [0.6, 0, 0.8])

const [LEFT, RIGHT] = [['left', 'leftgrip'], ['right', 'rightgrip']] as const satisfies readonly (readonly Part[])[]
/** What lets go of something it holds. */
export const FREES = {
  lower: [...LEFT, ...RIGHT],
  lowerleft: LEFT,
  lowerright: RIGHT,
  open: ['leftlid', 'rightlid'],
  openleft: ['leftlid'],
  openright: ['rightlid'],
  straight: ['head', 'gaze', 'waist'],
  calm: ['face', 'brows'],
  legdown: ['feet'],
  rest: PARTS,
} as const satisfies Partial<Record<Order, readonly Part[]>>
/** What is told of its posture and of what it holds already, and not in here. */
export type Bids = Extract<Order, Posture | 'faceleft' | 'faceright' | 'faceback' | 'front' | keyof typeof FREES>
export const ORDERED: Record<Exclude<Order, Bids>, Doing> = {
  ...(REACHES as Record<HandOrder, Doing>),
  right: holds(HIGH, 'flat', 'right', { head: [0, 0, 0.03] }),
  left: holds(HIGH, 'flat', 'left', { head: [0, 0, -0.03] }),
  hands: holds(HIGH, 'spread', 'both', { head: [-0.03, 0, 0] }),
  rightside: holds(WIDE, 'flat', 'right', { chest: [0, 0, 0.03] }),
  leftside: holds(WIDE, 'flat', 'left', { chest: [0, 0, -0.03] }),
  wide: holds(WIDE, 'flat', 'both', { chest: [-0.03, 0, 0] }),
  rightforth: holds(AHEAD, 'flat', 'right', { chest: [-0.02, 0.06, 0] }),
  leftforth: holds(AHEAD, 'flat', 'left', { chest: [-0.02, -0.06, 0] }),
  forth: holds(AHEAD, 'flat', 'both', { chest: [-0.05, 0, 0] }),
  hips: holds(LIMBS.hip, 'flat', 'both', { chest: [-0.03, 0, 0] }),
  behind: { ...holds(BEHIND, 'hangs', 'both'), soon: 0.42, pose: () => ({ arms: [BEHIND, { ...BEHIND, at: BEHIND.at.clone().add(new THREE.Vector3(0, -2.5, -2.5)) }], grips: [GRIPS.hangs, GRIPS.hangs], chest: [-0.04, 0, 0] }) },
  cross: { ...holds(OVER, 'hangs', 'both'), pose: () => ({ arms: [UNDER, OVER], grips: [GRIPS.hangs, GRIPS.hangs], chest: [-0.03, 0, 0], head: [-0.03, 0, 0.03] }) },
  hide: { ...holds(HIDES, 'flat', 'both', { head: [0.1, 0, 0] }), long: 5 },
  nod: { long: 1.7, soon: 0.16, pose: (t) => ({ head: [0.17 * Math.max(0, Math.sin(t * 8.4)) * within(t, 0, 0.12, 1.55), 0, 0] }) },
  shake: { long: 1.9, soon: 0.17, pose: (t) => ({ head: [0.02, 0.3 * Math.sin(t * 8.8) * within(t, 0, 0.2, 1.75), 0.02] }) },
  eyes: shuts(1, 1),
  shutleft: shuts(1, 0),
  shutright: shuts(0, 1),
  wink: WINK,
  winkright: other(WINK),
  waveleft: other(waves),
  bow: { long: 3, soon: 0.42, pose: (t) => (t < 1.7 ? { arms: right(LIMBS.heart), grips: [null, GRIPS.flat], hips: [0.16, 0, 0], at: [0, -0.6, -4], chest: [0.46, 0, 0], head: [0.22, 0, 0] } : {}) },
  bend: { long: 4.4, soon: 0.5, pose: (t) => (t < 3.2 ? { ...BENT, arms: [TOES, TOES], grips: [GRIPS.flat, GRIPS.flat] } : {}) },
  squat: { long: 4.4, soon: 0.4, pose: (t) => (t < 2.8 ? { at: [0, -38, -13], hips: [0.42, 0, 0], chest: [0.36, 0, 0], head: [-0.3, 0, 0], arms: [FORTH, FORTH], grips: [GRIPS.flat, GRIPS.flat], feet: [[6, 0, 3, 0.4, 0.05, 0.42], [-6, 0, 3, -0.4, 0.05, 0.42]] } : {}) },
  jump: { long: 2.4, soon: 0.12, pose: (t) => {
    // Down, off the floor for as long as eighteen centimetres take, and down again to catch the weight.
    const air = t - 0.62
    const flies = air > 0 && air < 0.38 ? 490 * air * (0.38 - air) : 0
    const deep = t < 0.62 ? smootherstep(t, 0, 0.42) * (1 - smootherstep(t, 0.5, 0.62)) : t > 1 ? Math.exp(-((t - 1.13) ** 2) / 0.025) : 0
    const off = air > 0 && air < 0.38 ? 0.55 : 0
    return { at: [0, flies - 15 * deep, -3 * deep], hips: [0.2 * deep, 0, 0], chest: [0.24 * deep, 0, 0], arms: [swung(t < 0.5 ? -1.6 * deep : 1.5 * off - 0.4 * deep), swung(t < 0.5 ? -1.6 * deep : 1.5 * off - 0.4 * deep)], feet: [[0, flies, 0, 0.1, off, 0.2 * deep], [0, flies, 0, -0.1, off, 0.2 * deep]] }
  } },
  leg: lifts(1),
  rightleg: lifts(-1),
  kickleft: KICK,
  kickright: other(KICK),
  asideleft: ASIDE,
  asideright: other(ASIDE),
  legbackleft: REAR,
  legbackright: other(REAR),
  tiptoe: { long: 8, soon: 0.4, keeps: ['feet'], pose: (t) => ({ at: [0.4 * Math.sin(t * 2.3), 5.2, 3], feet: [[0, 0, 0, 0, 0.42], [0, 0, 0, 0, 0.42]] }) },
  astride: { long: TIRES, soon: 0.4, keeps: ['feet'], pose: () => ({ at: [0, -2.7, 0], feet: [[13, 0, 0, 0.14], [-13, 0, 0, -0.14]] }) },
  stepleft: steps(32, 0),
  stepright: steps(-32, 0),
  stepforth: steps(0, 38),
  stepback: steps(0, -38),
  leanleft: leans([0, 0, -0.06], [0, 0, -0.34], [0, 0, -0.04], [-3, 0, 0]),
  leanright: leans([0, 0, 0.06], [0, 0, 0.34], [0, 0, 0.04], [3, 0, 0]),
  leanback: leans([-0.08, 0, 0], [-0.32, 0, 0], [0.1, 0, 0], [0, 0, 4]),
  leanforth: leans([0.12, 0, 0], [0.55, 0, 0], [-0.12, 0, 0], [0, 0, -5]),
  shoulders: { long: 2.8, soon: 0.12, pose: (t) => ({ chest: [0.02, 0.17 * Math.sin(t * 15) * within(t, 0, 0.3, 2.6), 0], shakes: [0, 0, 0.7 * within(t, 0, 0.3, 2.6)] }) },
  breathe: { long: 5.6, soon: 0.5, pose: (t) => (t < 2.4 ? { at: [0, 0.6, 0], chest: [-0.09, 0, 0], head: [-0.07, 0, 0], arms: [DEEP, DEEP] } : { at: [0, -0.5, 0], chest: [0.05, 0, 0], head: [0.05, 0, 0] }) },
  freeze: { long: 8, soon: 0.3, pose: () => ({}) },
  tremble: { long: 3.6, soon: 0.2, pose: (t) => ({ arms: [UNDER, OVER], grips: [GRIPS.fist, GRIPS.fist], shakes: [0.35, 0.35, 0.5], chest: [0.08, 0, 0], head: [0.04, 0.03 * Math.sin(t * 47), 0] }) },
  pause: { long: 1.2, soon: 0.35, pose: () => ({}) },
  roll: { long: 4.6, soon: 0.2, pose: (t) => {
    const [round, much] = [(TAU * t) / 2.1, within(t, 0, 0.5, 4.4)]
    return { head: [(0.06 + 0.24 * Math.cos(round)) * much, 0, 0.32 * Math.sin(round) * much] }
  } },
  gazeleft: gazes(0.6, 0),
  gazeright: gazes(-0.6, 0),
  gazeup: gazes(0, 0.5),
  // The lids go down with the eyes.
  gazedown: { ...gazes(0, -0.5), lids: () => [0.3, 0.3] },
  tongue: makes(() => 'tongue', [-0.03, 0, 0.06]),
  mouth: makes(() => 'open', [-0.06, 0, 0]),
  smile: makes(() => 'broad', [0, 0, 0.05], 7),
  laugh: { long: 3, soon: 0.2, face: () => 'laugh', pose: (t) => ({ head: [-0.1, 0, 0.03], chest: [-0.03 + 0.025 * Math.sin(t * 22), 0, 0] }) },
  teeth: makes(() => 'bared', [-0.04, 0, 0], 6),
  brows: brows({ browL: 1, browR: 1 }),
  browleft: brows({ browL: 1.1 }),
  browright: brows({ browR: 1.1 }),
  frown: brows({ frown: 1.1, squint: 0.2 }),
  stare: brows({ stare: 1.1, browL: 0.6, browR: 0.6 }),
  walk: { long: 6.2, soon: 0.2, pose: (t) => {
    // Four steps forward, and back to where it was.
    const path = (s: number) => ({ x: 0, z: 46 * smootherstep(s, 0.2, 2.6) * (1 - smootherstep(s, 3.3, 5.8)), yaw: 0 })
    const goes = (t > 0.2 && t < 2.6) || (t > 3.3 && t < 5.8)
    const swing = goes ? Math.sin((t / 0.8) * TAU + 0.6) : 0
    return { at: [0, goes ? -1 + 0.8 * Math.abs(swing) : 0, path(t).z], hips: [0, 0.07 * swing, 0.02 * swing], chest: [0.03, -0.06 * swing, 0], feet: walks(t, 0.8, path, 6), arms: goes ? [swung(swing), swung(-swing)] : [null, null] }
  } },
  run: { long: 5, soon: 0.1, pose: (t) => {
    // On the spot, with a stride of six tenths of a second.
    const much = within(t, 0, 0.4, 5)
    const swing = Math.sin((t / 0.6) * TAU)
    const foot = (k: 1 | -1): Step => [-3 * k * much, 21 * much * Math.max(0, k * swing), -9 * much * Math.max(0, k * swing), 0, much * (0.2 + 0.75 * Math.max(0, k * swing)), 0.05]
    const arm = (k: 1 | -1) => bent([19, -45 + 5 * k * -swing, 14 - 11 * k * swing], [-0.2, 0.35 - 0.2 * k * swing, 0.9], [0.95, 0.1, 0.15], [27, -46, -11 - 4 * k * swing])
    return { at: [0, much * (-3.5 + 4.5 * Math.abs(swing)), 0], hips: [0.05 * much, 0.08 * swing * much, 0], chest: [0.1 * much, -0.1 * swing * much, 0], feet: [foot(1), foot(-1)], arms: t < 4.7 ? [arm(1), arm(-1)] : [null, null], grips: [GRIPS.hangs, GRIPS.hangs] }
  } },
  salute: { long: 3, soon: 0.2, pose: (t) => (t < 2.1 ? { arms: right(BROW), grips: [null, GRIPS.flat], chest: [-0.05, 0, 0], head: [-0.05, 0, 0], feet: [[-3, 0, 0, 0.3], [3, 0, 0, -0.3]] } : {}) },
  flex: { long: 4.2, soon: 0.3, face: (t) => (t < 2.6 ? 'stern' : 'broad'), pose: (t) => (t < 3.4 ? { arms: [FLEX, FLEX], grips: [GRIPS.fist, GRIPS.fist], shakes: t > 0.6 && t < 2.6 ? [0.12, 0.12, 0.1] : [0, 0, 0], chest: [-0.06, 0.12 * Math.sin(t * 1.7), 0], head: [0.02, t < 1.7 ? 0.45 : -0.45, 0] } : {}) },
  back: { long: 8.2, soon: 0.22, pose: (t) => {
    const path = (s: number) => ({ x: 0, z: 0, yaw: Math.PI * (smootherstep(s, 0.2, 2) + smootherstep(s, 5.8, 7.8)) })
    const turns = (t > 0.2 && t < 2) || (t > 5.8 && t < 7.8)
    const cross = t > 1.9 && t < 5.7
    return { at: [0, turns ? -0.8 : 0, 0], hips: [0, path(t).yaw, 0], head: [0, turns ? 0.3 : t > 3.6 && t < 4.6 ? 0.55 : 0, 0], feet: walks(t, 0.7, path), arms: cross ? [UNDER, OVER] : [null, null], grips: [GRIPS.hangs, GRIPS.hangs] }
  } },
  up: looks([10, 150, 160], [-0.42, 0]),
  down: looks([0, -170, 110], [0.44, 0]),
  leftward: looks([260, 0, 130], [0, 0.72]),
  rightward: looks([-260, 0, 130], [0, -0.72]),
  lookback: { ...looks([200, 0, -200], [0, 0.85], [0.05, 0.8, 0]), long: 5 },
  tiltleft: tilts(-0.36),
  tiltright: tilts(0.36),
}

/** Looks somewhere, head and eyes, and with its shoulders as far as the neck does not go by itself. */
function looks(at: Three, [bent, turned]: [number, number], chest: Three = [0.12 * bent, 0.14 * turned, 0]): Doing {
  return { long: LOOKS, soon: 0.34, keeps: ['head'], look: () => at, pose: () => ({ head: [bent, turned, 0], chest }) }
}
