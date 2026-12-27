import * as THREE from 'three'
import type { Dance } from '@/lib/acts'
import { menDanceFile } from '@/lib/menFiles'
import type { Limb } from './menArms'
import { unpack, type Tables } from './menFigure'
import type { Grip } from './menHands'
import { GRIPS, LIMBS, bent } from './menPoses'
import type { Pose, Step, Three } from './menStance'

/**
 * Three dances for the person of `/men`, each told by the beat of its drum
 * (features/sound/doira.ts). The first two are put together from what the
 * textbooks of the Uzbek dance schools write down of how men dance them (README →
 * The /men page → Moving has which); the third was danced by somebody, and is
 * their movement (tools/portrait/dance/modern.py).
 */

const TAU = Math.PI * 2
const ease = (t: number) => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}
/** Down on the beat and up between. */
const dips = (beat: number, deep: number) => -deep * (0.5 + 0.5 * Math.cos(TAU * beat))
/** 1 and -1 by turns, so many beats each. */
const turns = (beat: number, every = 1) => (Math.floor(beat / every) % 2 ? -1 : 1)
/** What the left hand does on one side of the beat the right one does on the other. */
const sides = <T>(left: boolean, one: T, other: T): [T, T] => (left ? [one, other] : [other, one])

/* The arms, by the numbers they have in the textbooks, as men hold them. */
/** The first: out to the side at the height of the shoulder, the hand bent up. */
const FIRST = bent([69, -19, 7], [0.42, 0.88, 0.18], [-0.86, 0.4, -0.1], [45, -21, -1])
/** The same with the hand bent down. */
const FIRST_DOWN = bent([69, -15, 7], [0.52, -0.82, 0.16], [0.82, 0.55, 0.1], [45, -18, -1])
/** The same with the palm to the sky, given. */
const FIRST_OPEN = bent([68, -20, 12], [0.95, 0.08, 0.28], [0.05, -0.96, 0.2], [44, -24, 2])
/** The second: over the head, palms up, the fingers to each other. */
const SECOND = bent([21, 31, 5], [-0.86, 0.42, 0.12], [-0.4, -0.86, -0.2], [30, 6, 2])
/** The third: the hand behind the head. */
const THIRD = bent([19, -2, -6], [-0.86, 0.36, -0.36], [0.3, 0.3, -0.9], [42, -8, -2])
/** The sixth: before the shoulders, the fingers up. */
const SIXTH = bent([20, -21, 40], [0.02, 0.96, 0.26], [0.1, 0.25, -0.96], [24, -38, 14])
/** An elbow at the height of the shoulder, and the forearm up or down from it: the broken arm of Khorezm. */
const BROKEN_UP = bent([45, 5, 9], [-0.25, 0.95, 0.15], [0.3, 0.1, -0.95], [46, -20, 2])
const BROKEN_DOWN = bent([46, -46, 8], [0.12, -0.96, 0.24], [0.2, 0.24, 0.95], [46, -20, 2])
const { hip: SEVENTH, heart: HEART, thumb: THUMB } = LIMBS
const { flat, spread, open, fist, thumb, snap, snapped, hangs } = GRIPS

/** On the way from one to the other. */
const blend = (a: Limb, b: Limb, u: number): Limb => ({ at: a.at.clone().lerp(b.at, u), way: a.way.clone().lerp(b.way, u), back: a.back.clone().lerp(b.back, u), swing: a.swing + (b.swing - a.swing) * u, much: a.much + (b.much - a.much) * u })
/** Fingers that are snapped on the beat, so many beats apart. */
const snaps = (beat: number, every = 1): Grip => (((beat % every) + every) % every < every * 0.42 ? snapped : snap)

/** Heels together and toes out, as both schools stand; the feet are apart when nobody dances. */
const NEAR = 5.5
const stood = (wide = 0, out = 0.42): [Step, Step] => [[wide - NEAR, 0, 0, out, 0, 0.3], [NEAR - wide, 0, 0, -out, 0, 0.3]]

/**
 * The step that both dances go aside with, "yon yo'rg'a": a whole foot to the side, and the other on its toes behind it,
 * twice to a beat. `to` is 1 to the person's left. Where the body is, and the feet.
 */
function glides(beat: number, to: 1 | -1, far: number, from = 0): { x: number; feet: [Step, Step] } {
  const n = Math.floor(beat)
  const u = beat - n
  // The one that leads goes in the first half of the beat, and the other follows in the second.
  const lead = from + to * far * (n + ease(u / 0.42))
  const after = from + to * far * (n + ease((u - 0.5) / 0.42))
  const up = (v: number) => (v > 0 && v < 1 ? Math.sin(Math.PI * v) : 0)
  const first: Step = [lead + to * 2, 2.6 * up(u / 0.42), 3, to * 0.5, 0.12 * up(u / 0.42), 0.35]
  const second: Step = [after - to * -7, 2.2 * up((u - 0.5) / 0.42), -7, -to * 0.35, 0.42, 0.3]
  return { x: from + to * far * (n + ease(u)), feet: to > 0 ? [[first[0] - NEAR, ...first.slice(1)] as unknown as Step, [second[0] + NEAR - 14, ...second.slice(1)] as unknown as Step] : [[second[0] - NEAR + 14, ...second.slice(1)] as unknown as Step, [first[0] + NEAR, ...first.slice(1)] as unknown as Step] }
}

/** What is done from one beat of the tune on, by its own beats. */
type Part = (k: number) => Pose
/** One after another, each from its beat on: where the tune goes over to something else, so does the dance. */
const inParts = (...parts: readonly (readonly [from: number, part: Part])[]): Part => (beat) => {
  const [from, part] = parts.filter(([from]) => from <= beat).at(-1) ?? parts[0]!
  return part(Math.max(0, beat - from))
}

/** The stones of Khorezm in both hands, struck together as the tune has them: on the first, third and fourth of six light steps. */
const stones = (beat: number): Grip => ([0, 2, 3].includes(Math.floor(beat * 3) % 6) ? snapped : snap)
/** Thrown back a little from the waist, with the shoulders open. */
const PROUD: Three = [-0.075, 0, 0]

/* Lazgi: from the tips of the fingers to all of the body, slow and then fast, with a stop in every pose, no turns, and cut off. */

/** One hand wakes up, finger by finger, and is looked at; then the other. */
const wakes: Part = (k) => {
  const other = ease((k - 4) / 2.4)
  const left = k >= 4
  return { arms: [left ? { ...FIRST, much: other } : null, { ...FIRST, much: ease(k / 3) }], grips: [left ? open : null, open], shakes: [left ? 0.75 : 0, 0.75, 0], chest: [-0.05, left ? 0.12 : -0.12, 0], hips: [0, 0, 0], head: [-0.03, left ? 0.55 : -0.55, left ? -0.05 : 0.05, 0], at: [left ? 1.2 : -1.2, -0.6, 0], feet: stood() }
}
/** The wrists: one hand up and one down, changed on the beat and held; then one of them over the head. */
const wrists: Part = (k) => {
  const to = turns(k)
  const high = k >= 4
  const foot = (own: 1 | -1): Step => (own === to ? [-own * (NEAR - 1), 0, 3, 0.42 * own, 0.22 * Math.sin(Math.PI * (k % 1)), 0.3] : [-own * NEAR, 0, 0, 0.42 * own, 0, 0.3])
  return { arms: high ? sides(to > 0, SECOND, FIRST_DOWN) : sides(to > 0, FIRST, FIRST_DOWN), grips: [flat, flat], shakes: [0.12, 0.12, 0], chest: high ? [-0.08, 0.1 * to, 0.05 * to] : PROUD, head: [-0.04, high ? 0.16 * to : 0, 0, 2.3 * to], at: [high ? -1.8 * to : 0, -1.2 + dips(k, 1.2), 0], feet: high ? [foot(1), foot(-1)] : stood() }
}
/** The elbows, broken: on the beat, and then twice as often, turned to one side and the other. */
const elbows: Part = (k) => {
  const quick = k >= 4
  const to = turns(k, quick ? 0.5 : 1)
  const side = quick ? turns(k, 2) : 0
  return { arms: sides(to > 0, BROKEN_UP, BROKEN_DOWN), grips: quick ? [stones(k), stones(k)] : [flat, flat], shakes: [0.12, 0.12, quick ? 0.3 : 0], hips: [0, 0.16 * side, 0], chest: [-0.06, 0.05 * to + 0.34 * side, 0.05 * to], head: [-0.03, 0.22 * (quick ? side : to), 0, -2.3 * turns(k)], at: [quick ? 2 * side : 1.5 * to, -2.4 - (quick ? 1.6 : 0) + dips(k, 1.6), 0], feet: stood(quick ? 2 : 0) }
}
/** Aside for three beats, trembling, and a stop on the fourth; and back. */
const aside: Part = (b) => {
  const away = b < 4
  const to = away ? -1 : 1
  const k = b - (away ? 0 : 4)
  const { x, feet } = glides(Math.min(k, 3), to, 10, away ? 0 : -30)
  const stops = k >= 3
  const slid = stops ? 2.6 * turns(k, 0.34) : 0
  return { at: [x + 13, -4.5 + dips(b, 1.6), 0], hips: [0, 0.18 * to, 0], chest: [-0.07, 0.3 * to, 0.04 * to], arms: sides(!away, FIRST_OPEN, blend(BROKEN_UP, SECOND, 0.35)), grips: stops ? [snap, snapped] : [open, open], shakes: stops ? [0.1, 0.1, 0] : [0.7, 0.7, 0.8], head: [stops && k < 3.4 ? -0.16 : -0.05, 0.42 * to, 0.05 * to, slid], feet: feet.map(([fx, ...rest]) => [fx + 13, ...rest] as unknown as Step) as [Step, Step] }
}
/** Like a goose: hands at the waist, down on turned-out knees, one shoulder and the other thrown forward, and up at once. */
const goose: Part = (k) => {
  const deep = k < 6 ? ease(k / 5.6) : 1 - ease((k - 6) / 0.7)
  const jerk = k < 6 ? turns(k, 0.5) : 0
  const up = k >= 6
  return { at: [0, -2 - 27 * deep + dips(k, 1.2), -2 * deep], hips: [0.1 * deep, 0, 0], chest: [-0.05 - 0.03 * deep, 0.17 * jerk, 0.035 * jerk], arms: up ? [SECOND, SECOND] : [SEVENTH, SEVENTH], grips: up ? [stones(k), stones(k)] : [flat, flat], shakes: [0, 0, 0.15], head: [-0.07, -0.1 * jerk, 0, up ? 0 : 0.8 * jerk], feet: [[4 + 5 * deep, 0, 4, 0.55, 0.32 * deep, 0.75], [-4 - 5 * deep, 0, 4, -0.55, 0.32 * deep, 0.75]] }
}
/** From foot to foot, a knee up and out, and the arms against it. */
const knees: Part = (b) => {
  const to = turns(b)
  const u = b - Math.floor(b)
  const lift = Math.sin(Math.PI * Math.min(1, u / 0.72))
  const knee: Step = [to * 1.5 - to * NEAR, 15 * lift, 9 * lift, 0.42 * to, 0.35 * lift, 0.7]
  const stands: Step = [to * NEAR - to * 1, 0, 0, -0.42 * to, 0.16 * lift, 0.3]
  return { at: [-4.5 * to, -4 + 2.6 * lift, 0], hips: [0, 0.1 * to, -0.03 * to], chest: [-0.07, 0.26 * to, -0.05 * to], arms: sides(to > 0, FIRST_DOWN, SECOND), grips: sides(to > 0, spread, stones(b)), shakes: [0.2, 0.2, 0.2], head: [-0.06, 0.38 * to, 0.04 * to, 1.6 * to], feet: to > 0 ? [knee, stands] : [stands, knee] }
}
/** Down on one knee, thrown back, and all of it trembles from one side to the other; then both hands go up, and it after them. */
const flames: Part = (k) => {
  const down = ease(k / 0.95) * (1 - ease((k - 6.6) / 0.8))
  const side = turns(k, 2)
  const sways = 0.5 - 0.5 * Math.cos((TAU * k) / 2)
  const rise = ease((k - 4) / 2.2)
  const [low, high] = [blend(FIRST_OPEN, SECOND, rise), blend(SECOND, FIRST_OPEN, 0.25 * (1 - rise))]
  return { at: [1.5 * side * down, -2 - 26 * down + dips(k, 1), -7 * down], hips: [0.1 * down, 0.1 * side, 0], chest: [-0.1 - 0.16 * down * sways, 0.3 * side * (1 - 0.7 * rise), 0.09 * side * (1 - rise)], arms: sides(side > 0, low, high), grips: [spread, spread], shakes: [0.9, 0.9, 1.1], head: [-0.12 - 0.08 * rise, 0.3 * side * (1 - rise), 0.05 * side, 1.7 * turns(k)], feet: [[2 * down - NEAR * (1 - down), 0, 23 * down, 0.14 + 0.2 * (1 - down), 0, 0.2], [-1 * down + NEAR * (1 - down), 0, -26 * down, -0.12 - 0.2 * (1 - down), 0.95 * down, 0.12]] }
}
/** All of it trembles, on quick heels, from one side to the other. */
const trembles: Part = (k) => {
  const goes = Math.sin((TAU * k) / 7.5)
  const heel = 0.5 + 0.5 * Math.cos(TAU * k * 2)
  const by = Math.floor(k * 2) % 2
  return { at: [3 * goes, -5 + 1.4 * heel, 0], hips: [0, 0.2 * goes, 0], chest: [-0.12, 0.42 * goes, 0], arms: k < 4 ? [FIRST_OPEN, FIRST_OPEN] : sides(turns(k) > 0, FIRST_OPEN, BROKEN_UP), grips: [spread, spread], shakes: [1, 1, 1.25], head: [-0.09, 0.2 * goes, 0, 1.8 * turns(k)], feet: [[-3, by ? 0 : 1.2 * heel, 3, 0.42, by ? 0.05 : 0.3 * heel, 0.45], [3, by ? 1.2 * heel : 0, 3, -0.42, by ? 0.3 * heel : 0.05, 0.45]] }
}
/** Down at once on the last stroke, and not a finger moves; and then thanks. */
const cutOff: Part = (k) =>
  k < 2.8
    ? { at: [2, -25, 2], hips: [0, 0.18, 0], chest: [-0.12, 0.24, -0.06], arms: [FIRST_OPEN, SECOND], grips: [spread, spread], head: [-0.13, 0.3, 0.02, 0], feet: [[8, 0, 21, 0.4, 0, 0.35], [-3, 0, -17, -0.35, 0.72, 0.3]] }
    : { arms: [null, HEART], grips: [null, flat], hips: [0.08, 0, 0], chest: [0.24, 0, 0], head: [0.13, 0, 0], at: [0, -1, -3] }

const lazgi = inParts([0, wakes], [8, wrists], [16, elbows], [24, aside], [32, goose], [40, knees], [48, flames], [56, trembles], [63.5, cutOff])

/* A polka from Andijon: quick feet, shoulders that jerk, and hands that snap and clap. */

/** Down on the beat, and one shoulder, then the other, on every half beat. */
const bobs = (b: number) => dips(b, 2.6)
const jerks = (b: number) => turns(b, 0.5)

/** Step, close, step and a hop, to one side and the other. */
const hops: Part = (b) => {
  const [bob, jerk] = [bobs(b), jerks(b)]
  const to = turns(b, 4) > 0 ? -1 : 1
  const k = b % 4
  const x = (to < 0 ? 0 : -34) + to * 17 * (ease(k / 0.45) * 0.55 + ease((k - 1) / 0.45) * 0.45 + ease((k - 2) / 0.45) * 0.55 + ease((k - 3) / 0.45) * 0.45)
  const hop = k % 2 > 1.45 ? Math.sin((Math.PI * ((k % 2) - 1.45)) / 0.55) : 0
  const lead = (to < 0 ? 0 : -34) + to * 17 * (ease(k / 0.4) + ease((k - 2) / 0.4))
  const after = (to < 0 ? 0 : -34) + to * 17 * (ease((k - 0.75) / 0.4) + ease((k - 2.75) / 0.4))
  const up = (from: number, high: number) => { const u = ((k % 2) - from) / 0.4; return u > 0 && u < 1 ? high * Math.sin(Math.PI * u) : 0 }
  const first: Step = [lead + 17, up(0, 5) + 4 * hop, 0, to * 0.3, 0.1, 0.2]
  const second: Step = [after + 17, up(0.75, 5) + 13 * hop, -6 * hop, -to * 0.2, 0.15 + 0.5 * hop, 0.35]
  return { at: [x + 17, bob - 1 + 4.5 * hop, 0], hips: [0, 0.14 * to, 0], chest: [0.02, 0.24 * to + 0.1 * jerk, -0.05 * to], arms: sides(to > 0, FIRST, THIRD), grips: sides<Grip>(to > 0, snaps(b), hangs), head: [-0.05, 0.4 * to, 0.06 * jerk], feet: to > 0 ? [first, second] : [second, first] }
}
/** The feet: a heel ahead, its toes across, and three quick steps; then the other. */
const heels: Part = (b) => {
  const [bob, jerk] = [bobs(b), jerks(b)]
  const k = b % 4
  const left = b % 8 < 4
  const side = left ? 1 : -1
  const heel = ease(k / 0.35) * (1 - ease((k - 0.85) / 0.3))
  const toe = ease((k - 0.9) / 0.35) * (1 - ease((k - 1.75) / 0.3))
  const quick = k >= 2 && k < 3.6 ? Math.floor((k - 2) / 0.5) : -1
  const runs = (own: number) => (quick >= 0 && quick % 2 === own ? 6 * Math.sin((Math.PI * ((k - 2) % 0.5)) / 0.5) : 0)
  const works: Step = [side * (4 * heel - 17 * toe - NEAR * 0.6), 2 * heel + 1.5 * toe + runs(0), 24 * heel + 13 * toe, side * (0.45 * heel - 0.3 * toe + 0.15), -0.5 * heel + 0.6 * toe, 0.35]
  const stands: Step = [side * NEAR * 0.6, runs(1) + 2.2 * Math.max(0, Math.sin(TAU * k)) * (k < 2 ? 1 : 0), 0, -side * 0.25, k < 2 ? 0.12 : 0.05, 0.2]
  const open_ = Math.floor(b) % 2 === 0
  return { at: [-side * 3.5 * (heel + toe), bob - 2, -1], hips: [0, side * 0.12 * (heel - toe), 0], chest: [-0.04, side * 0.2 * (heel - toe) + 0.06 * jerk, side * 0.05], arms: b >= 4 ? sides(left, SEVENTH, blend(SECOND, FIRST, open_ ? 0 : 0.18)) : open_ ? [FIRST, FIRST] : [FIRST_OPEN, FIRST_OPEN], grips: b >= 4 ? sides<Grip>(left, flat, snaps(b)) : [snaps(b), snaps(b)], head: [0.06, side * 0.24, side * 0.08], feet: left ? [works, stands] : [stands, works] }
}
/** Two claps by an ear, and the other knee up; then the other side. */
const claps: Part = (b) => {
  const bob = bobs(b)
  const k = b % 2
  const to = turns(b, 2)
  const clapped = k < 1.1 ? Math.abs(Math.sin(Math.PI * (k + 0.5))) : 0.75
  const wide = 1.6 + 9 * (1 - clapped ** 6)
  const hand = (side: 1 | -1): Limb => bent([wide + side * to * 13, -9, 25], [-0.1, 0.92, 0.36], [1, 0.04, 0.1], [27, -36, 12])
  const lift = k > 1 ? Math.sin(Math.PI * (k - 1)) : 0
  const knee: Step = [0, 24 * lift, 10 * lift, to * 0.3, 0.3 * lift, 0.45]
  const stands: Step = [0, 3 * lift, 0, -to * 0.2, 0.2 * lift, 0.2]
  return { at: [2.5 * to, bob - 1 + 3 * lift, 0], hips: [0, 0.1 * to, 0], chest: [0.03 - 0.06 * lift, 0.3 * to, 0.07 * to], arms: [hand(1), hand(-1)], grips: [flat, flat], head: [0, 0.18 * to, 0.13 * to], feet: to > 0 ? [stands, knee] : [knee, stands] }
}
/** Once round on one foot, a stamp, and two claps. */
const round: Part = (k) => {
  if (k >= 2.8) return claps(k - 2.8)
  const yaw = TAU * ease(k / 2.05)
  const spins = Math.sin(Math.PI * Math.min(1, k / 2.05))
  const stamp = k > 2.05 && k < 2.5 ? Math.sin((Math.PI * (k - 2.05)) / 0.45) : 0
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
  // The left one, on which it turns, stays under it.
  const on: Step = [15 * (c - 1) - 9 * spins * c, 0, (9 * spins - 15) * s, yaw + 0.15, 0.3 * spins, 0.2]
  const off: Step = [15 * (1 - c), 9 * spins + 7 * stamp, 15 * s, yaw - 0.3, 0.45 * spins, 0.5]
  return { at: [0, -1 + 2.5 * spins, 0], hips: [0, yaw, 0], chest: [-0.03, yaw + 0.12 * spins, 0], arms: [SECOND, FIRST], grips: [snaps(k), snaps(k)], head: [-0.04, 0.35 * spins, 0], feet: [on, off] }
}
/** Down, and up with a heel thrown out. */
const kicks: Part = (b) => {
  const jerk = jerks(b)
  const k = b % 2
  const to = turns(b, 2)
  const deep = k < 1 ? Math.sin((Math.PI * k) / 1.15) : Math.max(0, Math.sin(Math.PI * 0.87) * (1 - ease((k - 1) / 0.35)))
  const out = ease((k - 0.85) / 0.35) * (1 - ease((k - 1.65) / 0.3))
  const thrown: Step = [to * (9 * out + 4 * deep), 3 * out, 21 * out + 4 * deep, to * 0.4, -0.55 * out + 0.3 * deep, 0.65]
  const stands: Step = [-to * 4 * deep, 0, 4 * deep, -to * 0.35, 0.3 * deep, 0.65]
  const up = ease((k - 0.8) / 0.3)
  const arm = blend(SIXTH, FIRST, up)
  return { at: [-to * 4 * out, -1 - 25 * deep, 0], hips: [0.08 * deep, 0, 0], chest: [0.02 - 0.1 * out, 0.12 * to * out + 0.05 * jerk, -to * 0.05 * out], arms: [arm, arm], grips: [k > 1 ? snapped : snap, k > 1 ? snapped : snap], head: [-0.06, 0.2 * to * out, 0.05 * to], feet: to > 0 ? [thrown, stands] : [stands, thrown] }
}
/** As wide as an eagle: small quick steps, and the shoulders. */
const eagle: Part = (b) => {
  const jerk = jerks(b)
  const goes = Math.sin((TAU * b) / 8)
  const step = (own: 0 | 1): number => { const u = (b * 2 + own) % 2; return u < 1 ? Math.sin(Math.PI * u) : 0 }
  const wing = (side: 1 | -1): Limb => ({ ...FIRST_OPEN, at: FIRST_OPEN.at.clone().add(new THREE.Vector3(0, side * 11 * goes, 0)) })
  return { at: [9 * goes, -3.5 + dips(b * 2, 1.4), 0], hips: [0, 0.16 * goes, 0], chest: [-0.05, 0.2 * goes + 0.13 * jerk, 0.14 * goes], arms: [wing(-1), wing(1)], grips: [snaps(b, 0.5), snaps(b, 0.5)], shakes: [0, 0, 0.25], head: [-0.05, 0.12 * goes, 0.09 * jerk], feet: [[9 * goes - 2, 5 * step(0), 0, 0.3, 0.3 * step(0), 0.3], [9 * goes + 2, 5 * step(1), 0, -0.3, 0.3 * step(1), 0.3]] }
}
/** On the spot and round a little ring, the heels thrown up behind, one arm over the head and then the other. */
const runs: Part = (k) => {
  const to = turns(k, 4)
  const swing = Math.sin(TAU * k)
  const [x, z] = [13 * Math.sin((TAU * k) / 8), 9 * (Math.cos((TAU * k) / 8) - 1)]
  const foot = (own: 1 | -1): Step => {
    const up = Math.max(0, own * swing)
    return [x - 3 * own, 19 * up, z - 17 * up, 0.16 * own + 0.12 * to, 0.25 + 0.95 * up, 0.16]
  }
  return { at: [x, -4.5 + 3 * Math.abs(swing), z], hips: [0.04, 0.14 * to + 0.06 * swing, 0], chest: [0.05, 0.2 * to - 0.07 * swing, 0.05 * to], arms: sides(to > 0, SECOND, FIRST), grips: [snaps(k), snaps(k)], head: [-0.06, -0.24 * to, 0.07 * jerks(k)], feet: [foot(1), foot(-1)] }
}
/** The shoulders alone, thrown forward by turns, leaning over to one side and the other; then a hand behind the head and one at the waist. */
const shoulders: Part = (k) => {
  const [goes, jerk] = [Math.sin((TAU * k) / 8), jerks(k)]
  const cocky = k >= 4
  const heel = (own: 1 | -1) => 0.3 * Math.max(0, own * Math.sin(TAU * k))
  const wing = (side: 1 | -1): Limb => ({ ...FIRST_OPEN, at: FIRST_OPEN.at.clone().add(new THREE.Vector3(0, -side * 9 * goes, 0)) })
  return { at: [7 * goes, -6.5 + dips(k, 1.8), -1], hips: [0.06, 0.12 * goes, 0], chest: [0.07, 0.14 * goes + 0.19 * jerk, 0.12 * goes + 0.03 * jerk], arms: cocky ? [THIRD, SEVENTH] : [wing(1), wing(-1)], grips: cocky ? [hangs, flat] : [snaps(k), snaps(k)], shakes: [0, 0, 0.2], head: [-0.03, 0.28 * goes, 0.1 * jerk, 1.3 * turns(k)], feet: [[5, 0, 1, 0.42, heel(1), 0.5], [-5, 0, 1, -0.42, heel(-1), 0.5]] }
}
/** And there it stands. */
const stops: Part = () => ({ at: [-3, -2, -2], hips: [0, 0.12, 0], chest: [-0.09, 0.22, -0.04], arms: [FIRST_OPEN, SECOND], grips: [spread, snapped], head: [-0.1, 0.2, 0.05], feet: [[7, 1.5, 20, 0.4, -0.5, 0.2], [-1, 0, 0, -0.35, 0, 0.2]] })

const polka = inParts([0, hops], [8, claps], [16, heels], [24, shoulders], [32, hops], [40, eagle], [48, kicks], [56, round], [60, runs], [68, heels], [76, hops], [84, stops])

interface DanceFile extends Tables<'rows'> {
  low: number[]
  fine: number[]
  beats: number
}
/** What somebody danced: so many numbers to a moment, and so many moments to a beat. */
let danced: { rows: Uint16Array; low: number[]; fine: number[]; wide: number; every: number; long: number } | null = null
let coming: Promise<void> | undefined
/** Sends for it. It can be asked for again if that fails. */
export const danceToo = () =>
  (coming ??= unpack<DanceFile>(menDanceFile()).then(
    ({ low, fine, beats, part }) => {
      const rows = part('rows')
      const wide = low.length
      const long = rows.length / wide - 1
      danced = { rows, low, fine, wide, every: long / beats, long }
    },
    (error: unknown) => {
      coming = undefined
      throw error
    },
  ))

/** All the numbers at a beat, on a smooth line through the moments before and after it. */
export function momentOf(beat: number): number[] | null {
  if (!danced) return null
  const { rows, low, fine, wide, every, long } = danced
  const t = Math.min(long, Math.max(0, beat * every))
  const n = Math.min(long - 1, Math.floor(t))
  const u = t - n
  const at = (k: number, c: number) => rows[Math.min(long, Math.max(0, k)) * wide + c]!
  return low.map((from, c) => {
    const [a, p, q, z] = [at(n - 1, c), at(n, c), at(n + 1, c), at(n + 2, c)]
    return from + fine[c]! * (p + 0.5 * u * (q - a + u * (2 * a - 5 * p + 4 * q - z + u * (3 * (p - q) + z - a))))
  })
}

/** How the hands were held is in no recording of joints: loose, and shut where the arms are thrown. */
const GRIPPED: readonly (readonly [from: number, left: Grip, right: Grip])[] = [[0, hangs, hangs], [4, fist, hangs], [6, open, open], [10, fist, fist], [14, open, hangs], [18, hangs, open], [22, fist, fist], [25, spread, open], [28, hangs, fist], [30, open, open]]

const modern = (b: number): Pose => {
  const row = b < 32 ? momentOf(b) : null
  if (!row) return { arms: [SEVENTH, THUMB], grips: [fist, thumb], at: [3, 0, 0], head: [-0.05, 0, 0.09], hips: [0, 0, 0.04] }
  const three = (i: number): Three => [row[i]!, row[i + 1]!, row[i + 2]!]
  const arm = (i: number): Limb => ({ at: new THREE.Vector3(...three(i)), way: new THREE.Vector3(...three(i + 3)), back: new THREE.Vector3(...three(i + 6)), swing: row[i + 9]!, much: 1 })
  const [, left, right] = GRIPPED.filter(([from]) => from <= b).at(-1)!
  return { at: three(0), hips: three(3), chest: three(6), head: three(9), feet: [row.slice(12, 18) as unknown as Step, row.slice(18, 24) as unknown as Step], arms: [arm(24), arm(34)], grips: [left, right] }
}

/** What there is to do at a beat, and how soon it is there: sharp for the first two, and for the third as it was danced. */
export const STEPS: Record<Dance, { soon: number; pose: (beat: number) => Pose }> = {
  lazgi: { soon: 0.15, pose: lazgi },
  polka: { soon: 0.13, pose: polka },
  modern: { soon: 0.07, pose: modern },
}
