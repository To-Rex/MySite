/**
 * What a mouth does while it says a sentence (README → The /men page → Talking). The words are known and their sound
 * is here a little before it is heard, so the one is laid along the other: the lips are shut when the m is heard, and
 * round for the o‘. Which sound of the alphabet an instant of it is most like was learnt from the voice that speaks,
 * by `tools/lips/learn.ts`. Free of three.js, and of the page.
 */

/** What the mouth can do, as `tools/portrait/speech.py` made it: `seal` has the lips meet although the jaw is down, and `tip` is the tongue's, up behind the teeth. */
export const POSES = ['jaw', 'round', 'flare', 'wide', 'press', 'bite', 'part', 'seal', 'tip'] as const
export type Mouth = Record<(typeof POSES)[number], number>

export const RATE = 24_000
/** Samples in one step of 10 ms. */
const STEP = RATE / 100

/** Sounds that look alike are one here. `rest` is none, and the last is no letter: it is written [laugh]. */
export const SOUNDS = ['rest', 'a', 'o', 'e', 'i', 'u', 'ö', 'm', 'n', 'b', 't', 'k', 'f', 's', 'š', 'x', 'y', 'laugh'] as const
export type Sound = (typeof SOUNDS)[number]
const LETTERS: Record<string, Sound> = { a: 'a', o: 'o', e: 'e', i: 'i', u: 'u', ö: 'ö', m: 'm', n: 'n', l: 'n', r: 'n', b: 'b', p: 'b', d: 't', t: 't', c: 't', k: 'k', g: 'k', q: 'k', f: 'f', v: 'f', w: 'f', s: 's', z: 's', š: 'š', j: 'š', h: 'x', x: 'x', y: 'y', L: 'laugh' }

/**
 * What each looks like, and how firmly it holds to what is not said of it here. A vowel has the whole mouth; most
 * consonants leave the lips to the vowels about them, which is why the t of “tort” is round and that of “til” is not.
 */
const LOOKS: Record<Sound, { to: Partial<Mouth>; else: number }> = {
  rest: { to: { part: 0.12 }, else: 0.3 },
  a: { to: { jaw: 0.68, part: 0.24, wide: 0.1 }, else: 1 },
  o: { to: { jaw: 0.58, flare: 0.36, round: 0.12 }, else: 1 },
  e: { to: { jaw: 0.4, wide: 0.46, part: 0.16 }, else: 1 },
  i: { to: { jaw: 0.2, wide: 0.54, part: 0.1 }, else: 0.8 },
  u: { to: { jaw: 0.18, round: 0.74, flare: 0.1 }, else: 1 },
  ö: { to: { jaw: 0.3, round: 0.5, flare: 0.36 }, else: 1 },
  m: { to: { press: 1, jaw: 0.2 }, else: 0.12 },
  n: { to: { jaw: 0.2, part: 0.26, tip: 1 }, else: 0.12 },
  b: { to: { press: 1, jaw: 0.16 }, else: 0.12 },
  t: { to: { jaw: 0.14, part: 0.32, tip: 0.9 }, else: 0.12 },
  k: { to: { jaw: 0.24, part: 0.26 }, else: 0.12 },
  f: { to: { bite: 1, jaw: 0.1 }, else: 0.12 },
  s: { to: { jaw: 0.05, part: 0.62, wide: 0.18 }, else: 0.25 },
  š: { to: { jaw: 0.08, flare: 0.72, round: 0.2, part: 0.16 }, else: 0.6 },
  x: { to: { jaw: 0.26, part: 0.18 }, else: 0.12 },
  y: { to: { jaw: 0.15, wide: 0.44 }, else: 0.4 },
  laugh: { to: { jaw: 0.44, part: 0.4, wide: 0.1 }, else: 1 },
}

const BREATH: (typeof LOOKS)[Sound] = { to: { jaw: 0.14, part: 0.2 }, else: 1 }

/** How many steps before and after a sound the mouth is already, and still, about it: the lips make round long before it is heard, the jaw is slow, and what shuts the mouth is quick. */
const REACH: Record<keyof Mouth, number> = { jaw: 7, round: 10, flare: 9, wide: 8, press: 3, bite: 3, part: 5, seal: 0, tip: 4 }

/** Of each sound: how loud it is and how much of it is in each of the bands below, in decibels, how far that goes up and down, and how many steps it lasts. */
export type Ear = Record<Sound, { is: number[]; give: number[]; long: number }>
/** Where the bands lie, in hertz: the voice itself, how open the mouth is, how far back the tongue, how far forward, and what hisses. */
const BANDS = [180, 480, 950, 1750, 2900, 6200]
export const WIDTH = BANDS.length + 1

// prettier-ignore
export const LEARNT: Ear = {
  rest: { is: [-58.1, -9.2, -9.2, -9.2, -9.4, -9.7, -10.4], give: [4.9, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5], long: 25 },
  a: { is: [-19.3, -5, -2.8, -4.8, -8.2, -12.1, -20], give: [7.7, 2.5, 2.5, 2.5, 2.7, 2.5, 2.7], long: 7.7 },
  o: { is: [-15.9, -5.9, -2.2, -3.8, -8.2, -12.8, -21.1], give: [5.2, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5], long: 10.5 },
  e: { is: [-17.6, -3.1, -2.8, -8, -12.1, -14.9, -22.1], give: [6.8, 2.5, 2.5, 2.5, 2.5, 2.5, 2.9], long: 7.2 },
  i: { is: [-24.5, -3.1, -4, -8.4, -12.2, -15.4, -21.5], give: [10.3, 2.6, 2.7, 2.7, 3, 3.4, 5], long: 5.1 },
  u: { is: [-21.6, -1.9, -4.7, -10.1, -14.9, -19, -26.1], give: [10.1, 2.5, 2.5, 2.5, 2.7, 3.2, 4.6], long: 6.1 },
  ö: { is: [-16.7, -4, -1.9, -6.2, -11.2, -15.7, -23.7], give: [6.1, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5], long: 9.3 },
  m: { is: [-20.4, -1.4, -4.8, -10.4, -15.5, -20, -28.1], give: [6.2, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5], long: 7.4 },
  n: { is: [-22.7, -1.9, -4.3, -9.7, -14.5, -18.5, -26], give: [7.6, 2.5, 2.5, 2.5, 2.5, 2.7, 3.4], long: 5.7 },
  b: { is: [-27.9, -1.2, -7.3, -12.8, -17.7, -21.9, -29.1], give: [8.7, 2.5, 2.5, 2.5, 2.9, 3.6, 4.9], long: 6.2 },
  t: { is: [-38.2, -4.1, -7.4, -10.7, -13.5, -15.9, -19.8], give: [13.1, 4.9, 2.6, 3, 5, 6.7, 9.5], long: 5.3 },
  k: { is: [-38.4, -7.7, -7, -7.2, -8, -9.5, -14], give: [11.5, 5.5, 3, 3.8, 4.9, 5.7, 6.9], long: 4.9 },
  f: { is: [-21, -2.5, -4.5, -8, -12.4, -16.7, -24.4], give: [6.8, 2.5, 2.5, 3, 3.1, 3.2, 3.6], long: 6.5 },
  s: { is: [-28.1, -20.4, -19, -17, -13.8, -10.2, -4], give: [6, 12.1, 6.7, 3.2, 2.5, 3.1, 4.4], long: 8.2 },
  š: { is: [-30.5, -18.7, -15.1, -11.3, -6.9, -3.6, -4.9], give: [8.4, 8.7, 3.8, 2.5, 2.7, 3.6, 4.5], long: 7.6 },
  x: { is: [-36.1, -8.9, -6.8, -4.4, -4.4, -6.6, -12.2], give: [9.2, 4.5, 2.5, 2.5, 2.9, 3.5, 4], long: 10.3 },
  y: { is: [-19.7, -2.7, -3.6, -9, -13.6, -16.9, -24.3], give: [7.3, 2.5, 2.5, 2.5, 2.5, 2.5, 2.6], long: 5.9 },
  laugh: { is: [-49.1, -10.5, -7.3, -5.3, -4, -5.4, -10.4], give: [6.9, 3.1, 2.5, 2.5, 2.8, 2.9, 2.9], long: 29 },
}

/** The sounds of a sentence, with a rest before and after, and between two words one that need not be. */
export function soundsOf(text: string): { sound: Sound; may?: true }[] {
  const words = text
    .toLowerCase()
    .replace(/o['‘’ʻʼ`]/g, 'ö')
    .replace(/g['‘’ʻʼ`]/g, 'x')
    .replace(/sh|ch/g, 'š')
    .replace(/ng(?![aeiouö])/g, 'n')
    .replace(/\[laugh\]/g, ' L ')
    // There is nothing to be heard of a sigh.
    .replace(/\[.*?\]/g, ' ')
    .split(/[^a-zöšL'‘’ʻʼ]+/)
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

/** How high the voice is, step by step, in hertz, and 0 where there is none: by how far a sound has to be shifted to look like itself. */
export class Pitch {
  /** A sixth of the samples is plenty for that. */
  private few = new Float32Array(200)
  private sum = 0
  private count = 0

  hear(pcm: Float32Array): number[] {
    const out: number[] = []
    const { few } = this
    for (const x of pcm) {
      this.sum += x / 6
      if (++this.count % 6) continue
      few.copyWithin(0, 1)
      few[few.length - 1] = this.sum
      this.sum = 0
      if (this.count < STEP) continue
      this.count = 0
      const like = (lag: number) => {
        let [both, one, other] = [0, 1e-5, 1e-5]
        for (let i = 60; i < few.length; i++) {
          both += few[i]! * few[i - lag]!
          one += few[i]! ** 2
          other += few[i - lag]! ** 2
        }
        return both / Math.sqrt(one * other)
      }
      let [best, at] = [0.55, 0]
      for (let lag = 13; lag < 58; lag++) {
        const much = like(lag)
        // Twice as far it looks like itself again.
        if (much > best + (lag === at + 1 ? 0 : 0.03)) [best, at] = [much, lag]
      }
      if (!at) {
        out.push(0)
        continue
      }
      const [before, after] = [like(at - 1), like(at + 1)]
      const off = (before - after) / (2 * (before - 2 * best + after)) || 0
      out.push(RATE / 6 / (at + Math.max(-0.5, Math.min(0.5, off))))
    }
    return out
  }
}

/** The steps a sound has at the least. */
const LEAST = 3

/** What a row says between two steps. */
const between = (of: Float32Array, k: number, f: number) => (of[k] ?? 0) * (1 - f) + (of[k + 1] ?? 0) * f

/** Each value and its neighbours, the nearer the more, as far as `reach`; those that weigh nothing do not count. */
function eased(values: Float32Array, reach: number, weights?: Float32Array): Float32Array {
  const near = Float32Array.from({ length: reach + 1 }, (_, k) => 1 + Math.cos((Math.PI * k) / (reach + 1)))
  return values.map((_, t) => {
    let [sum, all] = [0, 1e-6]
    for (let i = Math.max(0, t - reach); i <= Math.min(values.length - 1, t + reach); i++) {
      const w = near[Math.abs(i - t)]! * (weights ? weights[i]! : 1)
      sum += w * values[i]!
      all += w
    }
    return sum / all
  })
}

/** What else there is in the voice, for the rest of the face: how much it laughs, how high it is for this voice, from −1 to 1, and whether it is silent between two words. */
export interface Feeling {
  laugh: number
  high: number
  rest: boolean
}

export class Lips {
  private hearing = new Hearing()
  private pitch = new Pitch()
  private highs: number[] = []
  private felt: Record<'laugh' | 'high', Float32Array> | null = null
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
    this.highs.push(...this.pitch.hear(pcm))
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
    const heard = path.map((sound) => sound !== 'rest')
    const [first, last] = [heard.indexOf(true), heard.lastIndexOf(true)]
    const loud = this.loud.filter((v) => v > -38)
    const usual = loud.reduce((sum, v) => sum + v, 0) / Math.max(1, loud.length)
    this.track = POSES.map((pose) => {
      const firm = new Float32Array(length)
      const wanted = Float32Array.from(path, (sound, t) => {
        // Before the first word and after the last the lips are together, whatever is next to that; only that it takes a breath to begin with.
        const out = t < first || t > last
        const look = out && t > first - 24 && t < first - 4 ? BREATH : LOOKS[sound]
        const to = out ? (look === BREATH ? BREATH.to[pose] ?? 0 : 0) : look.to[pose]
        firm[t] = to === undefined ? look.else : pose in look.to || out ? 1 : look.else
        // What is said louder is said with more of the mouth.
        const weight = pose === 'jaw' || pose === 'part' ? Math.min(1.3, Math.max(0.55, 1 + (this.loud[t]! - usual) / (sound === 'laugh' ? 9 : 16))) : 1
        return (to ?? 0) * weight
      })
      // What shuts the lips does shut them.
      if (pose === 'press' || pose === 'bite') return eased(wanted, REACH[pose]).map((v) => Math.min(1, 1.7 * v))
      return eased(wanted, REACH[pose], firm)
    })
    const voiced = this.highs.filter(Boolean).sort((a, b) => a - b)
    const middle = voiced[voiced.length >> 1] ?? 1
    this.felt = {
      laugh: eased(Float32Array.from(path, (sound) => +(sound === 'laugh')), 6),
      // Half an octave up is as high as it goes in earnest.
      high: eased(Float32Array.from(path, (_, t) => (this.highs[t] ? Math.max(-1, Math.min(1, Math.log2(this.highs[t]! / middle) * 2)) : 0)), 9, Float32Array.from(path, (_, t) => (this.highs[t] ? 1 : 0.05))),
    }
  }

  /** The mouth so many seconds into it. */
  at(seconds: number): Mouth {
    const [k, f] = this.when(seconds)
    const now = Object.fromEntries(POSES.map((pose, i) => [pose, this.track.length ? between(this.track[i]!, k, f) : 0])) as Mouth
    const free = 1 - now.press
    const loose = 1 - now.bite
    const jaw = now.jaw * (1 - 0.3 * now.press) * (1 - 0.7 * now.bite)
    return { ...now, jaw, seal: jaw * now.press, round: now.round * (1 - 0.5 * now.press), flare: now.flare * free * (1 - 0.7 * now.bite), wide: now.wide * free * (1 - 0.6 * now.bite), part: now.part * free * loose, bite: now.bite * free, tip: now.tip * free * loose }
  }

  feeling(seconds: number): Feeling {
    const [k, f] = this.when(seconds)
    const { felt, path } = this
    const at = (of: 'laugh' | 'high') => (felt ? between(felt[of], k, f) : 0)
    return { laugh: at('laugh'), high: at('high'), rest: (path[k] ?? 'rest') === 'rest' }
  }

  private when(seconds: number) {
    const t = Math.max(0, seconds * 100 - 0.5)
    return [Math.floor(t), t % 1] as const
  }

  /** How loud it is there, as a share of the loudest there is. */
  loudness(seconds: number) {
    return 10 ** ((this.loud[Math.floor(seconds * 100)] ?? -100) / 20)
  }
}
