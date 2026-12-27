import type { Mood, Said, VoiceState } from '@/lib/voice'

/**
 * What a face does with what is said, besides saying it (README → The /men page → Talking): the brows go up with the
 * voice and the head goes down on a word that matters, it blinks where a sentence breathes, looks away to find its words
 * and back to see how they are taken, and is glad, grave or sorry as they are. Free of three.js.
 */

/** What there is for that, as `tools/portrait/speech.py` made it. The last three move the lips as well. */
export const MIEN = ['browL', 'browR', 'inner', 'frown', 'squint', 'nose', 'stare', 'smileL', 'smileR', 'down'] as const
export type Mien = Record<(typeof MIEN)[number], number>
export const SMILES = ['smileL', 'smileR', 'down'] as const satisfies readonly (keyof Mien)[]

/** The face of each mood, and how much its head and brows are about. Nobody smiles the same on both sides. */
const MOODS: Record<Mood, { face: Partial<Mien>; lively: number; pitch: number; roll: number }> = {
  warm: { face: { smileL: 0.26, smileR: 0.2, squint: 0.16 }, lively: 1, pitch: 0, roll: 0.008 },
  cheerful: { face: { smileL: 0.62, smileR: 0.46, squint: 0.5, browL: 0.22, browR: 0.06 }, lively: 1.45, pitch: -0.012, roll: 0.02 },
  // With one corner of the mouth and one brow, as whoever does not mean it.
  joking: { face: { smileL: 0.6, smileR: 0.14, squint: 0.42, browR: 0.5, frown: 0.1 }, lively: 1.1, pitch: 0.012, roll: 0.03 },
  serious: { face: { frown: 0.72, squint: 0.3, down: 0.1 }, lively: 0.75, pitch: 0.03, roll: 0 },
  irritated: { face: { frown: 1, nose: 0.5, squint: 0.4, stare: 0.12, browR: 0.16, down: 0.12 }, lively: 1.55, pitch: 0.035, roll: 0.012 },
  empathetic: { face: { inner: 0.62, smileL: 0.08, smileR: 0.08, squint: 0.1 }, lively: 0.65, pitch: 0.012, roll: 0.045 },
}
const LAUGHS: Partial<Mien> = { smileL: 1.05, smileR: 0.92, squint: 1, nose: 0.35, browL: 0.12, browR: 0.12, frown: 0 }
/** What a shout adds to a mood, and a whisper. */
const LOUD: Record<'shouts' | 'whispers', Partial<Mien>> = {
  shouts: { frown: 0.45, nose: 0.4, stare: 0.3, smileL: -0.3, smileR: -0.3 },
  whispers: { browL: 0.3, browR: 0.24, squint: 0.22, inner: 0.12, smileL: -0.08, smileR: -0.08 },
}
/** While it is looking for an answer. */
const THINKS: Partial<Mien> = { frown: 0.24, browR: 0.3, down: 0.3, squint: 0.12 }
/** While it is told something. */
const HEEDS: Partial<Mien> = { inner: 0.16, browL: 0.12, browR: 0.12, smileL: 0.12, smileR: 0.1 }

export interface Manner {
  face: Mien
  /** Turned to the side, bent down and tilted, in radians: by and by, and at once. */
  yaw: number
  pitch: number
  roll: number
  nod: number
  /** Away from whoever looks, to the side and up. */
  aside: [number, number]
  /** Now would be a time to blink. */
  blink: boolean
  /** How far it is with whoever speaks, and how deep in thought. */
  with: number
  thought: number
  /** How much it laughs. */
  laugh: number
  /** Whether it shouts or whispers, going over from the one to the other. */
  shouts: number
  whispers: number
}

const between = (low: number, high: number) => low + Math.random() * (high - low)
const either = () => (Math.random() < 0.5 ? -1 : 1)

export function createMien() {
  const face = Object.fromEntries(MIEN.map((name) => [name, 0])) as Mien
  const manner: Manner = { face, yaw: 0, pitch: 0, roll: 0, nod: 0, aside: [0, 0], blink: false, with: 0, thought: 0, laugh: 0, shouts: 0, whispers: 0 }
  let state: VoiceState = 'off'
  let mood: Mood = 'warm'
  /** How much of each there is, one going over into the next. */
  const moods: Record<Mood, number> = { warm: 0, cheerful: 0, joking: 0, serious: 0, irritated: 0, empathetic: 0 }
  /** How much weight there is on the word, and on words as a rule; how high the voice is, how much it asks, and has just said something new. */
  const voice = { word: 0, usual: 0, high: 0, asks: 0, flash: 0 }
  /** How it holds itself for this part of a sentence: which brow it favours, and how the head is. */
  const stance = { lean: 0, yaw: 0, pitch: 0, roll: 0 }
  const away = { for: 0, x: 0, y: 0 }
  let [silent, yes, next, clock] = [1, 0, 1, Math.random() * 100]

  /** A new breath, and with it a new way to hold the head, somewhere else to look, perhaps a brow that says so. */
  const begins = (lively: number, asks: boolean) => {
    Object.assign(stance, { lean: between(-0.6, 0.9), yaw: between(-0.06, 0.06) * lively, pitch: between(-0.025, 0.02) * lively, roll: between(-0.04, 0.04) * lively })
    if (Math.random() < 0.35) voice.flash = between(0.3, 0.65) * lively
    if (!asks && Math.random() < 0.42) Object.assign(away, { for: between(0.45, 1.1), x: either() * between(0.09, 0.2), y: between(-0.09, 0.08) })
  }

  /** One step on. */
  const step = (dt: number, now: VoiceState, said: Said | null, hears: boolean): Manner => {
    clock += dt
    const towards = (value: number, to: number, haste: number) => {
      const is = value + (to - value) * (1 - Math.exp(-dt * haste))
      return to === 0 && Math.abs(is) < 0.002 ? 0 : is
    }
    manner.blink = false
    if (now !== state) {
      // It has heard, and says so with a nod.
      if (now === 'thinking') yes = 0.34
      if (now === 'off') mood = 'warm'
      state = now
    }
    // One that is not known here, from a server that is newer than the page, is none.
    if (said) mood = said.mood in MOODS ? said.mood : 'warm'

    // Where a sentence breathes.
    if (!said || said.rest) {
      const was = silent
      silent += dt
      if (said && was < 0.09 && silent >= 0.09 && Math.random() < 0.6) manner.blink = true
    } else {
      if (silent > 0.09) begins(MOODS[mood].lively, said.asks)
      silent = 0
    }

    // While it is being told something it nods now and then.
    if (hears && state === 'listening') {
      if ((next -= dt) < 0) [yes, next] = [0.3, between(1.8, 4.6)]
    }
    yes -= dt

    const loud = (said?.loud ?? 0) * 5
    voice.word = towards(voice.word, Math.min(1, loud), loud > voice.word ? 14 : 5)
    voice.usual = towards(voice.usual, voice.word, 0.9)
    voice.high = towards(voice.high, said?.high ?? 0, 11)
    // It is quick to laugh, and slow to have laughed.
    manner.laugh = towards(manner.laugh, said?.laugh ?? 0, (said?.laugh ?? 0) > manner.laugh ? 16 : 1.2)
    voice.asks = towards(voice.asks, said?.asks ? 1 : 0, 3)
    voice.flash = towards(voice.flash, 0, 3.2)
    manner.with = towards(manner.with, state === 'listening' ? 1 : 0, 2.2)
    // Not at once: first it looks at whoever has asked.
    manner.thought = towards(manner.thought, state === 'thinking' && yes <= 0 ? 1 : 0, state === 'thinking' ? 3.5 : 7)
    manner.shouts = towards(manner.shouts, said?.voice === 'shout' ? 1 : 0, said ? 7 : 2.5)
    manner.whispers = towards(manner.whispers, said?.voice === 'whisper' ? 1 : 0, said ? 5 : 2)
    const { shouts, whispers } = manner
    const weight = Math.max(0, voice.word - voice.usual)

    // A mood outlives its words, but not by much.
    let [lively, pitch, roll] = [0, 0, 0]
    const kept = said ? 1 : 0.5
    for (const name of Object.keys(moods) as Mood[]) {
      const to = state === 'off' ? 0 : name === mood ? kept : name === 'warm' ? 1 - kept : 0
      const much = (moods[name] = towards(moods[name], to, said ? 3.4 : 0.9))
      lively += MOODS[name].lively * much
      pitch += MOODS[name].pitch * much
      roll += MOODS[name].roll * much
    }
    // The chin goes out with a shout, and somebody who whispers looks up from under their brows.
    lively *= 1 + 0.5 * shouts - 0.45 * whispers
    pitch += 0.055 * whispers - 0.045 * shouts
    roll += 0.05 * whispers

    // The voice goes up and the brows with it; not those of somebody who is cross, whose frown was gone with every loud word.
    const up = ((0.5 * Math.max(0, voice.high) + 0.45 * weight + voice.flash) * lively + 0.42 * voice.asks) * (1 - 0.85 * moods.irritated)
    const { thought, with: heeds } = manner
    const calm = 1 - manner.laugh
    for (const name of MIEN) {
      let to = 0
      for (const [mood, much] of Object.entries(moods) as [Mood, number][]) to += (MOODS[mood].face[name] ?? 0) * much
      to += (LOUD.shouts[name] ?? 0) * shouts + (LOUD.whispers[name] ?? 0) * whispers
      to = to * calm + (LAUGHS[name] ?? 0) * manner.laugh
      to = to * (1 - 0.7 * thought) + (THINKS[name] ?? 0) * thought + (HEEDS[name] ?? 0) * heeds * (hears ? 1 : 0.4)
      if (name === 'browL') to += up * (1 + 0.6 * stance.lean)
      if (name === 'browR') to += up * (1 - 0.6 * stance.lean)
      if (name === 'inner') to += 0.25 * up
      if (name === 'stare') to += 0.55 * Math.max(0, up - 0.35)
      // Who means it puts the brows down on the word that says it.
      if (name === 'frown') to += 0.6 * weight * (moods.serious + moods.irritated)
      if (name === 'nose') to += 0.3 * weight * (moods.serious + moods.cheerful)
      // No corner of a mouth is ever quite still.
      if (name === 'smileL' && state !== 'off') to += 0.035 * Math.sin(clock * 0.9)
      if (name === 'smileR' && state !== 'off') to += 0.035 * Math.sin(clock * 0.7 + 2)
      face[name] = towards(face[name], Math.max(0, Math.min(1.1, to)), to > face[name] ? 9 : 5)
    }

    if ((away.for -= dt) < 0) away.x = away.y = 0
    manner.aside = [away.x + 0.17 * thought, away.y + 0.13 * thought]
    const speaking = said ? 1 : 0
    manner.yaw = stance.yaw * speaking + 0.35 * away.x + 0.07 * thought
    manner.pitch = stance.pitch * speaking + pitch - 0.035 * thought + 0.025 * heeds - 0.02 * voice.asks - 0.06 * manner.laugh
    manner.roll = stance.roll * speaking + roll + 0.035 * heeds - 0.02 * thought + 0.04 * voice.asks
    // Down on the word that matters, up with the voice, and up and down with a laugh.
    manner.nod = towards(manner.nod, 0.09 * weight * lively - 0.022 * voice.high + (yes > 0.12 ? 0.075 : 0) + manner.laugh * 0.35 * Math.min(0.12, said?.loud ?? 0), 9)
    return manner
  }
  return { step }
}
