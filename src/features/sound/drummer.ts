import { takeSound, type Dance } from '@/lib/acts'
import { TUNES, beatAt } from './doira'
import { RATE } from './dsp'

const tunes = new Map<Dance, Promise<Float32Array<ArrayBuffer>>>()
/** The sound of it, made once. */
function tune(dance: Dance) {
  const made =
    tunes.get(dance) ??
    new Promise<Float32Array<ArrayBuffer>>((resolve, reject) => {
      const worker = new Worker(new URL('./doira.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<Float32Array<ArrayBuffer>>) => {
        resolve(data)
        worker.terminate()
      }
      worker.onerror = reject
      worker.postMessage(dance)
    })
  tunes.set(dance, made)
  return made
}

export interface Playing {
  /** The beat that is heard now, from none, or so many seconds from now; and how many there are. */
  at: (soon?: number) => number
  beats: number
  stop: () => void
}

/** Plays a dance for the person of `/men`. A browser that lets no sound out has it danced by the clock on the wall. */
export async function play(dance: Dance): Promise<Playing> {
  const sound = await tune(dance).catch(() => {
    tunes.delete(dance)
    return new Float32Array(1)
  })
  const context = takeSound()
  const gain = new GainNode(context, { gain: 0.8 })
  const buffer = context.createBuffer(1, sound.length, RATE)
  buffer.copyToChannel(sound, 0)
  const source = new AudioBufferSourceNode(context, { buffer })
  source.connect(gain).connect(context.destination)
  const wait = 0.1
  const [begun, from] = [performance.now() / 1000 + wait, context.currentTime + wait]
  source.start(from)
  void context.resume().catch(() => {})
  let over = false
  return {
    beats: TUNES[dance].beats,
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
