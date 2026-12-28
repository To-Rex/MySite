import * as THREE from 'three'
import { FACINGS, PARTS, SIDES, gestureOf, isDance, setDoing, type Act, type Dance, type Part, type Posture, type Side } from '@/lib/acts'
import { menChoice, menSettled, type Face, type MenChoice } from '@/lib/men'
import type { Mien } from '@/lib/mien'
import { finite } from '@/lib/scroll'
import { hearsNow, saidNow, voiceNow } from '@/lib/voice'
import { play, type Playing } from '@/features/sound/drummer'
import type { Limb } from './menArms'
import { STEPS, danceToo } from './menDances'
import { fingersToo, handsSeen } from './menHands'
import { MOVE } from './menMove'
import { FREES, ORDERED, type Bids } from './menOrders'
import { GRIPS, LIMBS, limb } from './menPoses'
import { createBearing, placed } from './menPosture'
import { createProps } from './menProps'
import { Stance, walks, type Pose, type Step, type Three } from './menStance'

/**
 * What the person of `/men` does with arms and legs, and when: what it is asked
 * for, what goes with its words, and what somebody does whom nobody talks to
 * (README → The /men page → Moving). Sent for when the first of it is wanted.
 *
 * It is laid one over the other: how it stands or lies (menPosture.ts), what each
 * part of it goes on holding, and what it does just now.
 */

const TAU = Math.PI * 2
const { heart, wave, thumb, finger, point, shrug, away, clap, forehead, watch, stretch, cup, sip, knee, folded } = LIMBS
/** A limb as it is when the head has turned, which it is told for as if it had not. */
const withHead = (one: Limb, side: number): Limb => {
  const k = side ? -1 : 1
  const { nod } = MOVE
  const own = (it: THREE.Vector3) => it.clone().setX(it.x * k)
  const turned = (it: THREE.Vector3) => own(own(it).transformDirection(nod.value))
  return { ...one, at: own(own(one.at).applyMatrix4(nod.value)), way: turned(one.way), back: turned(one.back) }
}
const moved = (one: Limb, at: Three, way: Three = [0, 0, 0], back: Three = [0, 0, 0]): Limb => ({ ...one, at: one.at.clone().add(new THREE.Vector3(...at)), way: one.way.clone().add(new THREE.Vector3(...way)), back: one.back.clone().add(new THREE.Vector3(...back)) })

/** Something it does: for how long, how fast it gets from one thing to the next, and what by when. Nothing it leaves out does it take from what sits or stands. */
export interface Doing {
  long: number
  soon?: number
  /** The face it makes, unless a visitor has chosen one. */
  face?: (t: number) => Face
  pose: (t: number) => Pose
  /** Where it looks, in centimetres from the middle of its head; or at whoever looks. */
  look?: (t: number) => Three | null
  /** How far the lids of its left eye and its right one are shut. */
  lids?: (t: number) => readonly [number, number]
  /** What its face does besides (lib/mien.ts). */
  mien?: (t: number) => Partial<Mien>
  /** Its hands are on its head, and go with that. */
  headed?: boolean
  /** All of it bends down for that, and not twice if both hands do. */
  bends?: boolean
  /** What of it goes on holding that, for so long, whatever the rest of it does. */
  keeps?: readonly Part[]
}

const ACTS: Record<Exclude<Act, keyof typeof ORDERED | Bids | Dance | Posture>, Doing> = {
  heart: { long: 2.1, face: () => 'smile', soon: 0.3, pose: (t) => ({ arms: [null, heart], grips: [null, GRIPS.flat], ...(t > 0.35 && t < 1.4 && { head: [0.16, 0, 0.02], chest: [0.07, 0, 0] }) }) },
  wave: { long: 2.4, face: () => 'smile', soon: 0.2, pose: (t) => ({ arms: [null, moved(wave, [3.5 * Math.sin(t * 11), 0, 0], [0.42 * Math.sin(t * 11), 0, 0])], grips: [null, GRIPS.spread], head: [0, 0, 0.05], chest: [0, 0, 0.02] }) },
  thumb: { long: 1.9, face: () => 'smile', soon: 0.22, pose: (t) => ({ arms: [null, t < 0.3 ? moved(thumb, [2, -7, -9]) : moved(thumb, [0, 0, 2 * Math.exp(-((t - 0.55) ** 2) / 0.02)])], grips: [null, GRIPS.thumb], head: [t > 0.4 && t < 0.8 ? 0.1 : 0, 0, -0.04] }) },
  clap: { long: 2.4, face: () => 'broad', soon: 0.09, pose: (t) => {
    const wide = 9 * (0.5 - 0.5 * Math.cos(t * TAU * 3.4)) * Math.min(1, t * 3)
    return { arms: [moved(clap, [wide, 0, 0], [0.012 * wide, 0, 0]), moved(clap, [wide, 1.2, 0], [0.012 * wide, 0, 0])], grips: [GRIPS.flat, GRIPS.flat], head: [-0.05, 0, 0.03] }
  } },
  forehead: { long: 1.9, face: () => 'stern', soon: 0.17, pose: (t) => ({ arms: [null, t < 0.12 ? moved(forehead, [9, -6, 9]) : t < 1.15 ? forehead : moved(forehead, [2, -9, 2])], grips: [null, GRIPS.flat], head: [t < 0.25 ? -0.05 : 0.2, 0, 0.05], chest: [t < 0.25 ? 0 : 0.05, 0, 0] }) },
  shrug: { long: 1.5, soon: 0.22, pose: (t) => ({ arms: [moved(shrug, [0, t < 0.9 ? 3 : 0, 0]), moved(shrug, [0, t < 0.9 ? 3 : 0, 0])], grips: [GRIPS.open, GRIPS.open], head: [-0.03, 0, 0.12] }) },
  point: { long: 1.4, soon: 0.2, pose: (t) => ({ arms: [null, moved(point, [0, 0, t < 0.25 ? -6 : 1.2 * Math.sin(t * 13)])], grips: [null, GRIPS.point], head: [0.04, 0, 0], chest: [0.04, 0.05, 0] }) },
  away: { long: 1.25, soon: 0.16, pose: (t) => ({ arms: [null, t < 0.3 ? moved(away, [-13, 1, 2], [-0.6, -0.7, -0.3], [0.1, 0.3, 0.6]) : t < 0.75 ? away : moved(away, [3, -7, 0], [0.2, -0.9, 0])], grips: [null, t < 0.3 ? GRIPS.hangs : GRIPS.open], head: [0, t < 0.3 ? 0 : 0.2, 0.06] }) },
  finger: { long: 2.5, face: () => 'stern', soon: 0.2, pose: (t) => ({ arms: [null, moved(finger, [0, t < 0.25 ? -8 : 1.3 * Math.sin(Math.min(t, 1.4) * 9), t < 0.25 ? -5 : 0])], grips: [null, t < 0.2 ? GRIPS.fist : GRIPS.finger], head: [-0.04, 0, 0.1], chest: [-0.02, 0.07, 0] }) },
  watch: { long: 3, soon: 0.32, pose: (t) => ({ arms: [t < 2.2 ? watch : null, null], grips: [GRIPS.fist, null], head: t < 0.4 ? [0.1, 0, 0] : t < 1.7 ? [0.42, 0.12, 0] : [0, 0, 0.08], chest: t < 1.7 ? [0.04, 0, 0] : [0, 0, 0] }), look: (t) => (t > 0.35 && t < 1.75 ? [3, -33, 24] : null) },
  stretch: { long: 3.6, soon: 0.5, pose: (t) => {
    const far = t > 0.5 && t < 2.5
    const arm = far ? moved(stretch, [0, 1.5 * Math.sin(t * 2.4), 0]) : moved(stretch, [2, -9, -22])
    return { arms: t < 2.7 ? [arm, moved(arm, [0, 0.8, 1.6])] : [null, null], grips: t < 2.7 ? [GRIPS.flat, GRIPS.flat] : [null, null], head: far ? [-0.1, 0, 0.14 * Math.sin(t * 1.6)] : [0.05, 0, 0], chest: far ? [-0.05, 0.05, 0.03] : [0.02, 0, 0], at: [0, far ? 0.8 : 0, 0], feet: [[0, 0, 0, 0, far ? 0.08 : 0], [0, 0, 0, 0, far ? 0.08 : 0]] }
  } },
  shift: { long: 7, soon: 0.7, pose: (t) => {
    const to = t < 3.8 ? 1 : -0.8
    return { at: [3.4 * to, -0.7, 0], hips: [0, 0.05 * to, -0.06 * to], chest: [0.01, -0.02 * to, 0.025 * to], head: [0, 0, -0.02 * to], feet: to > 0 ? [[0, 0, 0], [0, 0, 2.5, -0.12, 0.05, 0.25]] : [[0, 0, 2.5, 0.12, 0.05, 0.25], [0, 0, 0]] }
  } },
  turn: { long: 6.4, soon: 0.22, pose: (t) => {
    // Round by its left, with a stop to be seen from behind.
    const path = (s: number) => ({ x: 0, z: 0, yaw: Math.PI * (THREE.MathUtils.smootherstep(s, 0.2, 2.6) + THREE.MathUtils.smootherstep(s, 3.5, 5.9)) })
    const { yaw } = path(t)
    const swings = Math.sin(t * 7) * (t > 0.3 && t < 5.9 && (t < 2.6 || t > 3.5) ? 1 : 0)
    return { at: [0, -0.8 + 0.7 * Math.abs(swings), 0], hips: [0, yaw, 0], head: [0, t < 2.4 ? 0.3 : t > 3.4 && t < 5 ? 0.5 : 0, 0], feet: walks(t, 0.8, path), arms: [swings ? limb([24.5, -73.5, 5 + 5 * swings], [0.05, -0.98, 0.16], [0.6, 0, 0.8]) : null, swings ? limb([24.5, -73.5, 5 - 5 * swings], [0.05, -0.98, 0.16], [0.6, 0, 0.8]) : null] }
  } },
  tea: { long: 7.4, face: (t) => (t > 3 && t < 4.3) || t > 6 ? 'smile' : 'calm', soon: 0.42, pose: (t) => {
    const drinks = (t > 1.3 && t < 2.9) || (t > 4.4 && t < 5.9)
    return { arms: [null, drinks ? sip : cup], grips: [null, GRIPS.cup], head: drinks ? [-0.1, 0, 0] : [0.03, 0, 0.02] }
  } },
}

/** A long coat lies on the lap, and the hands on that. */
const LAP: Partial<Record<MenChoice['clothes'], Limb>> = { coat: moved(knee, [0, 4.2, 0]), chapan: moved(knee, [0, 1.6, 0]) }

const sum = (a: readonly number[] = [], b: readonly number[] = []) => Array.from({ length: Math.max(3, a.length, b.length) }, (_, i) => (a[i] ?? 0) + (b[i] ?? 0))
const NONE = [0, 0, 0] as const
type Sides = readonly [left: boolean, right: boolean]
/** One laid over another: the arms it has something for, and all else besides. On a stool or the floor nothing it does moves its hips or feet. */
function over(base: Pose, { at, hips, chest = hips, head, feet, arms, grips, shakes }: Pose, stands: boolean, sides: Sides = [true, true], hands = sides): Pose {
  const either = <T>(own: readonly [T | null, T | null] | undefined, under: readonly [T | null, T | null] | undefined): [T | null, T | null] => [0, 1].map((i) => (sides[i] && arms?.[i] ? own?.[i] : under?.[i]) ?? null) as [T | null, T | null]
  return {
    ...base,
    ...(stands && { at: sum(base.at, at) as unknown as Three, hips: sum(base.hips, hips) as unknown as Three }),
    ...(stands && feet && { feet: [0, 1].map((i) => sum(base.feet?.[i] as readonly number[] | undefined, feet[i] as readonly number[])) as unknown as [Step, Step] }),
    chest: sum(base.chest ?? base.hips ?? NONE, stands ? chest : (chest ?? NONE).map((x) => 0.5 * x)) as unknown as Three,
    head: sum(base.head ?? NONE, head) as unknown as Three,
    arms: either(arms, base.arms),
    // A hand can be shut or opened while its arm hangs.
    grips: [0, 1].map((i) => (hands[i] ? grips?.[i] : null) ?? base.grips?.[i] ?? null) as unknown as Pose['grips'],
    shakes: shakes ?? base.shakes,
  }
}

/** How the hands are while it talks: the forearms a little up, now one and now both, and they go with the weight there is on a word. */
const TALKS: readonly ((up: number, turn: number) => Pose)[] = [
  (up, turn) => ({ arms: [null, moved(limb([17 + 5 * turn, -47, 25], [-0.35, 0.25, 0.9], [0.35, -0.25, 0.75], 0.1), [2 * up, 4.5 * up, 2.5 * up], [0.25 * up, 0.25 * up, 0], [0, -0.6 * up, 0])], grips: [null, GRIPS.open] }),
  (up, turn) => ({ arms: [moved(limb([18 + 4 * turn, -48, 24], [-0.3, 0.15, 0.95], [0.75, 0.1, 0.5], 0.1), [3.5 * up, 3 * up, 2 * up], [0.35 * up, 0.1, 0], [0, -0.35 * up, 0]), moved(limb([18 - 4 * turn, -48, 24], [-0.3, 0.15, 0.95], [0.75, 0.1, 0.5], 0.1), [3.5 * up, 3 * up, 2 * up], [0.35 * up, 0.1, 0], [0, -0.35 * up, 0])], grips: [GRIPS.open, GRIPS.open] }),
  (up, turn) => ({ arms: [moved(limb([19 + 4 * turn, -45, 25], [-0.3, 0.35, 0.85], [0.3, -0.5, 0.7], 0.1), [1.5 * up, 4 * up, 3 * up], [0.15 * up, 0.2 * up, 0], [0, -0.5 * up, 0]), null], grips: [GRIPS.open, null] }),
  // Finger and thumb together, for what has to be exact.
  (up, turn) => ({ arms: [null, moved(limb([15 + 3 * turn, -40, 27], [-0.4, 0.65, 0.65], [0.55, -0.35, 0.7], 0.15), [0, -4 * up, 2 * up], [0, -0.25 * up, 0.15 * up])], grips: [null, GRIPS.pinch] }),
  () => ({ arms: [folded, moved(folded, [1.5, 1.2, 2.2])], grips: [GRIPS.hangs, GRIPS.hangs] }),
]

/** A secret, told from nearer and behind a hand; and what somebody shouts goes forward with all of them. */
const SECRET: Pose = { chest: [0.13, 0.05, 0], hips: [0.03, 0, 0], arms: [null, limb([14.5, -19.5, 13], [-0.16, 0.95, 0.26], [0.72, 0.05, 0.7], 0.3)], grips: [null, GRIPS.flat] }
const SHOUTS = (up: number): Three => [0.09 + 0.06 * up, 0, 0]

/** Straight on. */
const ONWARD: Three = [0, -6, 260]

const between = (low: number, high: number) => low + Math.random() * (high - low)
/** So long somebody is silent, in seconds, before it gets bored. */
const BORED = [9, 17] as const
/** What nobody does but on their feet. */
const STANDS = /^(?:lazgi|polka|modern|turn|stretch|bow|bend|squat|jump|walk|run|salute|back|leg|rightleg|kick.*|aside.*|legback.*|tiptoe|astride|step.*|breathe|(?:left|right)hand_\w*(?:knee|foot))$/
/** What needs all that it takes: half of it is nothing. */
const WHOLE = /^(?:hide|cross|behind|(?:left|right)hand_.*)$/
const TURNS: Partial<Record<Act, number>> = { faceleft: 1, faceright: -1, faceback: 2 }
/** Seconds that it is looked at how it sits, lies or stands turned, before the eyes go back to its face. */
const SHOWN = 4.5
/** It has been told something, and goes on with that from now on: for so long it is said to be at it. */
const TOLD = { t: 0, long: 0.7, soon: 0.4, pose: () => ({}) }
const doesOf = (act: Act): Doing | undefined => ({ ...ACTS, ...ORDERED })[act as keyof typeof ACTS]
/** What an order does to how it is, for the server to know what comes of it before it has (tests/unit/voiceBody.test.ts). */
export const bodyOf = (act: Act) => ({ keeps: doesOf(act)?.keeps, whole: WHOLE.test(act) || undefined, frees: FREES[act as keyof typeof FREES] as readonly Part[] | undefined, stands: STANDS.test(act) || undefined, turns: TURNS[act] })

const BORES: readonly Act[] = ['shift', 'watch', 'shift', 'stretch', 'shift']

export interface Acts {
  /** One step on. Says whether anything of it moves, and with that its shadows. */
  live: (delta: number) => boolean
  /** Does that, one after another; with none it stops what it does, and stands up if that is nothing. */
  ask: (acts: readonly Act[]) => void
  limbs: () => readonly [Limb | null, Limb | null] | null
  head: Stance['head']
  face: () => Face
  look: () => Three | null
  lids: () => readonly [number, number] | null
  mien: () => Partial<Mien> | null
  stop: () => void
}

export function createActs(scene: THREE.Scene, figure: THREE.Object3D): Acts {
  const stance = new Stance()
  const props = createProps(scene, figure)
  void fingersToo().catch((error: unknown) => console.warn(error))
  const bearing = createBearing()
  let borne = bearing.live(0)
  let doing: { act: Act; t: number; long: number; soon: number; pose: (t: number) => Pose; look?: Doing['look']; face?: Doing['face']; lids?: Doing['lids']; headed?: boolean; music?: Playing | null } | null = null
  let stands: Posture = 'stand'
  /** What each part of it holds, and since when; and what it does after what it does now. */
  const held = new Map<Part, { act: Act; t: number; does: Doing }>()
  let later: Act[] = []
  /** How it goes from one thing to the next: slower while what it was at is not over. */
  let soon = 0.3
  let quiet = 0
  let bored: number = between(...BORED)
  let bores = 0
  /** Talking: which way it holds its hands, until when, and how much weight there is on a word. */
  const says = { how: null as (typeof TALKS)[number] | null, for: 0, turn: 0, up: 0, usual: 0, sentence: '' }
  let gone = false
  /** Whoever does something here is not somebody to be bored with. */
  const busy = () => void (quiet = 0)
  const DOES = ['pointerdown', 'pointermove', 'wheel', 'keydown'] as const
  DOES.forEach((what) => addEventListener(what, busy, { passive: true }))

  const ends = () => {
    doing?.music?.stop()
    doing = null
    setDoing({ act: null })
  }
  const holds = () => setDoing({ holds: Object.fromEntries([...held].map(([part, { act }]) => [part, act])) })
  const lets = (...parts: readonly Part[]) => {
    parts.forEach((part) => held.delete(part))
    holds()
  }
  const goes = (to: Posture) => {
    stands = to
    // Nobody gets up asleep.
    lets(...(to === 'stand' ? FREES.open : FREES.legdown))
    setDoing({ stands, faces: FACINGS[bearing.faces()] })
  }
  /** Whether it is up and faces whoever looks, or has to get there first. */
  const upright = (act: Act) => {
    if (!STANDS.test(act)) return true
    if (stands !== 'stand') goes('stand')
    if (isDance(act)) {
      bearing.turn()
      lets(...PARTS)
    }
    bearing.go('stand', false)
    borne = bearing.live(0)
    return !borne.busy
  }
  const ask = (acts: readonly Act[]) => {
    if (gone) return
    quiet = 0
    later = []
    if (!acts.length) {
      // A dance is stopped where it is; whoever holds something lets go of it, and whoever sits gets up.
      const was = doing ?? held.size
      ends()
      lets(...PARTS)
      if (was) return
      bearing.turn()
      return goes('stand')
    }
    later = acts.slice()
    begin(later.shift()!)
  }
  /** `busy` is what has just been told something, and is not told anything else in the same moment. */
  const begin = (act: Act, busy: readonly Part[] = []) => {
    ends()
    if (act === 'stand' || act === 'sit' || act === 'floor' || act === 'kneel' || act === 'lie') {
      // Down on the floor it goes where it can be seen.
      if (act !== 'stand' && act !== 'sit') bearing.turn()
      goes(act)
      doing = { act, ...TOLD, long: Infinity }
      return setDoing({ act })
    }
    const quarters = TURNS[act]
    if (quarters !== undefined || act === 'front') {
      lets('head')
      // Told to turn its back it does that, whichever way it is turned, and with its back turned already it comes round.
      bearing.turn(act === 'faceback' ? 2 - (bearing.faces() % 2 ? bearing.faces() : 0) : quarters)
      // Nobody turns round on the floor.
      if (bearing.faces() && stands !== 'stand' && stands !== 'sit') goes('stand')
      doing = { act, ...TOLD, long: Infinity }
      return setDoing({ act, faces: FACINGS[bearing.faces()] })
    }
    if (!upright(act)) {
      later.unshift(act)
      return setDoing({ act })
    }
    if (act === 'rest') {
      bearing.turn()
      goes('stand')
    }
    if (act in FREES) {
      lets(...FREES[act as keyof typeof FREES])
      doing = { act, ...TOLD }
      return setDoing({ act })
    }
    if (isDance(act)) {
      const mine = (doing = { act, t: 0, long: Infinity, soon: STEPS[act].soon, pose: () => ({}), face: (t: number): Face => (t % 9 < 5.5 ? 'broad' : 'smile'), music: null as Playing | null })
      setDoing({ act })
      // Not before there are legs to dance with.
      void play(act, Promise.all([danceToo(act), menSettled()]))
        .then((music) => {
          if (doing !== mine) return music.stop()
          mine.music = music
          // A muscle is a little late, and a dancer is not.
          mine.pose = () => STEPS[act].pose(Math.max(0, music.at(mine.soon)))
          mine.long = music.beats
        })
        .catch(() => doing === mine && ends())
      return
    }
    const does = doesOf(act)!
    if (does.keeps) {
      const one = { act, t: 0, does }
      for (const part of does.keeps) {
        const was = held.get(part)
        // Nor is a fist shown by a hand that hides the face.
        for (const it of [was, part === 'leftgrip' || part === 'rightgrip' ? held.get(part === 'leftgrip' ? 'left' : 'right') : null]) if (it && it.act !== act && WHOLE.test(it.act)) lets(...it.does.keeps!)
      }
      does.keeps.forEach((part) => held.set(part, one))
      holds()
      doing = { act, ...TOLD, soon: does.soon ?? 0.3 }
      // Both hands to both ears, and not one after the other.
      const taken = [...busy, ...does.keeps]
      if (doesOf(later[0]!)?.keeps?.every((part) => !taken.includes(part))) return begin(later.shift()!, taken)
    } else doing = { act, t: 0, ...does, soon: does.soon ?? 0.3 }
    // Nobody waits for a sign that only goes with what is said.
    setDoing({ act })
  }

  /** What the hands do with the words. */
  const talks = (dt: number): Pose => {
    const said = saidNow()
    if (!said) {
      says.for -= dt
      if (says.for < 0) says.how = null
      return says.how?.(0, says.turn) ?? {}
    }
    if (said.text !== says.sentence) {
      says.sentence = said.text
      const sign = !said.does && gestureOf(said.text, said.mood, said.laugh > 0)
      // A hand that is told to be somewhere is not taken away for a sign.
      if (sign && !doing && !held.has('left') && !held.has('right')) {
        begin(sign)
        return {}
      }
      says.for = 0
    }
    if ((says.for -= dt) < 0) {
      const lively = said.voice === 'shout' ? 1 : said.mood === 'empathetic' || said.mood === 'serious' ? 0.5 : 0.78
      Object.assign(says, { for: between(1.4, 3.6), turn: between(-1, 1), how: Math.random() < lively ? TALKS[Math.floor(Math.random() * TALKS.length)]! : null })
    }
    // The hand goes with the word that is louder than the others.
    says.usual += (said.loud - says.usual) * (1 - Math.exp(-dt * 1.2))
    const weight = THREE.MathUtils.clamp((said.loud - says.usual) * 3, 0, 1)
    says.up += (weight - says.up) * (1 - Math.exp(-dt * (weight > says.up ? 14 : 4)))
    if (said.voice === 'whisper') return SECRET
    const loud = said.voice === 'shout'
    return { ...says.how?.(loud ? 1.5 * says.up : says.up, says.turn), ...(loud && { chest: SHOUTS(says.up) }) }
  }

  /** Hands that are on the head go with that, wherever it is turned. */
  const headed = ({ arms, ...pose }: Pose): Pose => ({ ...pose, arms: arms?.map((one, side) => one && withHead(one, side)) as unknown as Pose['arms'] })
  /** What the parts of it go on with, each laid over what is under it. */
  const first = ({ keeps }: Doing) => PARTS.indexOf(keeps![0]!)
  const holding = (base: Pose, dt: number, upon: boolean): Pose => {
    const all = new Set(held.values())
    all.forEach((one) => (one.t += dt))
    for (const [part, { t, does }] of held) if (t > does.long) lets(part)
    const has = (one: unknown, part: Part) => held.get(part) === one
    let bent = false
    // The legs first, whose arms are only out for balance; and a hand is shown before its shoulder unless its arm is told to be somewhere else.
    for (const one of [...all].sort((a, b) => first(a.does) - first(b.does))) {
      const [body, bends] = [has(one, 'feet') || has(one, 'waist'), one.does.bends && !bent]
      const free = (side: Side) => body || (bends && !held.has(side))
      const arms = SIDES.map((side) => free(side) || has(one, side) || (has(one, `${side}grip`) && !held.has(side))) as unknown as Sides
      const hands = SIDES.map((side) => body || has(one, `${side}grip`) || (has(one, side) && !held.has(`${side}grip`))) as unknown as Sides
      const pose = one.does.pose(one.t)
      const { arms: limbs, grips } = pose
      base = over(base, one.does.headed ? headed(pose) : one.does.bends && bent ? { arms: limbs, grips } : pose, upon, arms, hands)
      bent ||= !!one.does.bends
    }
    return base
  }

  const live = (delta: number): boolean => {
    const dt = finite(Math.min(Math.max(delta, 0), 0.25), 0)
    const { state } = voiceNow()
    const talking = state === 'speaking' || state === 'thinking' || state === 'calling'
    const idle = !doing && !later.length && !hearsNow() && !talking
    quiet = idle ? quiet + dt : 0
    if (idle && quiet > bored) {
      quiet = 0
      bored = between(...BORED)
      if (stands === 'stand' && !bearing.faces() && !held.size) begin(BORES[bores++ % BORES.length]!)
      else if (stands === 'sit' && !held.size) begin('watch')
    }
    const clothes = menChoice().clothes
    bearing.go(stands, clothes in LAP)
    borne = bearing.live(dt)
    const upon = stands === 'stand' && !borne.busy
    let pose: Pose = stands === 'sit' && LAP[clothes] ? { ...borne.pose, arms: [LAP[clothes], LAP[clothes]] } : borne.pose
    let want = borne.busy ? borne.soon : stands === 'stand' ? 0.45 : 0.8
    if (borne.turns) pose = over(pose, { head: [0, 0.4 * borne.turns, 0] }, true)
    pose = holding(pose, dt, upon)
    const words = state === 'off' ? {} : talks(dt)
    if (doing) {
      doing.t += dt
      const t = doing.music ? doing.music.at() : doing.t
      if (doing.long === Infinity && !isDance(doing.act) ? !borne.busy && (later.length || t > SHOWN) : t > doing.long) ends()
      else {
        const now = doing.pose(doing.t)
        pose = over(pose, doing.headed ? headed(now) : now, upon)
        want = Math.min(borne.busy ? borne.soon : Infinity, doing.soon)
      }
    } else if (words.arms ?? words.chest) {
      // An arm that was told something has no part in what is said.
      pose = over(pose, words, upon, [!held.has('left') && !held.has('leftgrip'), !held.has('right') && !held.has('rightgrip')])
      want = borne.busy ? borne.soon : 0.26
    }
    if (later.length && !doing && !borne.busy) begin(later.shift()!)
    // Turned aside, it looks where it is turned, and round at whoever it talks with.
    const side = aside()
    if (side && talking && !held.has('head')) pose = over(pose, { head: [0, -0.5 * side, 0] }, upon)
    soon += (want - soon) * (1 - Math.exp(-dt * 6))
    pose = placed(pose, borne.place)
    if (borne.feet) pose = { ...pose, feet: borne.feet }
    stance.aim(handsSeen() ? pose : { ...pose, arms: undefined })
    stance.step(dt, soon)
    stance.apply()
    props.live(dt, { stool: borne.stool, tea: doing?.act === 'tea', limb: stance.limbs()[1] })
    return !stance.still
  }
  /** 1 while it is turned to its left, -1 to its right, and 0 if it faces whoever looks or has its back to them. */
  const aside = () => [0, 1, 0, -1][bearing.faces()]!
  const seen = <T>(what: (does: Pick<Doing, 'look' | 'face' | 'mien'>, t: number) => T | null | undefined): T | null => {
    // The eyes alone go before the head they are in.
    for (const one of [held.get('gaze'), doing && { t: doing.t, does: doing }, ...held.values()]) {
      const it = one && what(one.does, one.t)
      if (it) return it
    }
    return null
  }
  /** Each lid by itself: shut because it was told to be, or for as long as whatever is done just now wants it. */
  const lids = (): readonly [number, number] | null => {
    const now = doing?.lids?.(doing.t) ?? held.get('gaze')?.does.lids?.(0) ?? [0, 0]
    const all = [Math.max(now[0], held.has('leftlid') ? 1 : 0), Math.max(now[1], held.has('rightlid') ? 1 : 0)] as const
    return all[0] || all[1] ? all : null
  }

  return {
    live,
    ask,
    limbs: () => (stance.still ? null : stance.limbs()),
    head: stance.head,
    face: () => seen((it, t) => it.face?.(t)) ?? 'calm',
    look: () => seen((it, t) => it.look?.(t)) ?? (borne.turns || bearing.faces() === 2 || (aside() && voiceNow().state !== 'speaking') ? ONWARD : null),
    lids,
    mien: () => seen((it, t) => it.mien?.(t)),
    stop: () => {
      gone = true
      DOES.forEach((what) => removeEventListener(what, busy))
      ends()
      stance.aim({})
      stance.step(0, 0)
      stance.apply()
      props.stop()
    },
  }
}

