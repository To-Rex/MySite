import { Biquad, RATE, TAU, addInto, fadeEdges, normalize, random, samples, softClip, type Random } from './dsp'

/**
 * What the person of `/men` does the dance of today to: a drum machine and a dutar
 * with two strings, all of it reckoned here, and this site's own. The other two
 * dances go to recordings (drummer.ts).
 */

/** Seconds to a beat, steps to a beat, the beat that has the last stroke, and beats to all of it. */
export const BEAT = 0.5
const STEPS = 4
export const ENDS = 32
export const BEATS = 35
/** A letter is a step: a kick, a clap, a tick, a light stroke at the rim. Over and over from its beat on. */
const DRUM = [
  { from: 0, drum: 'K.h.C.h.K.hKC.h.' },
  { from: 16, drum: 'K..tC.t.K.tKC.tt' },
  { from: 24, drum: 'K.hhC.hKK.hhC.hh' },
]
/** The tune as abc writes it, two octaves lower; a dash holds. */
const SONG = [
  { from: 0, notes: 'A--A--c-d--dc---A--A--e-d-c-G---' },
  { from: 16, notes: 'a-g-e-d-e---c-d-a-g-e-g-' },
  { from: 24, notes: 'A--A--c-d--de-g-' },
]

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

/** Half tones from the middle A, by abc's letters. */
const LETTERS: Record<string, number> = { G: -2, A: 0, c: 3, d: 5, e: 7, g: 10, a: 12 }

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

/** All of it as one sound. */
export function tuneOf(): Float32Array {
  const r = random(462)
  const out = new Float32Array(samples(BEATS * BEAT + 1.2))
  // Struck a little otherwise each time, as a hand does.
  const struck = Object.fromEntries(Object.entries(STROKES).map(([name, make]) => [name, [make(r), make(r)]]))
  const plucked = new Map<number, Float32Array>()
  const string = (pitch: number) => plucked.get(pitch) ?? plucked.set(pitch, pluck(r, pitch, 0.7, 0.7)).get(pitch)!
  const human = () => 0.004 * (r() - 0.5)
  const pitchOf = (letter: string) => 110 * 2 ** (LETTERS[letter]! / 12)
  for (let i = 0; i < ENDS * STEPS; i++) {
    const during = <T extends { from: number }>(all: readonly T[]) => all.filter(({ from }) => from * STEPS <= i).at(-1)!
    const when = (i / STEPS) * BEAT
    const [bar, line] = [during(DRUM), during(SONG)]
    const what = bar.drum[(i - bar.from * STEPS) % bar.drum.length]!
    if (what !== '.') addInto(out, struck[what]![i % 2]!, Math.max(0, when + human()), 0.62 + 0.14 * r())
    const note = line.notes[(i - line.from * STEPS) % line.notes.length]!
    if (note !== '-') addInto(out, string(pitchOf(note)), Math.max(0, when + human()), 0.8 * (0.85 + (i % STEPS === 0 ? 0.15 : 0) - 0.12 * r()))
  }
  // The last stroke, after which there is nothing.
  const last = ENDS * BEAT
  for (const [what, loud] of [['K', 1], ['C', 0.9]] as const) addInto(out, struck[what]![0]!, last, loud)
  addInto(out, string(pitchOf('A')), last, 0.7)
  addInto(out, string(pitchOf('A') / 2), last, 0.6)
  roomed(out, 0.06)
  const [all] = normalize([out], 1.35)
  return all!.map((x) => 0.8 * Math.tanh(x))
}
