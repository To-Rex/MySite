// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readyToTalk, startTalk, stopTalk, voiceNow } from '@/lib/voice'

/** When a conversation says its first word: not before there is a face to say it with, and not never. */

const asked = vi.fn(() => new Promise<Response>(() => {}))
const node = () => ({ connect: () => node(), port: {}, gain: { value: 1, setTargetAtTime() {}, cancelScheduledValues() {} } })

beforeEach(() => {
  vi.useFakeTimers()
  asked.mockClear()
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
