import { MIDDLE, PAIRED, SHAPES, SIDES, TOUCHED, type Shape, type Touched } from '@/lib/acts'
import type { Limb } from './menArms'
import type { Doing } from './menActs'
import { GRIPS, LIMBS, bent, limb } from './menPoses'
import { dangles, inRoom, mirrored, type Pose } from './menStance'

/**
 * What a hand of `/men` is put to, and how it is shut and shown (README → The /men page → Moving): each once, as the
 * left hand has it, and the right hand does the same in the mirror. Where it lies was worked out so that its skin
 * touches the skin that is there and is not in it (tests/unit/menReach.test.ts).
 */

type Own = (typeof MIDDLE)[number] | (typeof PAIRED)[number]
interface Reach {
  at: Limb
  grip: keyof typeof GRIPS
  /** What the rest of it does for that. What bends down lets the other arm hang from its shoulder. */
  rest?: Pose
  /** It goes with the head, wherever that is turned. */
  headed?: boolean
}

/** Bent down as far as the knees, and in a squat as far as the feet. */
const STOOPS: Pose = { at: [0, -9, -13], hips: [0.4, 0, 0], chest: [0.86, 0, 0], head: [-0.3, 0, 0], feet: [[2, 0, 0, 0.12, 0, 0.08], [-2, 0, 0, -0.12, 0, 0.08]] }
const CROUCHES: Pose = { at: [0, -46, -15], hips: [0.55, 0, 0], chest: [1.02, 0, 0], head: [-0.4, 0, 0], feet: [[6, 0, 3, 0.4, 0.05, 0.42], [-6, 0, 3, -0.4, 0.05, 0.42]] }

/** To its own side, or to what there is one of. */
const OWN: Record<Own, Reach> = {
  nose: { at: bent([12.5, -11.3, 18.9], [-0.65, 0.7, -0.3], [0.47, 0.22, 0.85], [27, -32, 25]), grip: 'point', headed: true },
  mouth: { at: bent([13.2, -9.8, 18.8], [-0.81, 0.49, -0.32], [0.34, 0.1, 0.93], [29, -30, 26]), grip: 'flat', headed: true },
  chin: { at: bent([10.6, -20.7, 13.9], [-0.48, 0.81, -0.34], [0.68, 0.33, 0.66], [20, -44, 16]), grip: 'hangs', rest: { head: [0.03, 0, -0.05] }, headed: true },
  forehead: { at: limb([10.8, 7.6, 12], [-0.92, 0.22, 0.02], [0.22, 0.3, 0.93], 0.7), grip: 'flat', rest: { head: [0.05, 0, 0] }, headed: true },
  crown: { at: bent([7.5, 14, -2.3], [-0.95, 0.31, 0.05], [0.21, 0.96, -0.16], [33, 11, 2]), grip: 'open', rest: { head: [0.05, 0, -0.03] }, headed: true },
  nape: { at: bent([13.4, -9.4, -10.4], [-0.78, 0.11, 0.62], [0.86, 0.4, -0.32], [32, 8, -12]), grip: 'open', rest: { head: [0.08, 0, 0] } },
  throat: { at: bent([11.3, -17.3, 12.1], [-0.63, 0.39, -0.68], [0.64, 0.16, 0.75], [24, -35, 24]), grip: 'open', rest: { head: [-0.06, 0, 0] } },
  chest: { at: LIMBS.heart, grip: 'flat' },
  belly: { at: LIMBS.belly, grip: 'flat' },
  back: { at: bent([7, -57, -17], [-0.72, -0.68, 0.08], [0.2, -0.1, -0.97], [29, -44, -13]), grip: 'flat', rest: { chest: [-0.04, 0, 0] } },
  eye: { at: bent([9.8, -10.8, 14.6], [-0.19, 0.93, -0.31], [0.71, 0.24, 0.66], [21, -30, 28]), grip: 'flat', headed: true },
  ear: { at: bent([14.9, -3.3, 10.8], [0.07, 0.3, -0.95], [0.86, 0.5, -0.13], [31, -14, 28]), grip: 'pinch', rest: { head: [0, 0, -0.07] }, headed: true },
  cheek: { at: bent([10.4, -16.6, 13.4], [0.16, 0.86, -0.48], [0.97, 0.2, 0.12], [16, -37, 24]), grip: 'open', rest: { head: [0, 0, -0.06] }, headed: true },
  shoulder: { at: bent([22, -7.6, 15.6], [-0.2, -0.42, -0.88], [0, 0.9, -0.43], [27, -33, 25]), grip: 'hangs' },
  hip: { at: LIMBS.hip, grip: 'flat' },
  knee: { at: inRoom(STOOPS, [14.5, -101, 9.5], [-0.08, -0.86, 0.5], [0.12, 0.5, 0.86], [27, -84, 8]), grip: 'open', rest: STOOPS },
  foot: { at: inRoom(CROUCHES, [20, -142, 6], [-0.02, -0.72, 0.69], [0.1, 0.6, 0.8], [30, -118, 6]), grip: 'open', rest: CROUCHES },
}
/** And across, to the other side. */
const ACROSS: Record<(typeof PAIRED)[number], Reach> = {
  eye: { at: bent([7.7, -8.4, 16.3], [-0.56, 0.8, -0.21], [0.08, 0.36, 0.93], [20, -28, 28]), grip: 'flat', headed: true },
  ear: { at: bent([-8.7, -10.4, 12.9], [-0.37, 0.8, -0.47], [-0.53, 0.59, 0.61], [6, -28, 25]), grip: 'pinch', rest: { head: [0, 0, 0.05] }, headed: true },
  cheek: { at: bent([-1.8, -14.2, 17.4], [-0.5, 0.8, -0.34], [-0.5, 0.05, 0.86], [18, -34, 26]), grip: 'open', headed: true },
  shoulder: { at: bent([-6.3, -21.9, 19.2], [-0.83, 0.27, -0.5], [0.05, 0.61, 0.79], [13, -40, 20]), grip: 'open' },
  hip: { at: bent([-4, -54, 17.5], [-0.95, -0.2, -0.2], [0, 0.15, 0.98], [26, -46, 10]), grip: 'flat' },
  knee: { at: inRoom(STOOPS, [-6, -101, 14], [-0.55, -0.72, 0.42], [-0.05, 0.5, 0.86], [18, -84, 14]), grip: 'open', rest: STOOPS },
  foot: { at: inRoom(CROUCHES, [-10, -142, 9], [-0.4, -0.68, 0.6], [0, 0.6, 0.8], [16, -118, 14]), grip: 'open', rest: CROUCHES },
}

const SHOWN = limb([14, -15, 25], [0.05, 1, 0.1], [0.05, 0.08, -1], 0.3)
/** How it shows them, unless its arm is told to be somewhere else. */
const SHOWS: Record<Shape, Reach> = {
  one: { at: SHOWN, grip: 'one' },
  two: { at: SHOWN, grip: 'two' },
  three: { at: SHOWN, grip: 'three' },
  four: { at: SHOWN, grip: 'four' },
  five: { at: SHOWN, grip: 'spread' },
  fist: { at: limb([14, -22, 27], [0, 1, 0.05], [0.1, 0.1, -1], 0.3), grip: 'fist' },
  thumbup: { at: LIMBS.thumb, grip: 'thumb' },
  pointing: { at: LIMBS.point, grip: 'point' },
}

/** So many seconds a hand stays where it is put, and so many it shows something. */
const [STAYS, SHOWN_FOR] = [14, 11]
const own = (touched: Touched, side: string): Reach => {
  const it = touched.replace(/^(left|right)/, '')
  return touched.startsWith(it === touched ? '' : side) ? OWN[it as Own] : ACROSS[it as (typeof PAIRED)[number]]
}
const puts = ({ at, grip, rest, headed }: Reach, side: 'left' | 'right', long: number, arm: boolean): Doing => {
  const pose: Pose = { ...rest, arms: [at, rest?.at ? dangles(rest) : null], grips: [GRIPS[grip], null] }
  const mine = side === 'left' ? pose : mirrored(pose)
  return { long, soon: 0.34, headed, bends: !!rest?.at, keeps: arm ? [side, `${side}grip`] : [`${side}grip`], pose: () => mine }
}

export type HandOrder = `${'left' | 'right'}hand_${Touched | Shape}`
export const REACHES = Object.fromEntries(
  SIDES.flatMap((side) => [
    ...TOUCHED.map((touched) => [`${side}hand_${touched}`, puts(own(touched, side), side, STAYS, true)] as const),
    ...SHAPES.map((shape) => [`${side}hand_${shape}`, puts(SHOWS[shape], side, SHOWN_FOR, false)] as const),
  ]),
) as unknown as Record<HandOrder, Doing>
