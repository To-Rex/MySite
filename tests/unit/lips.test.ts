import { describe, expect, it } from 'vitest'
import { Hearing, LEARNT, Lips, RATE, SOUNDS, soundsOf, type Sound } from '@/lib/lips'
import { drawnOut } from '@/lib/voice'

const BANDS = [180, 480, 950, 1750, 2900, 6200]
const tone = (loud: number[], length: number, from = 0) =>
  Float32Array.from({ length }, (_, t) => BANDS.reduce((sum, hertz, i) => sum + loud[i]! * Math.SQRT2 * Math.sin((2 * Math.PI * hertz * (from + t)) / RATE), 0))
/** How loud a tone in the middle of each band has to be for all of them together to be heard as the voice was: each is heard in its neighbours too. */
const made = Object.fromEntries(
  SOUNDS.map((sound) => {
    const { is } = LEARNT[sound]
    const loud = BANDS.map((_, i) => 10 ** ((is[0]! + is[i + 1]!) / 20))
    for (let round = 0; round < 12; round++) {
      const heard = new Hearing().hear(tone(loud, 2400)).at(-1)!
      loud.forEach((_, i) => (loud[i]! *= 10 ** ((is[0]! + is[i + 1]! - heard[0]! - heard[i + 1]!) / 26)))
    }
    return [sound, loud]
  }),
) as Record<Sound, number[]>
/** Every sound for so long. */
const LONG = 0.12 * RATE
const sing = (sounds: Sound[]) => Float32Array.from(sounds.flatMap((sound, k) => [...tone(made[sound], LONG, k * LONG)]))
const names = (text: string) => soundsOf(text).map(({ sound, may }) => (may ? '-' : sound))

describe('the sounds of a sentence', () => {
  it('reads Uzbek however its apostrophes are written', () => {
    expect(names('Oʻzbek')).toEqual(['rest', 'ö', 's', 'b', 'e', 't', 'rest'])
    for (const mark of ["'", '‘', '’', 'ʻ', 'ʼ', '`']) expect(names(`bog${mark} yo${mark}l`)).toEqual(['rest', 'b', 'o', 'x', '-', 'y', 'ö', 'n', 'rest'])
    expect(names('choy, ming tosh')).toEqual(['rest', 'š', 'o', 'y', '-', 'm', 'i', 'n', '-', 't', 'o', 'š', 'rest'])
  })

  it('has nothing to say of nothing', () => {
    expect(names('… 3.5!')).toEqual(['rest'])
    const lips = new Lips('…')
    lips.push(sing(['a', 'a']), true)
    expect(lips.at(0.1).jaw).toBe(0)
  })
})

describe('the lips', () => {
  const said: Sound[] = ['rest', 'm', 'a', 's', 'u', 's', 'o', 'b', 'a', 's', 'f', 's', 'i', 'rest']
  const at = (sound: Sound) => (said.indexOf(sound) + 0.5) * 0.12
  const lips = new Lips('masusobasfsi')
  lips.push(sing(said), true)

  it('are shut for an m and a b, round for a u, and on the teeth for an f, when it is heard', () => {
    expect(lips.path[Math.floor(at('a') * 100)]).toBe('a')
    for (const sound of ['m', 'b'] as const) expect(lips.at(at(sound)), sound).toMatchObject({ press: 1, jaw: 0 })
    expect(lips.at(at('a')).press).toBe(0)
    expect(lips.at(at('a')).jaw).toBeGreaterThan(0.35)
    expect(lips.at(at('u')).round).toBeGreaterThan(0.5)
    expect(lips.at(at('f')).bite).toBeGreaterThan(0.9)
    expect(lips.at(at('i')).wide).toBeGreaterThan(0.3)
    expect(Object.values(lips.at(0.01)).every((much) => much < 0.05)).toBe(true)
    expect(Object.values(lips.at(9)).every((much) => much === 0)).toBe(true)
  })

  it('come to the same however the sound comes', () => {
    const all = sing(said)
    const bit = new Lips('masusobasfsi')
    for (let i = 0; i < all.length; i += 1000) bit.push(all.subarray(i, i + 1000))
    bit.push(new Float32Array(), true)
    expect(bit.path).toEqual(lips.path)
  })

  it('know what they do before the sentence is whole', () => {
    const early = new Lips('masusobasfsi')
    early.push(sing(said).subarray(0, 0.6 * RATE))
    expect(early.at(at('m')).press).toBe(1)
    expect(early.at(at('u')).round).toBeGreaterThan(0.5)
  })
})

it.each([44_100, 48_000])('draws the voice out to %i samples a second without a seam', (rate) => {
  const wave = (t: number) => 0.5 * Math.sin(2 * Math.PI * 700 * t)
  let tail: [number, number, number] = [0, 0, 0]
  const out: number[] = []
  for (const [from, count] of [[0, 1920], [1920, 5760], [7680, 5760]] as const) {
    const piece = drawnOut(Float32Array.from({ length: count }, (_, i) => wave((from + i) / RATE)), tail, RATE / rate)
    tail = piece.tail
    expect(piece.samples.length).toBe((count * rate) / RATE)
    out.push(...piece.samples)
  }
  // Two samples late, which is what the curve needs to know.
  const off = out.slice(20).map((x, i) => Math.abs(x - wave((i + 20) / rate - 2 / RATE)))
  expect(Math.max(...off)).toBeLessThan(0.004)
})
