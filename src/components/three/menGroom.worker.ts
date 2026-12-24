import { Barber, type Answered, type Asked } from './menBarber'

/** As much of a worker's scope as is needed: the app compiles against the DOM, where `self` is a window. */
interface WorkerScope {
  onmessage: ((event: MessageEvent<Asked>) => void) | null
  postMessage(message: Answered, transfer?: Transferable[]): void
}
const ctx = self as unknown as WorkerScope

/** Every table in what was made, to be handed over and not copied. */
function tables(made: unknown): Transferable[] {
  if (ArrayBuffer.isView(made)) return [made.buffer as ArrayBuffer]
  return made && typeof made === 'object' ? Object.values(made).flatMap(tables) : []
}

let barber: Barber | null = null

ctx.onmessage = ({ data }) => {
  try {
    if ('skin' in data) {
      barber = new Barber(data.skin)
      return
    }
    const made = (barber![data.call] as (...given: unknown[]) => unknown)(...data.given)
    ctx.postMessage({ id: data.id, made }, tables(made))
  } catch (error) {
    ctx.postMessage({ id: data.id, error: String(error) })
  }
}
