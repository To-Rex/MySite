import * as THREE from 'three'
import { gestureOf, isDance, setDoing, type Act, type Order } from '@/lib/acts'
import { menChoice, type Face, type MenChoice } from '@/lib/men'
import { finite } from '@/lib/scroll'
import { hearsNow, saidNow, voiceNow } from '@/lib/voice'
import { play, type Playing } from '@/features/sound/drummer'
import type { Limb } from './menArms'
import { STEPS, danceToo } from './menDances'
import { fingersToo, handsSeen } from './menHands'
import { ORDERED } from './menOrders'
import { GRIPS, LIMBS, limb } from './menPoses'
import { createProps } from './menProps'
import { Stance, walks, type Pose, type Three } from './menStance'

/**
 * What the person of `/men` does with arms and legs, and when: what it is asked
 * for, what goes with its words, and what somebody does whom nobody talks to
 * (README → The /men page → Moving). Sent for when the first of it is wanted.
 */

const TAU = Math.PI * 2
const { heart, wave, thumb, finger, point, shrug, away, clap, forehead, watch, stretch, cup, sip, knee, folded } = LIMBS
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
}

const ACTS: Record<Exclude<Act, Order | 'lazgi' | 'polka' | 'modern' | 'sit' | 'stand'>, Doing> = {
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

/** On the stool, for as long as nothing else is wanted of it. */
const SITS: Pose = { at: [0, -36, -27], hips: [-0.06, 0, 0], chest: [0.05, 0, 0], feet: [[3, 0, 13, 0.18, 0, 0.12], [-3, 0, 13, -0.18, 0, 0.12]], arms: [knee, knee], grips: [GRIPS.flat, GRIPS.flat] }

const LAP: Partial<Record<MenChoice['clothes'], Limb>> = { coat: moved(knee, [0, 4.2, 0]), chapan: moved(knee, [0, 1.6, 0]) }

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
const SECRET: Pose = { chest: [0.13, 0.05, 0], hips: [0.03, 0, 0], arms: [null, limb([12.5, -17, 13.5], [-0.12, 0.96, 0.24], [0.72, 0.05, 0.7], 0.3)], grips: [null, GRIPS.flat] }
const SHOUTS = (up: number): Three => [0.09 + 0.06 * up, 0, 0]

const between = (low: number, high: number) => low + Math.random() * (high - low)
/** So long somebody is silent, in seconds, before it gets bored. */
const BORED = [9, 17] as const
/** What nobody does on a stool. */
const STANDS: ReadonlySet<Act> = new Set<Act>(['lazgi', 'polka', 'modern', 'turn', 'stretch', 'bow', 'squat', 'jump', 'leg', 'walk', 'salute', 'back'])
const BORES: readonly Act[] = ['shift', 'watch', 'shift', 'stretch', 'shift']

export interface Acts {
  /** One step on. Says whether anything of it moves, and with that its shadows. */
  live: (delta: number) => boolean
  /** Does it, or stops what it does. */
  ask: (act: Act | null) => void
  limbs: () => readonly [Limb | null, Limb | null] | null
  head: Stance['head']
  face: () => Face
  look: () => Three | null
  lids: () => readonly [number, number] | null
  stop: () => void
}

export function createActs(scene: THREE.Scene, figure: THREE.Object3D): Acts {
  const stance = new Stance()
  const props = createProps(scene, figure)
  void fingersToo().catch((error: unknown) => console.warn(error))
  let doing: { act: Act; t: number; long: number; soon: number; pose: (t: number) => Pose; look?: Doing['look']; face?: Doing['face']; lids?: Doing['lids']; music?: Playing | null } | null = null
  let sits = false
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
  const ask = (act: Act | null) => {
    if (gone) return
    quiet = 0
    if (act === null) {
      // A dance is stopped where it is; whoever sits gets up.
      if (!doing) sits = false
      ends()
      return setDoing({ sits })
    }
    ends()
    if (act === 'stand' || act === 'sit') {
      doing = { act, t: 0, long: 2.4, soon: 0.95, pose: () => ({}) }
      return setDoing({ act, sits: (sits = act === 'sit') })
    }
    if (STANDS.has(act)) setDoing({ sits: (sits = false) })
    if (isDance(act)) {
      const mine = (doing = { act, t: 0, long: Infinity, soon: STEPS[act].soon, pose: () => ({}), face: (t: number): Face => (t % 9 < 5.5 ? 'broad' : 'smile'), music: null as Playing | null })
      setDoing({ act })
      void Promise.all([play(act), act === 'modern' ? danceToo() : null])
        .then(([music]) => {
          if (doing !== mine) return music.stop()
          mine.music = music
          // A muscle is a little late, and a dancer is not.
          mine.pose = () => STEPS[act].pose(Math.max(0, music.at(mine.soon)))
          mine.long = music.beats
        })
        .catch(() => doing === mine && ends())
      return
    }
    const { long, soon: haste = 0.3, pose, look, face, lids } = { ...ACTS, ...ORDERED }[act as keyof typeof ACTS | Order]
    doing = { act, t: 0, long, soon: haste, pose, look, face, lids }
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
      if (sign && !doing) {
        ask(sign)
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

  const live = (delta: number): boolean => {
    const dt = finite(Math.min(Math.max(delta, 0), 0.25), 0)
    const { state } = voiceNow()
    const idle = !doing && !hearsNow() && state !== 'speaking' && state !== 'thinking' && state !== 'calling'
    quiet = idle ? quiet + dt : 0
    if (idle && quiet > bored) {
      quiet = 0
      bored = between(...BORED)
      ask(sits ? 'watch' : BORES[bores++ % BORES.length]!)
    }
    // A long coat lies on the lap, and the hands on that.
    let pose: Pose = !sits ? {} : { ...SITS, arms: [LAP[menChoice().clothes] ?? knee, LAP[menChoice().clothes] ?? knee] }
    let want = sits ? 0.8 : 0.45
    const words = state === 'off' ? {} : talks(dt)
    if (doing) {
      doing.t += dt
      const t = doing.music ? doing.music.at() : doing.t
      if (t > doing.long) ends()
      else {
        const does = doing.pose(doing.t)
        pose = sits ? { ...pose, ...does, at: SITS.at, feet: SITS.feet, hips: SITS.hips } : does
        want = doing.soon
      }
    } else if (words.arms ?? words.chest) {
      pose = { ...pose, ...words, ...(sits && { hips: SITS.hips }), arms: [0, 1].map((side) => words.arms?.[side] ?? pose.arms?.[side] ?? null) as unknown as Pose['arms'] }
      want = 0.26
    }
    soon += (want - soon) * (1 - Math.exp(-dt * 6))
    stance.aim(handsSeen() ? pose : { ...pose, arms: undefined })
    stance.step(dt, soon)
    stance.apply()
    props.live(dt, { sits, tea: doing?.act === 'tea', limb: stance.limbs()[1] })
    return !stance.still
  }

  return {
    live,
    ask,
    limbs: () => (stance.still ? null : stance.limbs()),
    head: stance.head,
    face: () => doing?.face?.(doing.t) ?? 'calm',
    look: () => doing?.look?.(doing.t) ?? null,
    lids: () => doing?.lids?.(doing.t) ?? null,
    stop: () => {
      gone = true
      DOES.forEach((what) => removeEventListener(what, busy))
      ends()
      setDoing({ sits: false })
      stance.aim({})
      stance.step(0, 0)
      stance.apply()
      props.stop()
    },
  }
}

