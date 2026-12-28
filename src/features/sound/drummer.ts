import { takeSound, type Dance } from '@/lib/acts'
import { menTuneFile } from '@/lib/menFiles'
import { RATE } from './dsp'
import { BEAT, BEATS } from './today'

/**
 * When every fourth beat of a recording is, in seconds from its first sound (tools/portrait/dance/sound.py). People played
 * them, and people do not play like a clock: the Andijon polka by the teachers of the music and art school No. 3 in
 * Andijon, and the lazgi by a surnay and a doira of Khorezm (public/men-licence.txt).
 */
const PLAYED: Partial<Record<Dance, readonly number[]>> = {
  polka: [0.053, 1.405, 2.721, 3.995, 5.27, 6.59, 7.895, 9.202, 10.509, 11.886, 13.248, 14.609, 15.98, 17.312, 18.653, 20.036, 21.382, 22.736, 24.139, 25.519, 26.914, 28.313, 29.688, 31.109, 32.494, 33.869, 35.255, 36.636, 38.037, 39.436],
  lazgi: [0.03, 2.121, 4.198, 6.288, 8.325, 10.392, 12.434, 14.528, 16.646, 18.733, 20.794, 22.893, 24.987, 27.076, 29.118, 31.118, 33.185, 35.207, 37.237],
}
/** How long a dancer gives thanks when it is over, in beats: the last ones that are still heard. */
const THANKS = 4
export const beatsOf = (dance: Dance) => {
  const played = PLAYED[dance]
  return played ? (played.length - 1) * 4 + THANKS : BEATS
}
/** The beat there is so many seconds after the first sound, and when a beat is. */
export function beatAt(dance: Dance, time: number): number {
  const played = PLAYED[dance]
  if (!played) return time / BEAT
  const n = Math.min(played.length - 2, Math.max(0, played.filter((at) => at <= time).length - 1))
  return 4 * (n + (time - played[n]!) / (played[n + 1]! - played[n]!))
}
export function timeOf(dance: Dance, beat: number): number {
  const played = PLAYED[dance]
  if (!played) return beat * BEAT
  const n = Math.min(played.length - 2, Math.max(0, Math.floor(beat / 4)))
  return played[n]! + (beat / 4 - n) * (played[n + 1]! - played[n]!)
}

interface Sound {
  buffer: AudioBuffer
  /** When its first sound is: a decoder puts a little silence before a recording, and no two of them the same. */
  first: number
}
const sounds = new Map<Dance, Promise<Sound>>()

async function recorded(context: BaseAudioContext, dance: Dance): Promise<Sound> {
  const buffer = await context.decodeAudioData(await (await menTuneFile(dance)).arrayBuffer())
  return { buffer, first: firstOf(buffer.getChannelData(0)) / buffer.sampleRate }
}
/** Where it is first a fifth as loud as it is in all of its first half second: both recordings begin with a stroke. */
export function firstOf(sound: Float32Array): number {
  const loud = sound.subarray(0, 24_000).reduce((most, x) => Math.max(most, Math.abs(x)), 0)
  return Math.max(0, sound.findIndex((x) => Math.abs(x) > 0.2 * loud))
}

const reckoned = (context: BaseAudioContext) =>
  new Promise<Sound>((resolve, reject) => {
    const worker = new Worker(new URL('./today.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Float32Array<ArrayBuffer>>) => {
      const buffer = context.createBuffer(1, data.length, RATE)
      buffer.copyToChannel(data, 0)
      resolve({ buffer, first: 0 })
      worker.terminate()
    }
    worker.onerror = reject
    worker.postMessage(null)
  })

/** The sound of it, got once. */
function soundOf(context: BaseAudioContext, dance: Dance): Promise<Sound> {
  const got = sounds.get(dance) ?? (PLAYED[dance] ? recorded(context, dance) : reckoned(context))
  sounds.set(dance, got)
  return got
}

export interface Playing {
  /** The beat that is heard now, from none, or so many seconds from now; and how many there are. */
  at: (soon?: number) => number
  beats: number
  stop: () => void
}

/** Plays a dance for the person of `/men`, once whoever dances it is `ready`. A browser that lets no sound out has it danced by the clock on the wall. */
export async function play(dance: Dance, ready: Promise<unknown>): Promise<Playing> {
  const context = takeSound()
  const comes = soundOf(context, dance).catch(() => {
    sounds.delete(dance)
    return { buffer: context.createBuffer(1, 1, RATE), first: 0 }
  })
  await ready.catch((error: unknown) => {
    void context.close()
    throw error
  })
  const { buffer, first } = await comes
  const gain = new GainNode(context, { gain: 0.8 })
  const source = new AudioBufferSourceNode(context, { buffer })
  source.connect(gain).connect(context.destination)
  const wait = 0.1
  const [begun, from] = [performance.now() / 1000 + wait + first, context.currentTime + wait + first]
  source.start(from - first)
  void context.resume().catch(() => {})
  let over = false
  return {
    beats: beatsOf(dance),
    at: (soon = 0) => {
      const wall = performance.now() / 1000 - begun
      const heard = context.currentTime - from - (context.outputLatency || context.baseLatency || 0)
      return beatAt(dance, (Math.abs(heard - wall) < 1.5 ? heard : wall) + soon)
    },
    stop: () => {
      if (over) return
      over = true
      gain.gain.setTargetAtTime(0, context.currentTime, 0.06)
      setTimeout(() => void context.close(), 400)
    },
  }
}
