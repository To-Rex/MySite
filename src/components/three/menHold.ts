/**
 * Who has the pointer on `/men`: what is under it and can be held, or the
 * camera, which is turned by everything else. Free of three.js.
 */

/** Something in somebody's hand. */
export interface Held {
  /** Once a frame while it is held, moved or not: the camera may have. */
  drag: (x: number, y: number) => void
  /** Let go, and how fast the hand was then: pixels a second. */
  drop: (vx: number, vy: number) => void
  /** The hand is gone and never let go. */
  leave: () => void
  /** It never was taken: that was a tap, or the first finger of two. */
  undo: () => void
}

/** What it needs of the camera's controls. */
export interface Orbit {
  enableRotate: boolean
  getAzimuthalAngle: () => number
  setAzimuthalAngle: (angle: number) => void
  getPolarAngle: () => number
  setPolarAngle: (angle: number) => void
}

/** How far beside a thin thing it is still taken hold of, and how far a hand may slip and have only tapped: pixels. */
const SLACK = { mouse: 4, pen: 10, touch: 22 }
const TAP = { mouse: 3, pen: 5, touch: 8 }
/** A second finger so soon, before the first has gone any farther, was meant from the start: two fingers turn and zoom. */
const PINCH = { ms: 300, px: 24 }
/** A hand is as fast as in its last so many milliseconds: who stops before letting go throws nothing. */
const LATE = 80

const kind = ({ pointerType }: PointerEvent) => (pointerType in TAP ? (pointerType as keyof typeof TAP) : 'touch')

/**
 * `pick` says what can be held at a place in the window, as a function that takes hold of it; `hooks.held` is told when
 * something is and when it no longer is, and `hooks.changed` that there is something new to be seen.
 */
export function holding(canvas: HTMLElement, orbit: Orbit, pick: (x: number, y: number, slack: number) => (() => Held) | null, hooks: { held: (on: boolean) => void; changed: () => void }) {
  /** Every finger that is down: the event it came down with, which the controls keep too, and where it is now. */
  const fingers = new Map<number, { event: PointerEvent; x: number; y: number }>()
  let held: Held | null = null
  let id = -1
  let tap = TAP.mouse
  let [x, y, x0, y0, since, far] = [0, 0, 0, 0, 0, 0]
  let trail: { x: number; y: number; t: number }[] = []

  const end = (how: (it: Held) => void) => {
    const it = held
    held = null
    orbit.enableRotate = true
    if (!it) return
    how(it)
    hooks.held(false)
    hooks.changed()
  }
  const down = (event: PointerEvent) => {
    // The controls work out a pinch from where the first finger came down and not from where it is: the camera would jump.
    for (const { event: first, x, y } of fingers.values()) Object.defineProperties(first, { pageX: { value: x, configurable: true }, pageY: { value: y, configurable: true } })
    // The first there is: whatever is still down is a finger whose lifting nobody told us of.
    if (event.isPrimary) fingers.clear()
    fingers.set(event.pointerId, { event, x: event.pageX, y: event.pageY })
    if (held) return end((it) => (event.timeStamp - since < PINCH.ms && far < PINCH.px ? it.undo() : it.leave()))
    if (!event.isPrimary || event.button !== 0) return
    const take = pick(event.clientX, event.clientY, SLACK[kind(event)])
    if (!take) return
    // This comes before the controls hear of it, for they listen on the element round this one. They must: with
    // `enabled` off they would not know of the finger, and two would do nothing. And a glide of the camera ends here.
    orbit.enableRotate = false
    orbit.setAzimuthalAngle(orbit.getAzimuthalAngle())
    orbit.setPolarAngle(orbit.getPolarAngle())
    canvas.setPointerCapture(event.pointerId)
    id = event.pointerId
    tap = TAP[kind(event)]
    ;[x, y, x0, y0, since, far] = [event.clientX, event.clientY, event.clientX, event.clientY, event.timeStamp, 0]
    trail = [{ x, y, t: since }]
    held = take()
    hooks.held(true)
    hooks.changed()
  }
  const move = (event: PointerEvent) => {
    const finger = fingers.get(event.pointerId)
    if (finger) [finger.x, finger.y] = [event.pageX, event.pageY]
    if (!held || event.pointerId !== id) return
    // It was let go where nobody told us.
    if (event.pointerType === 'mouse' && !(event.buttons & 1)) return up(event)
    ;[x, y] = [event.clientX, event.clientY]
    far = Math.max(far, Math.hypot(x - x0, y - y0))
    trail.push({ x, y, t: event.timeStamp })
    if (trail.length > 24) trail.shift()
    hooks.changed()
  }
  const up = (event: PointerEvent) => {
    fingers.delete(event.pointerId)
    if (!held || event.pointerId !== id) return
    if (far < tap) return end((it) => it.undo())
    // Where it was last, though no frame may have been drawn since.
    held.drag(x, y)
    const late = trail.filter(({ t }) => event.timeStamp - t < LATE)
    const [from, to] = [late[0], late.at(-1)]
    const time = from && to && to !== from ? Math.max(8, to.t - from.t) / 1000 : Infinity
    end((it) => it.drop(((to?.x ?? 0) - (from?.x ?? 0)) / time, ((to?.y ?? 0) - (from?.y ?? 0)) / time))
  }
  const lost = (event: PointerEvent) => {
    if (event.type === 'pointercancel') fingers.delete(event.pointerId)
    if (event.pointerId === id) end((it) => it.leave())
  }
  const gone = () => {
    fingers.clear()
    end((it) => it.leave())
  }
  const hidden = () => document.hidden && gone()

  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('lostpointercapture', lost)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', lost)
  window.addEventListener('blur', gone)
  document.addEventListener('visibilitychange', hidden)
  return {
    /** Once a frame. */
    drag: () => held?.drag(x, y),
    get holds() {
      return held !== null
    },
    stop: () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('lostpointercapture', lost)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', lost)
      window.removeEventListener('blur', gone)
      document.removeEventListener('visibilitychange', hidden)
      gone()
    },
  }
}
