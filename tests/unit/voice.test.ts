// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onAsked, setDoing } from '@/lib/acts'
import { readyToTalk, startTalk, stopTalk, voiceNow } from '@/lib/voice'

/** When a conversation says its first word: not before there is a face to say it with, and not never. */

const asked = vi.fn((): Promise<Response> => new Promise(() => {}))
const microphone: { onmessage?: (event: { data: Float32Array }) => void } = {}
const node = () => ({ connect: () => node(), disconnect() {}, port: {}, gain: { value: 1, setTargetAtTime() {}, cancelScheduledValues() {} } })

beforeEach(() => {
  vi.useFakeTimers()
  asked.mockReset().mockImplementation(() => new Promise(() => {}))
  vi.stubGlobal('fetch', asked)
  vi.stubGlobal('AudioWorkletNode', class { port = microphone })
  vi.stubGlobal('AudioContext', class {
    sampleRate = 48_000
    currentTime = 0
    destination = {}
    audioWorklet = { addModule: async () => {} }
    createGain = node
    createMediaStreamSource = node
    resume = async () => {}
    close = async () => {}
  })
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator) as object, { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } }))
})
afterEach(() => {
  stopTalk()
  readyToTalk(null)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('greets at once where the face does not move', async () => {
  startTalk()
  await vi.advanceTimersByTimeAsync(50)
  expect(asked).toHaveBeenCalledOnce()
})

it('keeps its first word back until the face can say it', async () => {
  let come = () => {}
  readyToTalk(() => new Promise<void>((done) => (come = done)))
  startTalk()
  await vi.advanceTimersByTimeAsync(3000)
  expect(asked).not.toHaveBeenCalled()
  expect(voiceNow().state).toBe('calling')
  come()
  await vi.advanceTimersByTimeAsync(50)
  expect(asked).toHaveBeenCalledOnce()
})

it.each([
  ['does not come', () => new Promise(() => {}), 8100],
  ['fails', () => Promise.reject(new Error('lost')), 50],
])('talks all the same if the face %s', async (_, get, after) => {
  readyToTalk(get)
  startTalk()
  await vi.advanceTimersByTimeAsync(after)
  expect(asked).toHaveBeenCalledOnce()
})

it('says nothing to whoever has gone in the meantime', async () => {
  readyToTalk(() => new Promise(() => {}))
  startTalk()
  await vi.advanceTimersByTimeAsync(1000)
  stopTalk()
  await vi.advanceTimersByTimeAsync(9000)
  expect(asked).not.toHaveBeenCalled()
  expect(voiceNow().state).toBe('off')
})

describe('what it does while it talks', () => {
  const pcm = btoa(String.fromCharCode(...new Uint8Array(9600)))
  /** An answer of the server's, for each time it is asked. */
  const answers = (...lines: object[][]) => {
    let n = 0
    asked.mockImplementation(async () => {
      const parts = [...(lines[n++] ?? []), { end: true }].map((line) => ({ value: `${JSON.stringify(line)}\n`, done: false }))
      // A stream of its own is read by timers these tests do not turn.
      return { ok: true, body: { pipeThrough: () => ({ getReader: () => ({ read: async () => parts.shift() ?? { done: true } }) }) } } as unknown as Response
    })
  }
  const body = (n: number) => JSON.parse((asked.mock.calls as unknown as [string, { body: string }][])[n]![1].body) as Record<string, unknown>
  const done: (string | null)[] = []
  /** The visitor says something, and is silent then. */
  const speak = () => {
    for (let i = 0; i < 150; i++) microphone.onmessage!({ data: Float32Array.from({ length: 1024 }, (_, n) => (i > 20 && i < 90 ? 0.12 : 0.002) * Math.sin(n * 0.05)) })
  }
  beforeEach(() => {
    done.length = 0
    vi.stubGlobal('AudioContext', class extends (AudioContext as unknown as new () => object) {
      constructor() {
        super()
        Object.defineProperty(this, 'currentTime', { get: () => performance.now() / 1000 })
      }
      createBuffer = (_: number, long: number, rate: number) => ({ copyToChannel() {}, duration: long / rate })
      createBufferSource = () => ({ connect() {}, start() {}, stop() {} })
    })
    vi.stubGlobal('OfflineAudioContext', class {
      createBuffer = () => ({ copyToChannel() {} })
      createBufferSource = () => ({ connect() {}, start() {} })
      startRendering = async () => ({ getChannelData: () => new Float32Array(9) })
    })
    // As the scene does it: whatever it is asked for it is doing.
    onAsked((acts) => {
      done.push(...(acts.length ? acts : [null]))
      setDoing({ act: acts.at(-1) ?? null })
    })
  })
  afterEach(() => onAsked(null))

  it('sits down with the sentence that says so, and tells the server that somebody is there who moves', async () => {
    answers([{ say: 'Salom, keling!', mood: 'warm', pcm }, { pcm }, { say: 'Rahmat, o‘tiraman.', mood: 'warm', do: 'sit' }, { pcm }, { say: 'Xo‘sh?', do: 'fly' }, { pcm }])
    startTalk()
    await vi.advanceTimersByTimeAsync(350)
    expect(body(0)).toMatchObject({ hello: true, moves: true, stands: 'stand', faces: 'front', holds: {}, obeys: false })
    expect([voiceNow().said, done]).toEqual(['Salom, keling!', []])
    await vi.advanceTimersByTimeAsync(400)
    expect(done).toEqual(['sit'])
  })

  it('keeps more of its voice in hand once a piece has come too late, and never leaves a hole of the same size again', async () => {
    const [quarter, starts]: [string, number[]] = [btoa(String.fromCharCode(...new Uint8Array(12_000))), []]
    vi.stubGlobal('AudioContext', class extends (AudioContext as unknown as new () => object) {
      createBufferSource = () => ({ connect() {}, start: (at: number) => void starts.push(at - performance.now() / 1000), stop() {} })
    })
    // A sentence of five pieces, of which the third and the fifth come a second late.
    const late = [0, 0, 1000, 0, 1000, 0]
    const parts = [{ say: 'Xullas, gap bunday.', pcm: quarter }, ...Array.from({ length: 4 }, () => ({ pcm: quarter })), { end: true }].map((line) => ({ value: `${JSON.stringify(line)}\n`, done: false }))
    const read = async () => {
      await new Promise((go) => setTimeout(go, late.shift() ?? 0))
      return parts.shift() ?? { done: true }
    }
    asked.mockImplementation(async () => ({ ok: true, body: { pipeThrough: () => ({ getReader: () => ({ read }) }) } }) as unknown as Response)
    startTalk()
    await vi.advanceTimersByTimeAsync(3000)
    expect(starts).toHaveLength(5)
    expect(starts[0]).toBeCloseTo(0.18, 2)
    expect(starts[2]).toBeCloseTo(0.36, 2)
    expect(starts[4]).toBeCloseTo(0.72, 2)
  })

  it('does several things that go with one sentence, and what is marked after the last word', async () => {
    answers([{ say: 'Mana, qaradim.', mood: 'warm', do: ['leftward', 'right', 'fly'] }, { pcm }, { do: ['lie'] }])
    startTalk()
    await vi.advanceTimersByTimeAsync(700)
    expect(done).toEqual(['leftward', 'right', 'lie'])
  })

  it('tells the server that it obeys once it has heard the words for it, until it hears them again', async () => {
    const hear = (key: boolean) => [{ heard: 'Shu gap.', key }, { say: 'Xo‘p.', mood: 'warm' }, { pcm }]
    answers([{ say: 'Salom!', mood: 'warm' }, { pcm }], hear(true), hear(false), hear(true), hear(false))
    startTalk()
    await vi.advanceTimersByTimeAsync(1000)
    for (const [n, obeys] of [[1, false], [2, true], [3, true], [4, false]] as const) {
      speak()
      await vi.advanceTimersByTimeAsync(3000)
      expect([n, body(n).obeys]).toEqual([n, obeys])
    }
    expect((body(4).past as object[])[1]).toEqual({ who: 'user', text: 'Shu gap.' })
  })

  it('dances when it has said that it will, hears nothing meanwhile, and has something to say about it afterwards', async () => {
    answers([{ say: 'Mayli, bir aylanay!', mood: 'cheerful' }, { pcm }, { pcm }, { do: 'lazgi' }], [{ say: 'Voy, nafasim!', mood: 'cheerful' }, { pcm }])
    startTalk()
    await vi.advanceTimersByTimeAsync(350)
    expect([voiceNow().state, done]).toEqual(['speaking', []])
    await vi.advanceTimersByTimeAsync(600)
    expect(done).toEqual(['lazgi'])
    await vi.advanceTimersByTimeAsync(40_000)
    // It is not silence that somebody looks on.
    expect(asked).toHaveBeenCalledOnce()
    setDoing({ act: null })
    await vi.advanceTimersByTimeAsync(350)
    expect(body(1)).toMatchObject({ silent: true, danced: 'lazgi' })
    expect(voiceNow().said).toBe('Voy, nafasim!')
  })

  it('stops dancing to talk', async () => {
    setDoing({ act: 'polka' })
    startTalk()
    expect(done).toEqual([null])
  })
})
