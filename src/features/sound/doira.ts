import type { Dance } from '@/lib/acts'
import { Biquad, RATE, TAU, addInto, fadeEdges, normalize, random, samples, softClip, type Random } from './dsp'

/**
 * What the person of `/men` dances to: a doira, the frame drum with rings along
 * its rim, and a dutar with two strings, both reckoned here. The tunes are this
 * site's own, in the manner of the dances; none of them is anybody else's.
 */

interface Tune {
  /** Seconds to a beat, at the beginning and at the end, and beats to all of it. */
  beat: readonly [number, number]
  beats: number
  /** What the drum plays in one bar, so many steps to a beat: a deep stroke, one at the rim, a light one, a kick, a clap, a tick. */
  steps: number
  bars: { from: number; drum: string }[]
  /** Notes of the dutar, in half tones over its lower string: a letter is a step long, a dash holds. */
  low: number
  song: { from: number; notes: (number | null)[] }[]
  ends: number
}

const _ = null
export const TUNES: Record<Dance, Tune> = {
  // Six light steps to two beats: slow, for a hand that wakes up, then faster and faster, and cut off.
  lazgi: {
    beat: [0.68, 0.39],
    beats: 52,
    steps: 3,
    bars: [
      { from: 0, drum: 'D...........' },
      { from: 8, drum: 'D..t..D..t.t' },
      { from: 16, drum: 'D.tB.tD.tB.t' },
      { from: 24, drum: 'DttB.tDDtB.t' },
      { from: 32, drum: 'D.tBttD.tBtt' },
      { from: 40, drum: 'DttBttDDtBBt' },
    ],
    low: 146.8,
    song: [
      { from: 2, notes: [0, _, _, 0, _, _, 1, _, _, 0, _, _, 3, _, _, 1, _, _] },
      { from: 8, notes: [0, _, _, 1, 3, 4, 3, _, 1, 0, _, _, 4, _, _, 3, 4, 5, 4, _, 3, 1, _, _] },
      { from: 16, notes: [4, _, 4, 5, _, 7, 5, 4, 3, 4, _, _, 3, _, 3, 4, _, 5, 4, 3, 1, 0, _, _] },
      { from: 24, notes: [7, _, 7, 8, 7, 5, 7, _, 5, 4, _, 5, 7, 8, 10, 8, 7, 5, 4, 5, 4, 3, 1, 3] },
      { from: 32, notes: [12, _, 12, 10, 8, 10, 12, _, 10, 8, 7, 8, 10, _, 8, 7, 5, 7, 4, _, 4, 5, 7, 8] },
      { from: 40, notes: [4, 5, 4, 3, 4, 3, 1, 3, 1, 0, 1, 3, 4, 5, 7, 5, 7, 8, 7, 5, 4, 3, 1, 0] },
    ],
    ends: 48,
  },
  polka: {
    beat: [0.44, 0.4],
    beats: 50,
    steps: 4,
    bars: [
      { from: 0, drum: 'D.ttB.t.' },
      { from: 16, drum: 'D.t.B.B.' },
      { from: 24, drum: 'DtttBtt.' },
      { from: 30, drum: 'D.DtB.tt' },
      { from: 38, drum: 'D.ttBtBt' },
    ],
    low: 164.8,
    song: [
      { from: 0, notes: [7, _, 7, 9, 11, _, 9, _, 7, _, 6, 4, 6, _, _, _, 4, _, 4, 6, 7, _, 6, _, 4, 2, 0, 2, 4, _, _, _] },
      { from: 16, notes: [12, _, 11, _, 9, _, 7, _, 9, _, 11, _, 12, _, _, _] },
      { from: 24, notes: [11, 9, 7, 9, 11, _, 11, _, 9, 7, 6, 7, 9, _, 9, _, 7, 6, 4, 6, 7, _, 4, _] },
      { from: 30, notes: [4, _, 7, _, 6, _, 9, _, 7, _, 11, _, 9, _, 12, _, 11, _, 9, _, 7, _, 6, _, 4, 6, 7, 9, 11, _, 11, _] },
      { from: 38, notes: [7, _, 7, 9, 11, _, 9, _, 7, _, 6, 4, 6, _, _, _, 4, 6, 7, 9, 11, 12, 11, 9, 7, _, 6, _, 4, _, _, _] },
    ],
    ends: 46,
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
    low: 110,
    song: [
      { from: 0, notes: [0, _, _, 0, _, _, 3, _, 5, _, _, 5, 3, _, _, _, 0, _, _, 0, _, _, 7, _, 5, _, 3, _, -2, _, _, _] },
      { from: 16, notes: [12, _, 10, _, 7, _, 5, _, 7, _, _, _, 3, _, 5, _, 12, _, 10, _, 7, _, 10, _] },
      { from: 24, notes: [0, _, _, 0, _, _, 3, _, 5, _, _, 5, 7, _, 10, _] },
    ],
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

/** All of a dance as one sound. */
export function tuneOf(dance: Dance): Float32Array {
  const { beats, steps, bars, low, song, ends } = TUNES[dance]
  const r = random(dance.length * 77)
  const out = new Float32Array(samples(timeOf(dance, beats) + 1.2))
  // Struck a little otherwise each time, as a hand does.
  const struck = Object.fromEntries(Object.entries(STROKES).map(([name, make]) => [name, [make(r), make(r)]]))
  // And so are the strings, of which a note is worked out once.
  const plucked = new Map<number, Float32Array>()
  const string = (pitch: number, seconds: number, hard: number) => plucked.get(pitch) ?? plucked.set(pitch, pluck(r, pitch, seconds, hard)).get(pitch)!
  const during = <T extends { from: number }>(all: readonly T[], b: number) => all.reduce<T | null>((on, one) => (one.from <= b + 1e-6 ? one : on), null)
  for (let i = 0; i < ends * steps; i++) {
    const b = i / steps
    const when = timeOf(dance, b)
    const human = 0.004 * (r() - 0.5)
    const bar = during(bars, b)!
    const what = bar.drum[(i - bar.from * steps) % bar.drum.length]!
    if (what !== '.') addInto(out, struck[what]![i % 2]!, Math.max(0, when + human), 0.62 + 0.14 * r())
    const part = during(song, b)
    if (!part) continue
    const at = (i - part.from * steps) % part.notes.length
    const note = part.notes[at]
    if (note === null || note === undefined) continue
    const pitch = low * 2 ** (note / 12)
    addInto(out, string(pitch * (dance === 'modern' ? 1 : 2), 0.7, 0.7), when + human, 0.75 + 0.25 * r())
    // The other string is struck with it, and is always the same.
    if (dance !== 'modern' && at % 2 === 0) addInto(out, string(low, 0.7, 0.5), when + human + 0.006, 0.4)
  }
  // The last stroke, after which there is nothing.
  for (const [what, loud] of dance === 'modern' ? ([['K', 1], ['C', 0.9]] as const) : ([['D', 1], ['B', 0.8]] as const)) addInto(out, struck[what]![0]!, timeOf(dance, ends), loud)
  addInto(out, string(low * (dance === 'modern' ? 1 : 2), 0.7, 0.7), timeOf(dance, ends), 1)
  const [all] = normalize([out], 1.35)
  return all!.map((x) => 0.8 * Math.tanh(x))
}

