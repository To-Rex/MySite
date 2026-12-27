import { RATE } from '@/lib/lips'

/**
 * The voice of `/men` can neither whisper nor shout, so what it says is made into that here (README → The /men page →
 * Talking), once the lips have heard it as it was. Whoever whispers has the same mouth, but breath goes through it instead
 * of a tone; whoever shouts presses. Sound comes and goes in pieces, 24 000 samples a second. Free of three.js.
 */
export type Loud = 'whisper' | 'shout'

/** How loud it is beside the voice as it is, for whoever listens over it. */
export const LOUDNESS: Record<Loud, number> = { whisper: 0.35, shout: 2.2 }

export interface Throat {
  /** As much of it as can be told by now; `last` has the rest too. */
  push: (sound: Float32Array, last?: boolean) => Float32Array
}
export const throatOf = (loud: Loud): Throat => (loud === 'whisper' ? new Whisper() : new Shout())

/** Twenty-five thousandths of a second, every half of that. */
const LONG = RATE / 40
const HOP = LONG / 2
/** As many as there are formants in the band, twice, and a few for the rest. */
const ORDER = 22
/** After so many samples a mouth has nothing left of what went through it. */
const TAIL = 200
const HANN = Float32Array.from({ length: LONG }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / LONG))

class Whisper implements Throat {
  /** What has come in and not gone yet, with half a window of nothing before the first of it. */
  private held = new Float32Array(HOP)
  private out = new Float32Array(LONG + TAIL)
  private before = 0
  private first = true

  push(sound: Float32Array, last = false): Float32Array<ArrayBuffer> {
    const total = this.held.length + sound.length
    const all = new Float32Array(last ? Math.ceil(total / HOP) * HOP + LONG : total)
    all.set(this.held)
    all.set(sound, this.held.length)
    const steps = Math.max(0, Math.floor((all.length - LONG) / HOP) + 1)
    const done = new Float32Array(steps * HOP)
    for (let n = 0; n < steps; n++) {
      this.breathe(all.subarray(n * HOP, n * HOP + LONG))
      done.set(this.out.subarray(0, HOP), n * HOP)
      this.out.copyWithin(0, HOP)
      this.out.fill(0, this.out.length - HOP)
    }
    this.held = all.slice(steps * HOP)
    const from = this.first && steps ? HOP : 0
    if (steps) this.first = false
    // The half window before the first is not of it, nor is what was put after the last.
    return done.slice(from, last ? Math.max(from, total) : done.length)
  }

  /** One window of it: what has a tone gets breath for that, and what hisses already stays. */
  private breathe(from: Float32Array) {
    let power = 0
    const sharp = new Float32Array(LONG)
    for (let i = 0; i < LONG; i++) {
      const x = from[i]!
      power += x * x
      // Without the slope that a tone has and breath has not.
      sharp[i] = (x - 0.94 * (i ? from[i - 1]! : this.before)) * HANN[i]!
    }
    this.before = from[HOP - 1]!
    if (power < 1e-6) return
    const tone = toned(from, power)
    const hiss = 0.6 * (1 - tone)
    for (let i = 0; i < LONG; i++) this.out[i]! += hiss * HANN[i]! * from[i]!
    if (!tone) return
    const mouth = shaped(sharp)
    const breath = new Float32Array(LONG + TAIL)
    let made = 0
    for (let i = 0; i < breath.length; i++) {
      const noise = i < LONG ? (Math.random() + Math.random() + Math.random() - 1.5) * Math.sqrt(HANN[i]!) : 0
      let y = noise
      for (let k = 1; k <= ORDER && k <= i; k++) y -= mouth[k]! * breath[i - k]!
      breath[i] = y
    }
    // There is next to nothing of a whisper below four hundred.
    const low = Math.exp((-2 * Math.PI * 420) / RATE)
    const slow = [0, 0]
    for (let i = 0; i < breath.length; i++) {
      let y = breath[i]!
      for (const n of [0, 1]) {
        slow[n] = slow[n]! * low + y * (1 - low)
        y -= slow[n]!
      }
      breath[i] = y
      made += y * y
    }
    const much = 0.3 * tone * Math.sqrt((power * 0.5) / Math.max(made, 1e-9))
    for (let i = 0; i < breath.length; i++) this.out[i]! += much * breath[i]!
  }
}

/** How much of a tone there is in it, from nothing to one: whether it is the same again after a two hundredth of a second or so. */
function toned(from: Float32Array, power: number): number {
  let best = 0
  for (let lag = Math.floor(RATE / 380); lag < RATE / 75; lag += 2) {
    let same = 0
    let [a, b] = [0, 0]
    for (let i = 0; i + lag < LONG; i += 2) {
      same += from[i]! * from[i + lag]!
      a += from[i]! ** 2
      b += from[i + lag]! ** 2
    }
    best = Math.max(best, same / Math.sqrt(a * b + 1e-9))
  }
  // What hisses crosses nought all the time, whatever else it does.
  let crosses = 0
  for (let i = 1; i < LONG; i++) if (from[i]! > 0 !== from[i - 1]! > 0) crosses++
  if (crosses / LONG > 0.28 || power / LONG < 4e-6) return 0
  const u = Math.min(1, Math.max(0, (best - 0.25) / 0.25))
  return u * u * (3 - 2 * u)
}

/** The shape of the mouth it went through, as the filter that has it (Levinson and Durbin). */
function shaped(from: Float32Array): Float64Array {
  const r = Float64Array.from({ length: ORDER + 1 }, (_, lag) => {
    let sum = 0
    for (let i = lag; i < LONG; i++) sum += from[i]! * from[i - lag]!
    // A little wider than it is, or a single tone in it would ring.
    return sum * Math.exp(-0.5 * ((2 * Math.PI * 60 * lag) / RATE) ** 2)
  })
  r[0] = r[0]! * 1.0001 + 1e-9
  const a = new Float64Array(ORDER + 1)
  a[0] = 1
  let left = r[0]!
  for (let i = 1; i <= ORDER; i++) {
    let sum = r[i]!
    for (let k = 1; k < i; k++) sum += a[k]! * r[i - k]!
    const back = -sum / left
    const was = a.slice()
    for (let k = 1; k < i; k++) a[k] = was[k]! + back * was[i - k]!
    a[i] = back
    left *= 1 - back * back
  }
  return a
}

/** One bump or shelf in what a voice is made of, after the Audio EQ Cookbook. */
class Band {
  private state = [0, 0, 0, 0]
  constructor(private readonly b: number[]) {}
  static at(kind: 'bump' | 'high', hertz: number, decibels: number, wide = 0.7) {
    const [A, w] = [10 ** (decibels / 40), (2 * Math.PI * hertz) / RATE]
    const [cos, alpha] = [Math.cos(w), Math.sin(w) / (2 * wide)]
    if (kind === 'bump') return new Band([1 + alpha * A, -2 * cos, 1 - alpha * A, -2 * cos, 1 - alpha / A].map((x) => x / (1 + alpha / A)))
    // Less of what is below it.
    return new Band([(1 + cos) / 2, -(1 + cos), (1 + cos) / 2, -2 * cos, 1 - alpha].map((x) => x / (1 + alpha)))
  }
  next(x: number) {
    const [x1, x2, y1, y2] = this.state as [number, number, number, number]
    const [b0, b1, b2, a1, a2] = this.b as [number, number, number, number, number]
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    this.state = [x, x1, y, y1]
    return y
  }
}

/** A pressed voice: what carries it is between one and four thousand hertz, and it is as loud as it gets all the time. */
class Shout implements Throat {
  private readonly bands = [Band.at('high', 170, 0), Band.at('bump', 1500, 7, 0.8), Band.at('bump', 3000, 6, 0.9)]
  private level = 0

  push(sound: Float32Array): Float32Array<ArrayBuffer> {
    return Float32Array.from(sound, (x) => {
      const y = this.bands.reduce((so, band) => band.next(so), x)
      const size = Math.abs(y)
      this.level += (size - this.level) * (size > this.level ? 0.02 : 0.0006)
      // What is quiet is made nearly as loud as what is loud, but silence stays silent.
      const lift = 0.85 / Math.max(0.12, this.level) ** 0.75
      return 0.96 * Math.tanh(1.15 * lift * y)
    })
  }
}
