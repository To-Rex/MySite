import type { Posture } from '@/lib/acts'
import { LEGS, WAIST_AT } from './menLegs'
import { GRIPS, LIMBS, bent } from './menPoses'
import { inChest, walks, type Pose, type Step, type Three } from './menStance'

/**
 * How the person of `/men` is when it does nothing in particular: on its feet, on a stool or on the floor, and turned
 * whichever way it was told to (README → The /men page → Moving). It gets from one to another as people do, down
 * through a squat and up through it again; all that its arms and head do besides is laid over it (menActs.ts).
 */

/** Where it is, and which way it is turned: everything is told as if it stood in the middle and faced whoever looks. */
export interface Place {
  x: number
  z: number
  yaw: number
}

interface Way {
  /** What it goes through to get there. */
  from: Way | null
  /** For how many seconds it is on its way there, and how fast its joints go. */
  long: number
  soon: number
  pose: Pose
}
const way = (from: Way | null, long: number, soon: number, pose: Pose): Way => ({ from, long, soon, pose })
/** A hand somewhere in the room, for whoever is held like that. */
const reaching = (pose: Pose, at: Three, to: Three, back: Three, elbow: Three) => bent(inChest(pose, at), to, back, inChest(pose, elbow))

const REST = [0, 1].map((side) => LEGS.legAt.value[side * 3 + 2]!)
const up = way(null, 0.7, 0.42, {})
const stool = way(up, 1.1, 0.8, { at: [0, -36, -27], hips: [-0.06, 0, 0], chest: [0.05, 0, 0], feet: [[3, 0, 13, 0.18, 0, 0.12], [-3, 0, 13, -0.18, 0, 0.12]], arms: [LIMBS.knee, LIMBS.knee], grips: [GRIPS.flat, GRIPS.flat] })

/** So far it turns aside to lie down, or nothing would be seen of it but its feet. */
const ASIDE = 1.72
/** A foot so far ahead of the small of the back and out to its side, whichever way that is turned. */
const foot = ({ at = [0, 0, 0] }: Pose, turned: number, side: 0 | 1, ahead: number, out: number, ...how: [yaw: number, heel: number, out: number]): Step => {
  const [s, c, k] = [Math.sin(turned), Math.cos(turned), side ? -out : out]
  return [at[0] + ahead * s + k * c - REST[side]!.x, 0, WAIST_AT.z + at[2] + ahead * c - k * s - REST[side]!.z, ...how]
}
const SQUATS: Pose = { at: [0, -62, -17], hips: [0.42, 0.2, 0], chest: [0.62, 0.2, 0], head: [-0.25, -0.1, 0], feet: [[4, 0, 2, 0.5, 0.42, 0.35], [-5, 0, -4, -0.1, 0.5, 0.35]] }
const squat = way(up, 0.85, 0.46, { ...SQUATS, arms: [null, reaching(SQUATS, [30, -146, -20], [0.2, -0.9, 0.35], [0.1, 0.35, 0.93], [36, -118, -24])], grips: [null, GRIPS.spread] })
// With its legs crossed, as people sit at a meal.
const FLOOR: Pose = { at: [0, -79.5, -26], hips: [-0.1, 0, 0], chest: [0.2, 0, 0], head: [-0.06, 0, 0] }
FLOOR.feet = [foot(FLOOR, 0, 0, 31, -9, -1, 0, 2.05), foot(FLOOR, 0, 1, 21, -10, 1, 0, 2.05)]
const lapped = reaching(FLOOR, [27, -134, 3], [0.42, -0.32, 0.85], [0.15, 0.95, 0.28], [33, -119, -24])
const floor = way(squat, 0.95, 0.5, { ...FLOOR, arms: [lapped, lapped], grips: [GRIPS.hangs, GRIPS.hangs] })

const SITS: Pose = { at: [-10, -80, -30], hips: [-0.3, ASIDE, 0], chest: [0.1, ASIDE - 0.1, 0], head: [0, -0.6, 0] }
SITS.feet = [foot(SITS, ASIDE, 0, 58, 8, ASIDE, 0, 0.1), foot(SITS, ASIDE, 1, 64, 9, ASIDE, 0, 0.1)]
const aside = way(squat, 1, 0.5, SITS)
const HALF: Pose = { at: [-20, -84, -31], hips: [-0.85, ASIDE, 0], chest: [-0.68, ASIDE, 0], head: [0.3, -0.5, 0] }
HALF.feet = [foot(HALF, ASIDE, 0, 62, 9, ASIDE, 0, 0.05), foot(HALF, ASIDE, 1, 92, 10, ASIDE, -0.7, 0.05)]
const half = way(aside, 0.6, 0.46, HALF)
const LIES: Pose = { at: [-30, -94.5, -32], hips: [-1.52, ASIDE, 0], chest: [-1.53, ASIDE, 0], head: [0.16, -0.78, 0] }
LIES.feet = [foot(LIES, ASIDE, 0, 70, 10, ASIDE, 0, 0.04), foot(LIES, ASIDE, 1, 105, 11, ASIDE - 0.2, -1.3, 0.1)]
const lie = way(half, 1, 0.62, { ...LIES, arms: [LIMBS.belly, LIMBS.along], grips: [GRIPS.flat, GRIPS.hangs] })

const knee = way(up, 0.7, 0.44, { at: [0, -27, -8], hips: [0.1, 0, 0], chest: [0.22, 0, 0], feet: [[2, 0, 24, 0.1, 0, 0.1], [-1, 0, -26, -0.1, 0.95, 0.06]] })
const kneel = way(knee, 0.8, 0.5, { at: [0, -40.5, 0], hips: [0.03, 0, 0], chest: [0.04, 0, 0], feet: [[1, 0, -33, 0.05, 1.32, 0.08], [-1, 0, -33, -0.05, 1.32, 0.08]], arms: [LIMBS.thigh, LIMBS.thigh], grips: [GRIPS.flat, GRIPS.flat] })
// On its heels, as people sit down in a long coat, which would gape over crossed legs.
const lap = bent([13.5, -58.5, 23], [-0.14, -0.66, 0.74], [0.1, 0.74, 0.66], [30, -43, -3])
const heels = way(knee, 0.9, 0.5, { at: [0, -62, -19], hips: [0.02, 0, 0], chest: [0.06, 0, 0], feet: [[-2, 0, -38, -0.12, 1.45, 0.24], [2, 0, -38, 0.12, 1.45, 0.24]], arms: [lap, lap], grips: [GRIPS.flat, GRIPS.flat] })

export const WAYS: Record<Posture, Way> = { stand: up, sit: stool, floor, kneel, lie }

const chain = (to: Way): Way[] => (to.from ? [...chain(to.from), to] : [to])
/** The next one on the way from one to another: up as far as both have gone, and down again from there. */
function next(from: Way, to: Way): Way {
  const there = chain(to)
  const at = there.indexOf(from)
  // Down there already, it need not come up to turn aside, or back.
  if (from === floor && there.includes(aside)) return aside
  if (from === aside && to === floor) return floor
  return at < 0 ? from.from! : there[at + 1] ?? from
}

/** The same, somewhere else and turned. */
export function placed({ at = [0, 0, 0], hips = [0, 0, 0], chest = hips, feet = [[0, 0, 0], [0, 0, 0]], ...rest }: Pose, { x, z, yaw }: Place): Pose {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
  /** Where something goes that was so far from where it is at rest. */
  const goes = (from: { x: number; z: number }, dx: number, dz: number) => [c * (from.x + dx) + s * (from.z + dz) - from.x + x, c * (from.z + dz) - s * (from.x + dx) - from.z + z] as const
  const [ax, az] = goes({ x: 0, z: WAIST_AT.z }, at[0], at[2])
  return {
    ...rest,
    at: [ax, at[1], az],
    hips: [hips[0], hips[1] + yaw, hips[2]],
    chest: [chest[0], chest[1] + yaw, chest[2]],
    feet: feet.map(([fx, fy, fz, turned = 0, ...how], side): Step => {
      const [gx, gz] = goes(REST[side]!, fx, fz)
      return [gx, fy, gz, turned + yaw, ...how]
    }) as [Step, Step],
  }
}

const QUARTER = Math.PI / 2
/** Where the middle of the stool is, for whoever sits on it. */
const SEAT = -31
/** How far ahead its feet are there. */
const AHEAD = 13
/** Seconds to a step on the spot. */
const EVERY = 0.62
const ease = (t: number) => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * u * (u * (6 * u - 15) + 10)
}

/** How it is held by its posture alone, and what of it is not to be laid over: feet that are walking. */
export interface Borne {
  pose: Pose
  /** In the room already. */
  feet?: Pose['feet']
  /** How far it is into a turn, and to which side. */
  turns: number
  soon: number
  busy: boolean
  place: Place
  /** Where the stool is, while there is one. */
  stool: { x: number; z: number; yaw: number } | null
}

export interface Bearing {
  /** Gets there by itself, by and by; `long` is what it has on. */
  go: (to: Posture, long: boolean) => void
  /** So many quarters round to its left; or with nothing, until it faces whoever looks. */
  turn: (quarters?: number) => void
  live: (dt: number) => Borne
  /** Which way it is to be turned in the end, by quarters to its left. */
  faces: () => 0 | 1 | 2 | 3
}

export function createBearing(): Bearing {
  let [on, to] = [up, up]
  /** For how long it is still on its way there. */
  let left = 0
  let place: Place = { x: 0, z: 0, yaw: 0 }
  let quarters = 0
  let turning: { t: number; long: number; path: (t: number) => Place } | null = null
  const wants = () => quarters * QUARTER
  const heads = (seated: boolean) => {
    const [from, yaw] = [place, wants()]
    const long = 0.35 + 0.95 * Math.max(Math.abs(yaw - from.yaw) / QUARTER, Math.hypot(from.x, from.z) / 45)
    // On the stool it goes round with that under it; on its feet it is back in the middle afterwards.
    const seat = [from.x + SEAT * Math.sin(from.yaw), from.z + SEAT * Math.cos(from.yaw)] as const
    const path = (t: number): Place => {
      const u = ease(t / long)
      const now = from.yaw + (yaw - from.yaw) * u
      return seated ? { x: seat[0] - SEAT * Math.sin(now), z: seat[1] - SEAT * Math.cos(now), yaw: now } : { x: from.x * (1 - u), z: from.z * (1 - u), yaw: now }
    }
    turning = { t: 0, long, path }
  }
  return {
    go: (posture, long) => void (to = long && posture === 'floor' ? heels : WAYS[posture]),
    turn: (by) => {
      quarters = by === undefined ? 4 * Math.round(quarters / 4) : quarters + by
      turning = null
    },
    faces: () => (((quarters % 4) + 4) % 4) as 0 | 1 | 2 | 3,
    live: (dt) => {
      left = Math.max(0, left - dt)
      if (!turning && !left) {
        const off = Math.abs(wants() - place.yaw) + (on === up ? Math.abs(place.x) + Math.abs(place.z) : 0)
        // It is turned before it goes down, and not on the floor.
        if ((on === up || on === stool) && off > 0.01) heads(on === stool)
        else if (on !== to) {
          on = next(on, to)
          left = on.long
        }
      }
      let feet: Pose['feet']
      let turns = 0
      if (turning) {
        const { long, path } = turning
        const t = (turning.t += dt)
        place = path(t)
        const u = ease(t / long)
        turns = Math.min(1, 6 * u * (1 - u)) * Math.sign(wants() - place.yaw || 0)
        const ahead = on === stool ? AHEAD : 0
        feet = walks(t, EVERY, (s) => {
          const it = path(s)
          return { x: it.x + ahead * Math.sin(it.yaw), z: it.z + ahead * Math.cos(it.yaw), yaw: it.yaw }
        }, 4)
        // Until both feet are where they are to stay.
        if (t > long + EVERY) turning = null
      }
      const seated = on === stool || to === stool
      return { pose: on.pose, feet, turns, soon: turning ? 0.2 : on.soon, busy: on !== to || left > 0 || turning !== null, place, stool: seated ? { x: place.x + SEAT * Math.sin(place.yaw), z: place.z + SEAT * Math.cos(place.yaw), yaw: place.yaw } : null }
    },
  }
}
