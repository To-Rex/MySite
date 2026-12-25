import { describe, expect, it } from 'vitest'
import { LONGEST, Listening } from '@/lib/listening'

const RATE = 48_000
const FRAME = 1024
/** So long of a sound so loud, a frame at a time; and what the portrait says meanwhile, of which so much comes back. */
function* sound(seconds: number, loud: number, says = 0, echo = 0) {
  for (let t = 0; t < seconds; t += FRAME / RATE) {
    // Syllables, four a second.
    const swell = (level: number, at: number) => (level < 0.01 ? level : level * (0.35 + 0.65 * Math.abs(Math.sin(at * 12.5))))
    const [mine, theirs] = [swell(loud, t), swell(says, t + 0.07)]
    yield { heard: Float32Array.from({ length: FRAME }, (_, i) => (mine + theirs * echo) * Math.SQRT2 * Math.sin(i * 0.05)), says: theirs }
  }
}
/** What it makes of all of it and when, and how much it then has, in seconds. */
function run(listening: Listening, ...parts: Generator<{ heard: Float32Array; says: number }>[]) {
  const events: [string, number, number?][] = []
  let t = 0
  for (const part of parts) {
    for (const { heard, says } of part) {
      t += FRAME / RATE
      const event = listening.hear(heard, says)
      if (event) events.push(event === 'done' ? [event, t, listening.take().length / RATE] : [event, t])
    }
  }
  return events
}

describe('listening', () => {
  it('hears somebody begin and end, with the first sound of it and nothing of the quiet before', () => {
    const [begun, done, ...more] = run(new Listening(RATE), sound(4, 0.002), sound(2, 0.08), sound(2, 0.002))
    expect(more).toEqual([])
    expect(begun![0]).toBe('begun')
    expect(begun![1]).toBeGreaterThan(4)
    expect(begun![1]).toBeLessThan(4.4)
    expect(done![0]).toBe('done')
    expect(done![1] - 6).toBeGreaterThan(0.5)
    expect(done![1] - 6).toBeLessThan(0.8)
    expect(done![2]).toBeGreaterThan(2.6)
    expect(done![2]).toBeLessThan(3.3)
  })

  it('does not take a click for a word, nor a fan', () => {
    expect(run(new Listening(RATE), sound(2, 0.002), sound(0.05, 0.4), sound(2, 0.002))).toEqual([])
    const fan = new Listening(RATE)
    run(fan, sound(1, 0.002), sound(8, 0.0095))
    expect(run(fan, sound(4, 0.0095))).toEqual([])
    // And hears over it.
    expect(run(fan, sound(1.5, 0.12), sound(2, 0.0095)).map(([event]) => event)).toEqual(['begun', 'done'])
  })

  it('is not interrupted by its own voice, however much of it comes back', () => {
    for (const echo of [0, 0.05, 0.3, 1]) expect(run(new Listening(RATE), sound(2, 0.002), sound(12, 0.002, 0.12, echo), sound(1, 0.002)), String(echo)).toEqual([])
  })

  it('is interrupted by the visitor, within half a second', () => {
    for (const echo of [0, 0.05, 0.2]) {
      const listening = new Listening(RATE)
      const [begun] = run(listening, sound(2, 0.002), sound(4, 0.002, 0.12, echo), sound(1.5, 0.12, 0.12, echo))
      expect(begun?.[0], String(echo)).toBe('begun')
      expect(begun![1] - 6, String(echo)).toBeLessThan(0.55)
    }
  })

  it('goes on with what was cut off by a breath, and stops whoever does not', () => {
    const listening = new Listening(RATE)
    const all = [...sound(1, 0.002), ...sound(1, 0.1), ...sound(1, 0.002), ...sound(0.5, 0.1), ...sound(1, 0.002)]
    const taken: number[] = []
    let first: Float32Array | null = null
    for (const { heard } of all) {
      const event = listening.hear(heard)
      if (event === 'begun' && first) listening.giveBack(first)
      if (event === 'done') taken.push((first = listening.take()).length / RATE)
    }
    expect(taken).toHaveLength(2)
    expect(taken[1]! - taken[0]!).toBeGreaterThan(1)
    const [, cut] = run(new Listening(RATE), sound(1, 0.002), sound(LONGEST + 1, 0.1))
    expect(cut![0]).toBe('done')
    expect(cut![2]).toBeLessThan(LONGEST + 0.1)
  })
})
