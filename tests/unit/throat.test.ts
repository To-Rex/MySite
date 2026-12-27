import { describe, expect, it } from 'vitest'
import { RATE } from '@/lib/lips'
import { LOUDNESS, throatOf } from '@/lib/throat'

/** Something like a vowel: a buzz of 120 hertz that has gone through a mouth, on and off again; then a hiss. */
function voice() {
  let seed = 7
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  const state = [700, 1200, 2500].map(() => [0, 0])
  return Float32Array.from({ length: RATE * 2 }, (_, i) => {
    const t = i / RATE
    if (t > 1.5) return 0.05 * noise()
    let x = t > 0.2 && t < 1 && i % (RATE / 120) === 0 ? 1 : 0
    ;[700, 1200, 2500].forEach((hertz, k) => {
      const [r, w] = [Math.exp((-Math.PI * 90) / RATE), (2 * Math.PI * hertz) / RATE]
      const y = x + 2 * r * Math.cos(w) * state[k]![0]! - r * r * state[k]![1]!
      state[k] = [y, state[k]![0]!]
      x = y * 0.14
    })
    return x * 0.4
  })
}
const through = (loud: 'whisper' | 'shout', sound: Float32Array, size = 1777) => {
  const throat = throatOf(loud)
  const out: number[] = []
  for (let i = 0; i < sound.length; i += size) out.push(...throat.push(sound.slice(i, i + size)))
  return Float32Array.from([...out, ...throat.push(new Float32Array(), true)])
}
const power = (sound: Float32Array, from: number, to: number) => Math.sqrt(sound.slice(from * RATE, to * RATE).reduce((sum, x) => sum + x * x, 0) / ((to - from) * RATE))
/** How much of a tone of 120 hertz there is in a piece of it: whether it is the same again one round later. */
const buzz = (sound: Float32Array, from: number, to: number) => {
  let [same, all] = [0, 0]
  for (let i = from * RATE; i < to * RATE; i++) {
    same += sound[i]! * sound[i + RATE / 120]!
    all += sound[i]! ** 2
  }
  return same / all
}

describe('the throat', () => {
  const sound = voice()

  it('takes the tone out of a whisper and leaves the breath, in time with the lips', () => {
    const whispered = through('whisper', sound)
    expect(whispered.length).toBe(sound.length)
    expect(buzz(sound, 0.4, 0.9)).toBeGreaterThan(0.8)
    expect(Math.abs(buzz(whispered, 0.4, 0.9))).toBeLessThan(0.2)
    // Quiet, but there; and where nothing is said there is nothing.
    expect(power(whispered, 0.4, 0.9)).toBeGreaterThan(0.1 * power(sound, 0.4, 0.9))
    expect(power(whispered, 0.4, 0.9)).toBeLessThan(0.5 * power(sound, 0.4, 0.9))
    expect(power(whispered, 0, 0.17)).toBeLessThan(1e-4)
    expect(power(whispered, 1.1, 1.45)).toBeLessThan(1e-3)
    // What hisses already hisses on.
    expect(power(whispered, 1.6, 1.9)).toBeGreaterThan(0.3 * power(sound, 1.6, 1.9))
  })

  it('makes a shout louder, without tearing it, and keeps silence', () => {
    const shouted = through('shout', sound)
    expect(shouted.length).toBe(sound.length)
    expect(power(shouted, 0.4, 0.9)).toBeGreaterThan(1.4 * power(sound, 0.4, 0.9))
    expect(shouted.every((x) => Math.abs(x) < 1)).toBe(true)
    expect(power(shouted, 0, 0.17)).toBe(0)
    expect(LOUDNESS.shout).toBeGreaterThan(1)
  })

  it.each(['whisper', 'shout'] as const)('does not mind how a %s is cut up, nor that there is nothing of it', (loud) => {
    for (const size of [1, 299, 6000]) expect(through(loud, sound.slice(0, 7000), size).length).toBe(7000)
    expect(throatOf(loud).push(new Float32Array(), true).length).toBe(0)
  })
})
