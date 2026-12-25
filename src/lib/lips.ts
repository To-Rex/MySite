/**
 * What a mouth does while it says a sentence (README → The /men page → Talking). The words are known and their sound
 * is here a little before it is heard, so the one is laid along the other: the lips are shut when the m is heard, and
 * round for the o‘. Which sound of the alphabet an instant of it is most like was learnt from the voice that speaks,
 * by `tools/lips/learn.ts`. Free of three.js, and of the page.
 */

/** What the mouth can do, as `tools/portrait/speech.py` made it. */
export const POSES = ['jaw', 'round', 'wide', 'press', 'bite', 'part'] as const
export type Mouth = Record<(typeof POSES)[number], number>

export const RATE = 24_000
/** Samples in one step of 10 ms. */
const STEP = RATE / 100

/** Sounds that look alike are one here. `rest` is none. */
export const SOUNDS = ['rest', 'a', 'o', 'e', 'i', 'u', 'ö', 'm', 'n', 'b', 't', 'f', 's', 'š', 'x', 'y'] as const
export type Sound = (typeof SOUNDS)[number]
const LETTERS: Record<string, Sound> = { a: 'a', o: 'o', e: 'e', i: 'i', u: 'u', ö: 'ö', m: 'm', n: 'n', l: 'n', r: 'n', b: 'b', p: 'b', d: 't', t: 't', k: 't', g: 't', q: 't', c: 't', f: 'f', v: 'f', w: 'f', s: 's', z: 's', š: 'š', j: 'š', h: 'x', x: 'x', y: 'y' }

/** What each looks like. */
const LOOKS: Record<Sound, Partial<Mouth>> = {
  rest: {},
  a: { jaw: 0.62, wide: 0.14 },
  o: { jaw: 0.54, round: 0.3 },
  e: { jaw: 0.33, wide: 0.44 },
  i: { jaw: 0.17, wide: 0.46 },
  u: { jaw: 0.13, round: 0.74 },
  ö: { jaw: 0.25, round: 0.68 },
  m: { press: 1 },
  n: { jaw: 0.17, part: 0.32 },
  b: { press: 1 },
  t: { jaw: 0.14, part: 0.34 },
  f: { bite: 1 },
  s: { jaw: 0.04, part: 0.6, wide: 0.16 },
  š: { jaw: 0.08, part: 0.45, round: 0.42 },
  x: { jaw: 0.24, part: 0.18 },
  y: { jaw: 0.12, wide: 0.42 },
}

/** Of each sound: how loud it is and how much of it is in each of the bands below, in decibels, how far that goes up and down, and how many steps it lasts. */
export type Ear = Record<Sound, { is: number[]; give: number[]; long: number }>
/** Where the bands lie, in hertz: the voice itself, how open the mouth is, how far back the tongue, how far forward, and what hisses. */
const BANDS = [180, 480, 950, 1750, 2900, 6200]
export const WIDTH = BANDS.length + 1

// prettier-ignore
export const LEARNT: Ear = {
  rest: { is: [-58.3, -9.4, -9.3, -9.3, -9.4, -9.7, -10.3], give: [4.2, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5], long: 25.7 },
  a: { is: [-18.9, -5, -2.8, -4.7, -8.1, -12, -20], give: [6.9, 2.5, 2.5, 2.5, 2.8, 2.5, 2.5], long: 7.5 },
  o: { is: [-15.4, -6.2, -2, -3.5, -8, -12.7, -21], give: [5, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5], long: 9.9 },
  e: { is: [-16.9, -3.2, -2.7, -7.8, -11.9, -14.7, -22.1], give: [6.6, 2.5, 2.5, 2.5, 2.5, 2.5, 2.8], long: 8 },
  i: { is: [-24.4, -3.2, -4, -8.4, -12.1, -15.1, -21.4], give: [10.2, 2.5, 2.7, 2.6, 3, 3.5, 5], long: 4.8 },
  u: { is: [-21.7, -1.6, -4.8, -10.2, -15.2, -19.3, -26.5], give: [9.6, 2.5, 2.5, 2.5, 2.6, 2.9, 4], long: 7.1 },
  ö: { is: [-17.9, -4.1, -1.9, -6.2, -11.1, -15.6, -23.6], give: [6.6, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5], long: 8.2 },
  m: { is: [-19.7, -1.4, -4.8, -10.4, -15.6, -20.1, -28.3], give: [5.8, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5], long: 7.3 },
  n: { is: [-22.7, -1.9, -4.3, -9.6, -14.3, -18.3, -25.7], give: [8, 2.5, 2.5, 2.5, 2.5, 2.7, 3.3], long: 5.3 },
  b: { is: [-28, -1, -7.1, -12.5, -17.5, -21.7, -28.9], give: [9.2, 2.5, 2.5, 2.5, 2.8, 3.3, 4.5], long: 6.5 },
  t: { is: [-38.6, -5.7, -7.2, -9, -10.8, -12.7, -16.7], give: [11.7, 5.5, 2.8, 3.8, 5.5, 6.8, 8.7], long: 5.1 },
  f: { is: [-22.3, -3.8, -4.2, -6.8, -11, -15.2, -22.8], give: [7.7, 3.6, 2.5, 3.4, 4, 4.3, 5], long: 7.4 },
  s: { is: [-27, -19.5, -18.6, -17, -14.2, -10.7, -4.4], give: [5.6, 12.7, 7.2, 3.3, 2.5, 3.1, 4.5], long: 7.6 },
  š: { is: [-30.8, -18.8, -15.1, -11.4, -7.1, -3.8, -5], give: [8.7, 8.7, 3.9, 2.5, 2.7, 3.8, 4.9], long: 7.8 },
  x: { is: [-34.5, -8.2, -7.2, -4.5, -4.6, -6.8, -12], give: [7.2, 4.7, 2.5, 2.5, 2.8, 3.3, 3.8], long: 7.7 },
  y: { is: [-17.7, -3.6, -2.6, -7.5, -12.2, -15.8, -23.5], give: [7.4, 2.5, 2.5, 2.5, 2.6, 2.5, 2.5], long: 6.2 },
}

/** The sounds of a sentence, with a rest before and after, and between two words one that need not be. */
export function soundsOf(text: string): { sound: Sound; may?: true }[] {
  const words = text
    .toLowerCase()
    .replace(/o['‘’ʻʼ`]/g, 'ö')
    .replace(/g['‘’ʻʼ`]/g, 'x')
    .replace(/sh|ch/g, 'š')
    .replace(/ng(?![aeiouö])/g, 'n')
    .split(/[^a-zöš'‘’ʻʼ]+/)
  const out: { sound: Sound; may?: true }[] = [{ sound: 'rest' }]
  for (const word of words) {
    const sounds = [...word].flatMap((letter) => LETTERS[letter] ?? [])
    if (!sounds.length) continue
    if (out.length > 1) out.push({ sound: 'rest', may: true })
    // Two alike are one, held.
    for (const sound of sounds) if (out.at(-1)!.sound !== sound) out.push({ sound })
  }
  if (out.length > 1) out.push({ sound: 'rest' })
  return out
}

/** How loud a sound is, and each band of it, step by step; what comes in pieces is heard as one. */
export class Hearing {
  private filters = BANDS.map((hertz) => {
    const w = (2 * Math.PI * hertz) / RATE
    const alpha = Math.sin(w) / 1.8
    return { b: alpha / (1 + alpha), a1: (-2 * Math.cos(w)) / (1 + alpha), a2: (1 - alpha) / (1 + alpha), x1: 0, x2: 0, y1: 0, y2: 0 }
  })
  private sums = new Float64Array(WIDTH)
  private count = 0

  hear(pcm: Float32Array): Float32Array[] {
    const rows: Float32Array[] = []
    for (const x of pcm) {
      this.sums[0]! += x * x
      this.filters.forEach((f, i) => {
        const y = f.b * (x - f.x2) - f.a1 * f.y1 - f.a2 * f.y2
        f.x2 = f.x1
        f.x1 = x
        f.y2 = f.y1
        f.y1 = y
        this.sums[i + 1]! += y * y
      })
      if (++this.count < STEP) continue
      const all = 10 * Math.log10(this.sums[0]! / STEP + 1e-6)
      rows.push(Float32Array.from(this.sums, (sum, i) => (i ? 10 * Math.log10(sum / STEP + 1e-7) - all : all)))
      this.sums.fill(0)
      this.count = 0
    }
    return rows
  }
}

/** The steps a sound has at the least. */
const LEAST = 3

export class Lips {
  private hearing = new Hearing()
  private states: { sound: Sound; of: number; stay: number; from: number[] }[] = []
  private score: Float64Array
  private back: Uint16Array[] = []
  private loud: number[] = []
  private track: Float32Array[] = []
  /** What is heard at each step, as far as is known. */
  path: Sound[] = []
  rows: Float32Array[] = []

  private ear: Ear

  constructor(text: string, ear = LEARNT) {
    this.ear = ear
    let ends: number[] = []
    soundsOf(text).forEach(({ sound, may }, of) => {
      const steps = may ? 1 : LEAST
      // Leaving is as likely as the sound is short.
      const leave = 1 / Math.max(1.05, ear[sound].long - steps + 1)
      const first = this.states.length
      for (let k = 0; k < steps; k++) this.states.push({ sound, of, stay: k === steps - 1 ? -Math.log(1 - leave) : Infinity, from: k ? [first + k - 1] : ends })
      const end = this.states.length - 1
      ends = may ? [...ends, end] : [end]
    })
    this.score = new Float64Array(this.states.length).fill(Infinity)
  }

  /** How unlike a sound a step is. */
  private unlike(sound: Sound, row: Float32Array) {
    const { is, give } = this.ear[sound]
    let sum = 0
    for (let i = 0; i < WIDTH; i++) sum += Math.min(9, ((row[i]! - is[i]!) / give[i]!) ** 2) / 2 + Math.log(give[i]!)
    return sum
  }

  /** More of its sound, and with the last of it `whole`. */
  push(pcm: Float32Array, whole = false) {
    for (const row of this.hearing.hear(pcm)) {
      const costs = Object.fromEntries(SOUNDS.map((sound) => [sound, this.unlike(sound, row)])) as Record<Sound, number>
      const back = new Uint16Array(this.states.length)
      const next = new Float64Array(this.states.length)
      this.states.forEach(({ sound, stay, from }, i) => {
        let best = this.rows.length ? this.score[i]! + stay : i ? Infinity : 0
        let by = i
        for (const j of from) {
          const cost = this.score[j]! + 0.1
          if (cost < best) [best, by] = [cost, j]
        }
        next[i] = best + costs[sound]
        back[i] = by
      })
      this.score = next
      this.back.push(back)
      this.rows.push(row)
      this.loud.push(row[0]!)
    }
    this.lay(whole)
  }

  private lay(whole: boolean) {
    const { length } = this.back
    if (!length) return
    let at = this.states.length - 1
    if (!whole || this.score[at] === Infinity) at = this.score.indexOf(Math.min(...this.score))
    const path = new Array<Sound>(length)
    for (let t = length - 1; t >= 0; t--) {
      path[t] = this.states[at]!.sound
      at = this.back[t]![at]!
    }
    this.path = path
    this.track = POSES.map((pose) => {
      const wanted = Float32Array.from(path, (sound, t) => (LOOKS[sound][pose] ?? 0) * (pose === 'jaw' ? Math.min(1.25, Math.max(0.6, 1 + (this.loud[t]! + 20) / 30)) : 1))
      // Lips are on their way from one to the next all the time; but what shuts them does shut them.
      const [reach, much] = pose === 'press' || pose === 'bite' ? [3, 1.7] : [6, 1]
      return wanted.map((_, t) => {
        let [sum, all] = [0, 0]
        for (let k = -reach; k <= reach; k++) {
          const w = 1 + Math.cos((Math.PI * k) / (reach + 1))
          sum += w * (wanted[t + k] ?? 0)
          all += w
        }
        return Math.min(1, (much * sum) / all)
      })
    })
  }

  /** The mouth so many seconds into it. */
  at(seconds: number): Mouth {
    const t = Math.max(0, seconds * 100 - 0.5)
    const [k, f] = [Math.floor(t), t % 1]
    const [jaw, round, wide, press, bite, part] = this.track.map((of) => (of[k] ?? 0) * (1 - f) + (of[k + 1] ?? 0) * f)
    const free = 1 - (press ?? 0)
    return { jaw: (jaw ?? 0) * free * (1 - 0.8 * (bite ?? 0)), round: round ?? 0, wide: (wide ?? 0) * free, press: press ?? 0, bite: (bite ?? 0) * free, part: (part ?? 0) * free * (1 - (bite ?? 0)) }
  }

  /** How loud it is there, as a share of the loudest there is. */
  loudness(seconds: number) {
    return 10 ** ((this.loud[Math.floor(seconds * 100)] ?? -100) / 20)
  }
}
