import * as THREE from 'three'
import type { Dance } from '@/lib/acts'
import { menDanceFile } from '@/lib/menFiles'
import type { Limb } from './menArms'
import { unpack, type Tables } from './menFigure'
import type { Grip } from './menHands'
import { GRIPS, LIMBS } from './menPoses'
import type { Pose, Step, Three } from './menStance'

/**
 * Three dances for the person of `/men`. Each was danced by somebody, and is their
 * movement: the polka by a teacher of the music and art school No. 3 in Andijon,
 * the lazgi by dancers of Khorezm (tools/portrait/dance/folk.py measured both in
 * films their makers gave to everybody), and the third by a dancer of today
 * (tools/portrait/dance/modern.py). They go by the beat of what is played
 * (features/sound/drummer.ts).
 */

const { hip: SEVENTH, heart: HEART, thumb: THUMB } = LIMBS
const { flat, spread, open, fist, thumb, snap, snapped, hangs } = GRIPS

interface DanceFile extends Tables<'rows'> {
  low: number[]
  fine: number[]
  beats: number
}
/** What somebody danced: so many numbers to a moment, and so many moments to a beat. */
interface Danced {
  rows: Uint16Array
  low: number[]
  fine: number[]
  beats: number
  every: number
  long: number
}
const danced = new Map<Dance, Danced>()
const coming = new Map<Dance, Promise<void>>()
/** Sends for it. It can be asked for again if that fails. */
export function danceToo(dance: Dance): Promise<void> {
  const comes =
    coming.get(dance) ??
    unpack<DanceFile>(menDanceFile(dance)).then(
      ({ low, fine, beats, part }) => {
        const rows = part('rows')
        const long = rows.length / low.length - 1
        danced.set(dance, { rows, low, fine, beats, every: long / beats, long })
      },
      (error: unknown) => {
        coming.delete(dance)
        throw error
      },
    )
  coming.set(dance, comes)
  return comes
}

/** All the numbers at a beat, on a smooth line through the moments before and after it; none once it is over. */
export function momentOf(dance: Dance, beat: number): number[] | null {
  const it = danced.get(dance)
  if (!it || beat >= it.beats) return null
  const { rows, low, fine, every, long } = it
  const t = Math.max(0, beat * every)
  const n = Math.min(long - 1, Math.floor(t))
  const u = t - n
  const at = (k: number, c: number) => rows[Math.min(long, Math.max(0, k)) * low.length + c]!
  return low.map((from, c) => {
    const [a, p, q, z] = [at(n - 1, c), at(n, c), at(n + 1, c), at(n + 2, c)]
    return from + fine[c]! * (p + 0.5 * u * (q - a + u * (2 * a - 5 * p + 4 * q - z + u * (3 * (p - q) + z - a))))
  })
}

/** Fingers that are snapped on the beat, so many beats apart. */
const snaps = (beat: number, every = 1): Grip => (((beat % every) + every) % every < every * 0.42 ? snapped : snap)

type Held = readonly [left: Grip, right: Grip]
const SNAPS = (beat: number): Held => [snaps(beat), snaps(beat)]
/** How the hands were held cannot be read from joints: as they are seen in the film, or loose, and shut where the arms are thrown. */
const GRIPPED: Record<Dance, readonly (readonly [from: number, grips: Held | ((beat: number) => Held)])[]> = {
  polka: [[0, [flat, flat]]],
  // Snapped where the arms play by themselves, and bent up flat where they are held out before it.
  lazgi: [[0, SNAPS], [12, [flat, flat]], [36, SNAPS], [54, [flat, flat]], [66, SNAPS]],
  modern: [[0, [hangs, hangs]], [4, [fist, hangs]], [6, [open, open]], [10, [fist, fist]], [14, [open, hangs]], [18, [hangs, open]], [22, [fist, fist]], [25, [spread, open]], [28, [hangs, fist]], [30, [open, open]]],
}
/** And there it stands: the two old ones end with thanks. */
const THANKS: Pose = { arms: [null, HEART], grips: [null, flat], hips: [0.08, 0, 0], chest: [0.24, 0, 0], head: [0.13, 0, 0], at: [0, -1, -3] }
const ENDS: Record<Dance, Pose> = { polka: THANKS, lazgi: THANKS, modern: { arms: [SEVENTH, THUMB], grips: [fist, thumb], at: [3, 0, 0], head: [-0.05, 0, 0.09], hips: [0, 0, 0.04] } }

const dances = (dance: Dance) => (b: number): Pose => {
  const row = momentOf(dance, b)
  if (!row) return ENDS[dance]
  const three = (i: number): Three => [row[i]!, row[i + 1]!, row[i + 2]!]
  const arm = (i: number): Limb => ({ at: new THREE.Vector3(...three(i)), way: new THREE.Vector3(...three(i + 3)), back: new THREE.Vector3(...three(i + 6)), swing: row[i + 9]!, much: 1 })
  const grips = GRIPPED[dance].filter(([from]) => from <= b).at(-1)![1]
  return { at: three(0), hips: three(3), chest: three(6), head: three(9), feet: [row.slice(12, 18) as unknown as Step, row.slice(18, 24) as unknown as Step], arms: [arm(24), arm(34)], grips: typeof grips === 'function' ? grips(b) : grips }
}

/** What there is to do at a beat, and how soon it is there. */
export const STEPS: Record<Dance, { soon: number; pose: (beat: number) => Pose }> = {
  lazgi: { soon: 0.07, pose: dances('lazgi') },
  polka: { soon: 0.06, pose: dances('polka') },
  modern: { soon: 0.07, pose: dances('modern') },
}
