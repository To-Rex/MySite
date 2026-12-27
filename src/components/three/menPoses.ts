import * as THREE from 'three'
import { Arm, type Limb } from './menArms'
import { HANGING, type Grip } from './menHands'

/**
 * How the arms and hands of `/men` are held for what they say. All of it is told
 * as the left arm has it, in centimetres from the middle of the head (menArms.ts).
 */

type Three = readonly [number, number, number]
export const limb = (at: Three, way: Three, back: Three, swing = 0, much = 1): Limb => ({ at: new THREE.Vector3(...at), way: new THREE.Vector3(...way), back: new THREE.Vector3(...back), swing, much })

const ARM = new Arm(0)
/** The same by where the elbow is, as near to there as it gets. */
export const bent = (at: Three, way: Three, back: Three, elbow: Three): Limb => limb(at, way, back, ARM.swing(new THREE.Vector3(...at), new THREE.Vector3(...elbow)))

const finger = (a: number, b: number, c: number, spread = 0) => [a, b, c, spread] as const
const SHUT = [finger(78, 96, 50, 2), finger(80, 98, 52), finger(81, 96, 52, -2), finger(81, 91, 49, -4)] as const

/** Where the thumb lies in each was worked out so that its skin touches what it lies on and is not in it (tests/unit/menGrips.test.ts). */
export const GRIPS = {
  hangs: HANGING,
  flat: { fingers: [finger(4, 5, 3, 5), finger(4, 5, 3), finger(5, 6, 3, -5), finger(7, 7, 4, -10)], thumb: [2, 0, 0, -6, -6] },
  spread: { fingers: [finger(2, 8, 5, 15), finger(0, 8, 5, 3), finger(3, 10, 6, -9), finger(6, 12, 7, -22)], thumb: [-16, -10, 0, -6, -8] },
  open: { fingers: [finger(12, 16, 8, 10), finger(16, 20, 10, 2), finger(21, 24, 12, -6), finger(26, 26, 13, -15)], thumb: [-8, -6, 0, 0, 0] },
  /** The thumb across the first two of the others. */
  fist: { fingers: SHUT, thumb: [12, -34, -17, -9, 47] },
  thumb: { fingers: SHUT, thumb: [-14, -6, 0, -10, -16] },
  finger: { fingers: [SHUT[0], finger(-4, 3, 2), ...SHUT.slice(2)], thumb: [13, -30, -6, -4, 56] },
  point: { fingers: [finger(2, 6, 3, 2), ...SHUT.slice(1)], thumb: [6, -34, -9, -3, 47] },
  one: { fingers: [finger(0, 4, 3, 2), ...SHUT.slice(1)], thumb: [13, -30, -6, -4, 56] },
  two: { fingers: [finger(0, 4, 3, 12), finger(0, 5, 3, -7), ...SHUT.slice(2)], thumb: [16, -36, -14, -4, 60] },
  three: { fingers: [finger(0, 4, 3, 12), finger(0, 5, 3, 1), finger(2, 6, 4, -11), SHUT[3]], thumb: [18, -44, -14, 0, 60] },
  four: { fingers: [finger(0, 5, 3, 12), finger(0, 5, 3, 3), finger(2, 6, 4, -6), finger(4, 8, 5, -17)], thumb: [16, -40, 4, 0, 46] },
  /** Round a bowl, and finger and thumb together. */
  cup: { fingers: [finger(26, 30, 14, 8), finger(30, 34, 16, 2), finger(36, 38, 18, -5), finger(42, 38, 18, -11)], thumb: [2, -34, 12, 4, 14] },
  pinch: { fingers: [finger(44, 44, 22, 4), finger(24, 26, 12, 2), finger(18, 20, 10, -8), finger(16, 18, 9, -16)], thumb: [17, -25, 7, -10, 12] },
  /** The middle finger against the thumb, and where it lands when it is let go. */
  snap: { fingers: [finger(24, 34, 16, 6), finger(62, 56, 18, 1), finger(72, 84, 48, -2), finger(74, 84, 48, -5)], thumb: [-7, -23, -24, 26, 9] },
  snapped: { fingers: [finger(14, 26, 12, 6), finger(80, 96, 50, 1), finger(76, 90, 50, -2), finger(76, 86, 48, -5)], thumb: [-4, -8, 0, 4, 8] },
} satisfies Record<string, Grip>

export const LIMBS = {
  /** On the heart: the right hand's. */
  heart: limb([2.5, -34, 14.2], [-0.95, 0.3, -0.02], [0.05, 0.12, 1], 0.45),
  wave: limb([15.5, -14, 20], [0.12, 1, 0.12], [0.1, 0.1, -1], 0.25),
  thumb: limb([9, -33, 31], [-0.35, 0.1, 0.94], [0.92, 0.05, 0.36]),
  finger: limb([9, -25, 27], [-0.08, 1, 0.06], [0.05, 0, 1]),
  point: limb([10, -28, 34], [-0.3, 0.04, 0.95], [0.45, 0.88, 0.1]),
  shrug: limb([18, -42, 23], [0.5, 0.14, 0.8], [-0.1, -1, 0.15], 0.1),
  away: limb([18, -31, 28], [0.45, 0.45, 0.6], [0.1, 0.65, -0.72], 0.2),
  clap: limb([2.6, -40, 25], [-0.12, 0.66, 0.72], [1, 0.05, 0.1], 0.2),
  forehead: limb([10.5, 3.5, 12.5], [-0.9, 0.3, 0.1], [0.25, 0.25, 0.92], 0.7),
  watch: limb([3, -33, 22], [-0.97, 0.05, 0.2], [0.05, 0.75, -0.66], 0.5),
  /** Both hands pushed away, palms out. */
  stretch: limb([6.5, -26, 45], [-0.93, 0.3, 0.12], [0.1, 0.05, -1], 0.35),
  /** A bowl of tea, held and at the mouth. */
  cup: limb([12, -37, 26], [-0.72, 0.3, 0.62], [0.72, 0.1, 0.68], 0.1),
  sip: limb([12.5, -13.5, 17], [-0.78, 0.55, 0.2], [0.42, 0.1, 0.9], 0.35),
  /** On the thigh of whoever sits. */
  knee: limb([14.5, -61, 21], [-0.12, -0.25, 0.95], [0.12, 0.97, 0.22], 0.35),
  /** On the thigh of whoever kneels, on the belly, and beside whoever lies. */
  thigh: limb([15.5, -65, 13], [-0.1, -0.86, 0.5], [0.14, 0.5, 0.86], 0.3),
  belly: limb([5.5, -49, 14.5], [-0.93, -0.3, 0.12], [0.06, 0.12, 0.99], 0.25),
  along: limb([31, -70, -7], [0.12, -0.99, 0], [0.25, 0.02, 0.97], 0.1),
  /** One hand in the other before the belt. */
  folded: limb([7, -57, 17], [-0.85, -0.35, 0.35], [0.1, 0.35, 0.92], 0.25),
  hip: limb([20.5, -60, 3], [-0.62, -0.62, 0.45], [0.75, -0.3, 0.6], 1.2),
} satisfies Record<string, Limb>
