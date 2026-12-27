import { afterEach, describe, expect, it, vi } from 'vitest'
import { MIEN, createMien, type Manner } from '@/lib/mien'
import type { Mood, Said, VoiceState } from '@/lib/voice'

const MOUTH = { jaw: 0, round: 0, flare: 0, wide: 0, press: 0, bite: 0, part: 0, seal: 0, tip: 0 }
const said = (change: Partial<Said> = {}): Said => ({ mouth: MOUTH, loud: 0.12, laugh: 0, high: 0, rest: false, text: '', does: false, mood: 'warm', voice: null, asks: false, ...change })
/** Nothing is left to chance: no gesture that only happens now and then. */
const even = () => vi.spyOn(Math, 'random').mockReturnValue(0.999)
afterEach(() => vi.restoreAllMocks())

function goes(seconds: number, state: VoiceState, what: Said | null | ((t: number) => Said | null), hears = false, mien = createMien()) {
  let manner!: Manner
  const nods: number[] = []
  let blinks = 0
  for (let i = 0; i < seconds * 60; i++) {
    manner = mien.step(1 / 60, state, typeof what === 'function' ? what(i / 60) : what, hears)
    nods.push(manner.nod)
    blinks += +manner.blink
  }
  return { ...manner, face: { ...manner.face }, nods, blinks, mien }
}

describe('what goes with the words', () => {
  it('is nothing as long as nobody talks', () => {
    expect(Object.values(goes(5, 'off', null).face).every((much) => much === 0)).toBe(true)
  })

  it('is another face for every mood, and none of them the same on both sides', () => {
    even()
    const face = (mood: Mood) => goes(3, 'speaking', said({ mood })).face
    const [warm, glad, grave, sorry, sly, cross] = [face('warm'), face('cheerful'), face('serious'), face('empathetic'), face('joking'), face('irritated')]
    expect(glad.smileL).toBeGreaterThan(warm.smileL + 0.2)
    expect(glad.smileL).toBeGreaterThan(glad.smileR + 0.05)
    expect(glad.squint).toBeGreaterThan(warm.squint)
    expect(grave.frown).toBeGreaterThan(0.5)
    expect(grave.smileL).toBeLessThan(0.05)
    expect(sorry.inner).toBeGreaterThan(warm.inner + 0.4)
    expect(sly.smileL).toBeGreaterThan(sly.smileR + 0.3)
    expect(sly.browR).toBeGreaterThan(sly.browL + 0.3)
    expect(cross.frown).toBeGreaterThan(grave.frown + 0.15)
    expect(cross.nose).toBeGreaterThan(0.35)
    expect(cross.smileL + cross.smileR).toBeLessThan(0.05)
    const shouts = (mood: Mood) => goes(3, 'speaking', said({ mood, high: 1, asks: true })).face
    expect(shouts('irritated').browL).toBeLessThan(shouts('warm').browL * 0.4)
    expect(shouts('irritated').frown).toBeGreaterThan(0.9)
  })

  it('is a warm one for a mood it does not know', () => {
    even()
    expect(goes(3, 'speaking', said({ mood: 'puzzled' as Mood })).face.smileL).toBeCloseTo(goes(3, 'speaking', said()).face.smileL, 1)
  })

  it('goes over from one mood into the next, and does not outlive its words by much', () => {
    even()
    const { mien } = goes(3, 'speaking', said({ mood: 'serious' }))
    const before = goes(1 / 60, 'speaking', said({ mood: 'cheerful' }), false, mien).face
    expect(before.frown).toBeGreaterThan(0.5)
    expect(goes(2, 'speaking', said({ mood: 'cheerful' }), false, mien).face.frown).toBeLessThan(0.05)
    expect(goes(8, 'off', null, false, mien).face).toEqual(Object.fromEntries(MIEN.map((name) => [name, 0])))
  })

  it('has the brows up with the voice and for a question, and the head down on a loud word', () => {
    even()
    const [low, high, asks] = [{ high: -1 }, { high: 1 }, { asks: true }].map((it) => goes(1.5, 'speaking', said(it)).face)
    expect(high!.browL).toBeGreaterThan(low!.browL + 0.2)
    expect(asks!.browL).toBeGreaterThan(low!.browL + 0.2)
    const { nods } = goes(3, 'speaking', (t) => said({ loud: t % 1 < 0.75 ? 0.03 : 0.25 }))
    expect(Math.max(...nods.slice(60))).toBeGreaterThan(0.02)
    expect(Math.min(...nods.slice(60))).toBeLessThan(0.005)
  })

  it('blinks where a sentence breathes, and not in the middle of a word', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.3)
    expect(goes(4, 'speaking', said()).blinks).toBe(0)
    expect(goes(4, 'speaking', (t) => said({ rest: t % 1 > 0.8 })).blinks).toBe(4)
  })

  it('laughs with the eyes, at once, and is a while about it', () => {
    even()
    const { mien } = goes(1, 'speaking', said({ mood: 'cheerful' }))
    const laughing = goes(0.3, 'speaking', said({ mood: 'cheerful', laugh: 1 }), false, mien)
    expect(laughing.laugh).toBeGreaterThan(0.9)
    expect(goes(0.4, 'speaking', said({ mood: 'cheerful', laugh: 1 }), false, mien).face).toMatchObject({ squint: expect.closeTo(1, 1) as number, smileL: expect.closeTo(1.05, 1) as number })
    expect(goes(0.5, 'speaking', said({ mood: 'cheerful' }), false, mien).laugh).toBeGreaterThan(0.4)
  })

  it('nods to whoever tells it something, and only to them', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const nods = ({ nods }: { nods: number[] }) => nods.filter((nod, i) => nod > 0.03 && nods[i - 1]! <= 0.03).length
    expect(nods(goes(12, 'listening', null, true))).toBeGreaterThan(2)
    expect(nods(goes(12, 'listening', null))).toBe(0)
  })

  it('stays within what a face can do, whatever it is told', () => {
    const { face, yaw, pitch, roll } = goes(20, 'speaking', (t) => said({ loud: Math.abs(Math.sin(t * 9)), high: Math.sin(t * 3), laugh: +(t % 5 < 1), rest: t % 1.3 > 1, mood: (['cheerful', 'irritated', 'joking'] as const)[Math.floor(t / 2) % 3]!, asks: t % 4 < 2 }))
    for (const [name, much] of Object.entries(face)) expect(much, name).toBeGreaterThanOrEqual(0)
    for (const [name, much] of Object.entries(face)) expect(much, name).toBeLessThanOrEqual(1.1)
    for (const turn of [yaw, pitch, roll]) expect(Math.abs(turn)).toBeLessThan(0.25)
  })
})
