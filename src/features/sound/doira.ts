import type { Dance } from '@/lib/acts'
import { Biquad, RATE, TAU, addInto, fadeEdges, normalize, random, samples, softClip, type Random } from './dsp'

/**
 * What the person of `/men` dances to, all of it reckoned here: a doira, the frame
 * drum with rings along its rim, a garmon, a dutar with two strings, and qayroq,
 * the stones of Khorezm. The notes are the real ones (README → The /men page →
 * Moving has where each was read): the Andijon polka is Orif garmon's (Orif
 * Toshmatov), of the 1920s; the lazgi is a folk tune of Khorezm; what the third
 * dance goes to is this site's own.
 */

interface Tune {
  /** Seconds to a beat, at the beginning and at the end, and beats to all of it. */
  beat: readonly [number, number]
  beats: number
  /** How many steps there are to a beat. A letter of all that follows is a step long, and spaces are for the eye. */
  steps: number
  /** What the drum plays: a deep stroke, one at the rim, a light one, a kick, a clap, a tick. */
  bars: { from: number; drum: string; stones?: string }[]
  /** Who has the tune, and by how much its written notes are moved. */
  lead: 'garmon' | 'dutar'
  moved: number
  /** The tune as abc writes it, from G under the middle A to a over it; a dash holds. */
  song: { from: number; notes: string }[]
  /** The string that sounds under it, a letter to a beat. */
  under: { from: number; notes: string }[]
  ends: number
}

const POLKA = {
  // The heart of it, which comes back and back.
  heart: 'c-c-c-Bd c-c-c-Gc c-c-c-Bd cdc-c-Gc',
  answer: 'e-e-e-e- efedGABc d-d-d-d- dedcGABc e-e-e-e- efedGABc d-d-d-d- ded-cdcB',
  high: 'g-g-g-g- gag-g-fg a-g-f-e- f-e-Acef g-f-e-d- e-e-e-cd f-e-d-c- d-d-d-d- d-cfefde c-c-A-GB',
  runs: 'e-efdefe dedcBcAB GABcdecB c-c-c---',
}
const LAZGI = {
  first: 'ccc-cd cBA-AB cdc--- ecc-AB',
  second: 'dedc-c dcBA-A Bcdc-c cc-e-e',
  third: 'e-ede- c-cGcG c-ede- c-cagf',
}

export const TUNES: Record<Dance, Tune> = {
  // Six light steps to two beats: slow, for a hand that wakes up, then faster and faster, and cut off.
  lazgi: {
    beat: [0.66, 0.375],
    beats: 68,
    steps: 3,
    bars: [
      { from: 0, drum: 'D...........' },
      { from: 8, drum: 'D..t..D..t.t', stones: '......q..q..' },
      { from: 16, drum: 'D.tB.tD.tB.t', stones: 'q..q..q..q..' },
      { from: 24, drum: 'DttB.tDDtB.t', stones: 'q.qq..q.qq..' },
      { from: 40, drum: 'D.tBttD.tBtt', stones: 'q.qq.qq.qq.q' },
      { from: 56, drum: 'DttBttDDtBBt', stones: 'qqqqqqqqqqqq' },
    ],
    lead: 'garmon',
    moved: 1,
    song: [
      { from: 0, notes: 'A-----------c-----B--A--' },
      { from: 8, notes: LAZGI.first },
      { from: 24, notes: LAZGI.second },
      { from: 40, notes: LAZGI.third },
      { from: 56, notes: LAZGI.first },
    ],
    under: [{ from: 0, notes: 'A' }],
    ends: 64,
  },
  polka: {
    beat: [0.5, 0.43],
    beats: 88,
    steps: 4,
    bars: [
      { from: 0, drum: 'D.ttB.t.' },
      { from: 16, drum: 'D.t.B.B.' },
      { from: 32, drum: 'D.ttBtBt' },
      { from: 40, drum: 'D.DtB.tt' },
      { from: 60, drum: 'DtttBtt.' },
      { from: 76, drum: 'D.ttBtBt' },
    ],
    lead: 'garmon',
    moved: 1,
    song: [
      { from: 0, notes: POLKA.heart },
      { from: 16, notes: POLKA.answer },
      { from: 32, notes: POLKA.heart },
      { from: 40, notes: POLKA.high },
      { from: 60, notes: POLKA.runs },
      { from: 76, notes: POLKA.heart },
    ],
    under: [
      { from: 0, notes: 'C' },
      { from: 16, notes: 'AAAAGGGG' },
      { from: 32, notes: 'C' },
      { from: 40, notes: 'CCCCAAAAAAAAAAGGGGCC' },
      { from: 60, notes: 'AAGGGGCC' },
      { from: 76, notes: 'C' },
    ],
    ends: 84,
  },
  modern: {
    beat: [0.5, 0.5],
    beats: 35,
    steps: 4,
    bars: [
      { from: 0, drum: 'K.h.C.h.K.hKC.h.' },
      { from: 16, drum: 'K..tC.t.K.tKC.tt' },
      { from: 24, drum: 'K.hhC.hKK.hhC.hh' },
    ],
    lead: 'dutar',
    moved: 0.25,
    song: [
      { from: 0, notes: 'A--A--c-d--dc---A--A--e-d-c-G---' },
      { from: 16, notes: 'a-g-e-d-e---c-d-a-g-e-g-' },
      { from: 24, notes: 'A--A--c-d--de-g-' },
    ],
    under: [],
    ends: 32,
  },
}

/** When a beat is, in seconds from the first, and the beat at a time: from one end to the other it gets faster evenly. */
export function timeOf(dance: Dance, beat: number): number {
  const { beat: [slow, quick], beats } = TUNES[dance]
  return slow * beat + ((quick - slow) * beat * beat) / (2 * beats)
}
export function beatAt(dance: Dance, time: number): number {
  const { beat: [slow, quick], beats } = TUNES[dance]
  const faster = (quick - slow) / beats
  if (time < 0 || Math.abs(faster) < 1e-9) return time / slow
  return (Math.sqrt(Math.max(quick * quick, slow * slow + 2 * faster * time)) - slow) / faster
}

type Stroke = (r: Random) => Float32Array
const stroke = (seconds: number, voice: (t: number) => number): Float32Array => fadeEdges(Float32Array.from({ length: samples(seconds) }, (_none, i) => voice(i / RATE)), 0.0008, 0.02)

/** The skin: how a round one rings, from the middle or from the edge. */
const skin = (deep: number, modes: readonly (readonly [number, number, number])[]) => (t: number) =>
  modes.reduce((sum, [ratio, loud, long]) => sum + loud * Math.sin(TAU * deep * ratio * (t + 0.0035 * (1 - Math.exp(-t / 0.018)))) * Math.exp(-t / long), 0)
/** The rings along the rim, which answer every stroke. */
function rings(r: Random, much: number, long: number) {
  const each = Array.from({ length: 11 }, () => [4300 + 5600 * r(), r() * 0.016, long * (0.5 + r()), r() * TAU] as const)
  return (t: number) => each.reduce((sum, [f, at, d, p]) => sum + (t > at ? Math.sin(TAU * f * t + p) * Math.exp(-(t - at) / d) : 0), 0) * 0.1 * much
}
function hiss(r: Random, filter: Biquad, long: number) {
  return (t: number) => filter.run(r() * 2 - 1) * Math.exp(-t / long)
}

const STROKES: Record<string, Stroke> = {
  D: (r) => {
    const [a, b, c] = [skin(98, [[1, 0.62, 0.17], [1.59, 0.5, 0.13], [2.14, 0.42, 0.1], [2.65, 0.3, 0.07], [3.6, 0.2, 0.05]]), rings(r, 0.5, 0.05), hiss(r, new Biquad().lowpass(900, 0.7), 0.012)]
    return stroke(0.6, (t) => softClip(a(t) + b(t) + 0.8 * c(t), 1.5))
  },
  B: (r) => {
    const [a, b, c] = [skin(92, [[4.1, 0.5, 0.05], [6.9, 0.45, 0.035], [9.8, 0.3, 0.02]]), rings(r, 1.1, 0.07), hiss(r, new Biquad().bandpass(2600, 0.8), 0.016)]
    return stroke(0.32, (t) => 0.9 * a(t) + b(t) + 1.7 * c(t))
  },
  t: (r) => {
    const [a, b, c] = [skin(92, [[4.6, 0.3, 0.03], [7.4, 0.25, 0.02]]), rings(r, 0.5, 0.045), hiss(r, new Biquad().bandpass(3100, 0.9), 0.009)]
    return stroke(0.18, (t) => 0.42 * (a(t) + b(t) + 1.4 * c(t)))
  },
  K: (r) => {
    const c = hiss(r, new Biquad().lowpass(2500, 0.7), 0.004)
    return stroke(0.42, (t) => softClip(1.25 * Math.sin(TAU * (47 * t + 3.4 * (1 - Math.exp(-t / 0.028)))) * Math.exp(-t / 0.15) + 0.5 * c(t), 1.6))
  },
  C: (r) => {
    const c = hiss(r, new Biquad().bandpass(1500, 0.9), 1)
    const b = rings(r, 0.35, 0.05)
    return stroke(0.3, (t) => 1.9 * c(t) * (t < 0.03 ? Math.exp(-(t % 0.01) / 0.004) : Math.exp(-(t - 0.03) / 0.06)) + b(t))
  },
  h: (r) => {
    const c = hiss(r, new Biquad().highpass(7000, 0.7), 0.022)
    return stroke(0.09, (t) => 0.5 * c(t))
  },
}

/** Two flat stones in a hand, struck together. */
STROKES.q = (r) => {
  const [a, b] = [skin(1, [[2350, 0.5, 0.012], [3420, 0.6, 0.009], [5150, 0.4, 0.006], [7300, 0.25, 0.004]]), hiss(r, new Biquad().highpass(3000, 0.7), 0.0025)]
  return stroke(0.08, (t) => 0.5 * (a(t) + b(t)))
}

/** A string that is plucked: a burst of noise that goes round and round and is worn smooth (Karplus and Strong). */
function pluck(r: Random, pitch: number, seconds: number, hard: number): Float32Array {
  // The mean of two samples is half a sample late.
  const round = RATE / pitch - 0.5
  const whole = Math.floor(round)
  const part = round - whole
  const keeps = Math.pow(0.001, 1 / (pitch * 1.6))
  const out = new Float32Array(samples(seconds))
  // Struck near its end, with a nail.
  const nail = new Biquad().lowpass(1800 + 3800 * hard, 0.7)
  const was = (i: number) => (i < 0 ? 0 : out[i]!)
  const late = (i: number) => was(i - whole) * (1 - part) + was(i - whole - 1) * part
  for (let i = 0; i < out.length; i++) out[i] = (i <= whole ? nail.run(r() * 2 - 1) : 0) + keeps * 0.5 * (late(i) + late(i - 1))
  return fadeEdges(out, 0.001, 0.05)
}

/** Half tones from the middle A, by abc's letters. */
const LETTERS: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2, c: 3, d: 5, e: 7, f: 8, g: 10, a: 12 }
export const pitchOf = (letter: string) => 440 * 2 ** (LETTERS[letter]! / 12)
/** The next one up on the white keys, which a note is graced with. */
const over = (letter: string) => ('BEe'.includes(letter) ? 1 : 2) / 12

/** What is written, step by step: each note, the step it begins at and how many it lasts. */
export function notesOf({ steps, song, ends }: Pick<Tune, 'steps' | 'song' | 'ends'>) {
  const all: { letter: string; at: number; long: number }[] = []
  song.forEach(({ from, notes }, n) => {
    const line = notes.replaceAll(' ', '')
    for (let i = from * steps; i < (song[n + 1]?.from ?? ends) * steps; i++) {
      const letter = line[(i - from * steps) % line.length]!
      if (letter !== '-') all.push({ letter, at: i, long: 1 })
      else if (all.length) all.at(-1)!.long++
    }
  })
  return all
}

/** One note of a garmon: two reeds a hair apart, for which it shimmers, and the breath of the bellows. */
function reeds(r: Random, pitch: number, seconds: number, hard: number, graced: number): Float32Array {
  const turn = new Float32Array(2048)
  for (let n = 1; n * pitch < 9000 && n < 40; n++) {
    const f = n * pitch
    // Bright and a little nasal: its box answers best about a thousand and about three.
    const box = 0.5 + 1.1 * Math.exp(-(((f - 1050) / 520) ** 2)) + 0.75 * Math.exp(-(((f - 2900) / 900) ** 2))
    const loud = (box * (n % 2 ? 1 : 0.8)) / n ** 0.92
    const phase = r() * TAU
    for (let i = 0; i < 2048; i++) turn[i]! += loud * Math.sin((TAU * n * i) / 2048 + phase)
  }
  const out = new Float32Array(samples(seconds + 0.07))
  const air = new Biquad().bandpass(3800, 0.6)
  const [a, b] = [2 ** (-4.5 / 1200), 2 ** (4.5 / 1200)]
  let one = 0
  let two = 700
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE
    // It speaks a little flat, and a long one is graced from above, quickly.
    const grace = graced && t > 0.07 && t < 0.135 ? 2 ** (graced * Math.min(1, (t - 0.07) / 0.008, (0.135 - t) / 0.008)) : 1
    const step = ((2048 * pitch) / RATE) * grace * (1 - 0.006 * Math.exp(-t / 0.012))
    one = (one + step * a) % 2048
    two = (two + step * b) % 2048
    const swell = (1 - Math.exp(-t / 0.011)) * (0.8 + 0.2 * Math.exp(-t / 0.09)) * Math.min(1, Math.exp((seconds - t) / 0.02))
    out[i] = swell * (hard * 0.22 * (turn[one | 0]! + turn[two | 0]!) + 0.035 * air.run(r() * 2 - 1))
  }
  return fadeEdges(out, 0.001, 0.015)
}

/** The room it is played in: echoes that come back duller (Schroeder). */
function roomed(dry: Float32Array, much: number): void {
  const wet = new Float32Array(dry.length)
  for (const [late, keeps] of [[1687, 0.77], [1601, 0.75], [2053, 0.72], [2251, 0.7]] as const) {
    const line = new Float32Array(late)
    let dull = 0
    for (let i = 0; i < dry.length; i++) {
      const back = line[i % late]!
      dull += 0.55 * (back - dull)
      line[i % late] = dry[i]! + keeps * dull
      wet[i]! += back
    }
  }
  for (const late of [347, 113]) {
    const line = new Float32Array(late)
    for (let i = 0; i < wet.length; i++) {
      const back = line[i % late]!
      const now = wet[i]! + 0.6 * back
      line[i % late] = now
      wet[i] = back - 0.6 * now
    }
  }
  for (let i = 0; i < dry.length; i++) dry[i]! += much * wet[i]!
}

/** All of a dance as one sound. */
export function tuneOf(dance: Dance): Float32Array {
  const tune = TUNES[dance]
  const { beats, steps, bars, lead, moved, under, ends } = tune
  const r = random(dance.length * 77)
  const out = new Float32Array(samples(timeOf(dance, beats) + 1.2))
  // Struck a little otherwise each time, as a hand does.
  const struck = Object.fromEntries(Object.entries(STROKES).map(([name, make]) => [name, [make(r), make(r)]]))
  // And so are the strings, of which a note is worked out once.
  const plucked = new Map<number, Float32Array>()
  const string = (pitch: number, hard = 0.7) => plucked.get(pitch) ?? plucked.set(pitch, pluck(r, pitch, 0.7, hard)).get(pitch)!
  const during = <T extends { from: number }>(all: readonly T[], b: number) => all.reduce<T | null>((on, one) => (one.from <= b + 1e-6 ? one : on), null)
  const human = () => 0.004 * (r() - 0.5)
  for (let i = 0; i < ends * steps; i++) {
    const b = i / steps
    const when = timeOf(dance, b)
    const bar = during(bars, b)!
    for (const [line, loud] of [[bar.drum, 0.62], [bar.stones, 0.3]] as const) {
      const what = line?.[(i - bar.from * steps) % line.length] ?? '.'
      if (what !== '.') addInto(out, struck[what]![i % 2]!, Math.max(0, when + human()), loud + 0.14 * r())
    }
    // The string under the tune, and the fifth over it between the beats.
    const low = during(under, b)
    if (!low) continue
    const root = pitchOf(low.notes[Math.floor(b - low.from) % low.notes.length]!) / 2
    if (i % steps === 0) addInto(out, string(root, 0.5), when + human(), 0.36)
    else if (i % steps === steps - (steps === 3 ? 1 : 2)) addInto(out, string(root * 1.5, 0.5), when + human(), 0.22)
  }
  for (const { letter, at, long } of notesOf(tune)) {
    const when = timeOf(dance, at / steps)
    const seconds = timeOf(dance, (at + long) / steps) - when
    const pitch = pitchOf(letter) * moved
    const hard = 0.85 + (at % steps === 0 ? 0.15 : 0) - 0.12 * r()
    if (lead === 'garmon') addInto(out, reeds(r, pitch, seconds * (long > 1 ? 0.86 : 0.94), hard, long > 1 && seconds > 0.3 && r() < 0.6 ? over(letter) : 0), Math.max(0, when + human()), 0.72)
    // The dutar has it too, an octave lower.
    addInto(out, string(lead === 'garmon' ? pitch / 2 : pitch), Math.max(0, when + human()), (lead === 'garmon' ? 0.4 : 0.8) * hard)
  }
  // The last stroke, after which there is nothing.
  const [last, home] = [timeOf(dance, ends), pitchOf(dance === 'polka' ? 'c' : 'A') * moved]
  for (const [what, loud] of dance === 'modern' ? ([['K', 1], ['C', 0.9]] as const) : ([['D', 1], ['B', 0.8]] as const)) addInto(out, struck[what]![0]!, last, loud)
  addInto(out, lead === 'garmon' ? reeds(r, home, 0.22, 1, 0) : string(home), last, 0.7)
  addInto(out, string(home / 2), last, 0.6)
  roomed(out, 0.06)
  const [all] = normalize([out], 1.35)
  return all!.map((x) => 0.8 * Math.tanh(x))
}
