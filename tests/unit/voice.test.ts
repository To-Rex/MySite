// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { onAsked, setDoing } from '@/lib/acts'
import { readyToTalk, startTalk, stopTalk, voiceNow } from '@/lib/voice'

/** When a conversation says its first word: not before there is a face to say it with, and not never. */

const asked = vi.fn((): Promise<Response> => new Promise(() => {}))
const node = () => ({ connect: () => node(), disconnect() {}, port: {}, gain: { value: 1, setTargetAtTime() {}, cancelScheduledValues() {} } })

beforeEach(() => {
  vi.useFakeTimers()
  asked.mockReset().mockImplementation(() => new Promise(() => {}))
  vi.stubGlobal('fetch', asked)
  vi.stubGlobal('AudioWorkletNode', class { port = {} })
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
    // As the scene does it: whatever it is asked for it is doing.
    onAsked((act) => {
      done.push(act)
      setDoing({ act })
    })
  })
  afterEach(() => onAsked(null))

  it('sits down with the sentence that says so, and tells the server that somebody is there who moves', async () => {
    answers([{ say: 'Salom, keling!', mood: 'warm', pcm }, { pcm }, { say: 'Rahmat, o‘tiraman.', mood: 'warm', do: 'sit' }, { pcm }, { say: 'Xo‘sh?', do: 'fly' }, { pcm }])
    startTalk()
    await vi.advanceTimersByTimeAsync(350)
    expect(body(0)).toMatchObject({ hello: true, moves: true, sits: false })
    expect([voiceNow().said, done]).toEqual(['Salom, keling!', []])
    await vi.advanceTimersByTimeAsync(400)
    expect(done).toEqual(['sit'])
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
