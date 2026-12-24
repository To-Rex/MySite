import type { Answered, Asked, Skin, Trade } from './menBarber'

export type Hired = { [K in keyof Trade]: (...given: Parameters<Trade[K]>) => Promise<ReturnType<Trade[K]>> } & { dismiss: () => void }

/** So long he may be silent with something to do: long hair takes a slow phone seconds. */
const PATIENCE = 15_000

/**
 * Has the barber work in a thread of his own: sent for at once, so that he is
 * there when the head is. Where there is none to be had, or it breaks or is not
 * heard of again, he does the same here, and the page waits for him.
 */
export function hire(coming: Promise<Skin>): Hired {
  let worker: Worker | null = null
  let here: Promise<Trade> | null = null
  let [last, gone, late] = [0, false, 0]
  const waiting = new Map<number, { settle: (made: unknown) => void; again: () => void }>()
  const fail = () => {
    clearTimeout(late)
    worker?.terminate()
    worker = null
    const left = [...waiting.values()]
    waiting.clear()
    left.forEach(({ again }) => again())
  }
  const watch = () => {
    clearTimeout(late)
    late = waiting.size ? window.setTimeout(fail, PATIENCE) : 0
  }
  try {
    worker = new Worker(new URL('./menGroom.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Answered>) => {
      const job = waiting.get(data.id)
      if (!job) return
      waiting.delete(data.id)
      watch()
      if (!data.error) return job.settle(data.made)
      // Nobody would know but by the page standing still.
      console.error(data.error)
      job.again()
    }
    worker.onerror = worker.onmessageerror = fail
  } catch {
    worker = null
  }
  // Before anything he is asked, for that waits for the same, and has been waiting for less long.
  coming.then((skin) => worker?.postMessage({ id: 0, skin } satisfies Asked)).catch(() => {})
  // What he was told and is not in what he makes is told again to whoever takes over.
  let cloth: Float32Array | null = null
  const byHand = async () => {
    here ??= Promise.all([import('./menBarber'), coming]).then(([{ Barber }, skin]) => new Barber(skin))
    here.catch(() => (here = null))
    const barber = await here
    if (cloth) barber.cover(cloth)
    return barber
  }
  const ask = async <K extends keyof Trade>(call: K, ...given: Parameters<Trade[K]>) => {
    await coming
    return new Promise<ReturnType<Trade[K]>>((settle, reject) => {
      const again = () =>
        void byHand()
          .then((barber) => settle((barber[call] as (...given: Parameters<Trade[K]>) => ReturnType<Trade[K]>)(...given)))
          .catch(reject)
      // Nobody is waiting for it any more.
      if (gone) return
      if (!worker) return again()
      waiting.set(++last, { settle: settle as (made: unknown) => void, again })
      if (waiting.size === 1) watch()
      worker.postMessage({ id: last, call, given } as Asked)
    })
  }
  return {
    looks: () => ask('looks'),
    cover: (at) => {
      cloth = at
      return ask('cover', at)
    },
    hair: (...given) => ask('hair', ...given),
    locks: (...given) => ask('locks', ...given),
    lit: (...given) => ask('lit', ...given),
    beard: (...given) => ask('beard', ...given),
    dismiss: () => {
      gone = true
      clearTimeout(late)
      waiting.clear()
      worker?.terminate()
      worker = null
    },
  }
}
