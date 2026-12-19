import { FRONT_FAR } from './evoStreet'

/**
 * The building the walk ends in, and the way up through it: in at the street
 * door, up five flights to the third floor, through the door of a flat and
 * across a room to the screen somebody is working at.
 *
 * Plain arithmetic, no three.js, like the script it is the last part of: the
 * camera's way in is worked out here, and `evoStairs.ts` and `evoStudio.ts`
 * build the place round it out of the same numbers.
 */

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * The block, as `towers()` lays it (a test holds the two together), raised on
 * a plinth so that its ground floor is half a flight up, as they are. The
 * seed is picked: it puts the stair behind the first bay of the front, where
 * the door is, a window over the third, which is the one at the desk, and the
 * lights on behind it.
 */
export const HOME = { x0: 390.8, width: 14.9, front: FRONT_FAR, plinth: 0.6, seed: 0.827 } as const

const BAY = 3.2
/** The middle of one of the bays of its front, as the façade shader divides it. */
const bayAt = (n: number) => HOME.x0 + (HOME.width - 4 * BAY) / 2 + (n + 0.5) * BAY

const STOREY = 2.9
/** The level of each floor, the first being the one at the top of the short flight from the door. */
export const floorAt = (storey: number): number => 1.03 + (storey - 1) * STOREY

/** The stairwell: a landing at the back with the flats' doors, one half way between floors at the front with a window, and a flight down either side. */
export const STAIRS = (() => {
  const middle = bayAt(0)
  const front = HOME.front - 0.25
  const tread = 0.28
  return {
    x0: middle - 1.4,
    x1: middle + 1.4,
    middle,
    /** The inside of the front wall, the edge of the half landings, of the landings, and the back wall. */
    front,
    half: front - 1.35,
    landing: front - 1.35 - 8 * tread,
    back: front - 1.35 - 8 * tread - 1.81,
    /** The middle of the flights that go up away from the street, and of those that come back. */
    away: middle - 0.75,
    towards: middle + 0.75,
    /** How wide a flight is, its steps between one landing and the next, and how deep each is. */
    wide: 1.3,
    steps: 9,
    tread,
    rise: STOREY / 18,
    /** The floor inside the street door, and the steps up from it. */
    hall: 0.16,
    shortSteps: 5,
  }
})()

/** The doors the walk goes through: the street's, hung on its right and opening inwards, and the flat's. */
export const DOORS = {
  street: { x: STAIRS.middle, z: HOME.front, wide: 1.2, high: 2.1 },
  flat: { x: STAIRS.x1, z: STAIRS.landing - 0.93, wide: 0.96, high: 2.08, storey: 3 },
} as const

const FLOOR = floorAt(DOORS.flat.storey)

/** The room: its walls, its floor and ceiling, its two windows on the street, and the desk under the second. */
export const ROOM = {
  x0: STAIRS.x1 + 0.2,
  x1: STAIRS.x1 + 6.7,
  front: STAIRS.front,
  back: STAIRS.back,
  floor: FLOOR,
  height: 2.6,
  windows: [bayAt(1), bayAt(2)],
  window: { wide: 1.92, sill: 0.85, high: 1.6 },
  desk: { x: bayAt(2) + 0.12, z: STAIRS.front - 0.55 },
} as const

/** Where the monitor's screen is: its middle, its size, and that it faces away from the street. The walk ends looking at it. */
export const SCREEN = { x: ROOM.desk.x - 0.35, y: FLOOR + 1.16, z: ROOM.desk.z + 0.06, width: 0.62, height: 0.36 } as const
/** Whoever is working there, at the laptop beside it. */
export const SEAT = { x: SCREEN.x + 0.72, z: ROOM.desk.z - 0.72 } as const

// ------------------------------------------------------------------ the way

/** One place on the way in, every few centimetres along it. */
interface Pace {
  x: number
  z: number
  /** The floor underfoot: a slope, up a flight, where the treads are steps. */
  floor: number
  /** Footsteps taken to get here: one to a tread on a stair, and a stride on the flat. */
  steps: number
}

const EVERY = 0.05
const STRIDE = 0.62

/** The way in, from the pavement to the screen, and how far along it each thing is. */
const WAY = (() => {
  const raw: { x: number; z: number; floor: number; tread: number }[] = []
  const put = (x: number, z: number, floor: number, tread: number) => raw.push({ x, z, floor, tread })
  const line = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, tread = STRIDE) => {
    const count = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.02))
    for (let i = 0; i < count; i++) put(mix(x0, x1, i / count), mix(z0, z1, i / count), mix(y0, y1, i / count), tread)
  }
  const bend = (a: readonly [number, number], b: readonly [number, number], c: readonly [number, number], d: readonly [number, number], floor: number) => {
    for (let i = 0; i < 260; i++) {
      const t = i / 260
      const u = 1 - t
      const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const
      put(k[0] * a[0] + k[1] * b[0] + k[2] * c[0] + k[3] * d[0], k[0] * a[1] + k[1] * b[1] + k[2] * c[1] + k[3] * d[1], floor, STRIDE)
    }
  }
  const S = STAIRS
  const edge = S.landing
  // Out of the top of one flight, round, and into the foot of the next.
  const turn = (from: number, to: number, z: number, out: 1 | -1, floor: number) => bend([from, z], [from, z + out * 0.86], [to, z + out * 0.86], [to, z], floor)
  const marks: Record<string, number> = {}
  const mark = (name: string) => {
    marks[name] = raw.length
  }

  line(DOORS.street.x, HOME.front + 5, DOORS.street.x, HOME.front, 0.07, 0.07)
  mark('street')
  line(DOORS.street.x, HOME.front, DOORS.street.x, HOME.front - 0.7, S.hall, S.hall)
  const foot = edge + (S.shortSteps - 1) * S.tread
  bend([DOORS.street.x, HOME.front - 0.7], [DOORS.street.x, HOME.front - 1.6], [S.away, foot + 1.0], [S.away, foot + 0.15], S.hall)
  line(S.away, foot + 0.15, S.away, edge, S.hall, floorAt(1), S.tread)
  mark('first')
  for (let storey = 1; storey < DOORS.flat.storey; storey++) {
    const y = floorAt(storey)
    turn(S.away, S.towards, edge, -1, y)
    line(S.towards, edge, S.towards, S.half, y, y + STOREY / 2, S.tread)
    turn(S.towards, S.away, S.half, 1, y + STOREY / 2)
    line(S.away, S.half, S.away, edge, y + STOREY / 2, y + STOREY, S.tread)
  }
  mark('landing')
  const { flat } = DOORS
  bend([S.away, edge], [S.away, edge - 0.7], [S.away + 0.3, flat.z], [S.away + 1.1, flat.z], FLOOR)
  line(S.away + 1.1, flat.z, flat.x + 0.1, flat.z, FLOOR, FLOOR)
  mark('flat')
  bend([flat.x + 0.1, flat.z], [flat.x + 2.7, flat.z], [SCREEN.x, flat.z + 0.5], [SCREEN.x, SCREEN.z - 1.7], FLOOR)
  line(SCREEN.x, SCREEN.z - 1.7, SCREEN.x, SCREEN.z - 0.26, FLOOR, FLOOR)
  put(SCREEN.x, SCREEN.z - 0.26, FLOOR, STRIDE)

  // Along it at even paces.
  const along = [0]
  const taken = [0]
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1]!
    const step = Math.hypot(raw[i]!.x - a.x, raw[i]!.z - a.z)
    along.push(along[i - 1]! + step)
    taken.push(taken[i - 1]! + step / a.tread)
  }
  const length = along[along.length - 1]!
  const paces: Pace[] = []
  for (let n = 0, i = 0; n <= Math.ceil(length / EVERY); n++) {
    const s = Math.min(length, n * EVERY)
    while (i < raw.length - 2 && s > along[i + 1]!) i++
    const t = clamp01((s - along[i]!) / Math.max(1e-6, along[i + 1]! - along[i]!))
    const a = raw[i]!
    const b = raw[i + 1]!
    paces.push({ x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), floor: mix(a.floor, b.floor, t), steps: mix(taken[i]!, taken[i + 1]!, t) })
  }
  // The foot of a flight is a corner, and a head does not go round corners.
  const reach = 8
  const eased = paces.map((_, n) => {
    let sum = 0
    let weight = 0
    for (let k = -reach; k <= reach; k++) {
      const at = paces[n + k]
      if (!at) continue
      const w = reach + 1 - Math.abs(k)
      sum += at.floor * w
      weight += w
    }
    return sum / weight
  })
  paces.forEach((pace, n) => {
    pace.floor = eased[n]!
  })
  const at = (name: string) => along[marks[name]!]!
  return { paces, length, street: at('street'), first: at('first'), landing: at('landing'), flat: at('flat') }
})()

const paceAt = (s: number, out: Pace): Pace => {
  const at = Math.min(WAY.length, Math.max(0, s)) / EVERY
  const i = Math.min(WAY.paces.length - 2, Math.floor(at))
  const a = WAY.paces[i]!
  const b = WAY.paces[i + 1]!
  // The last of them is a short one.
  const t = clamp01(i === WAY.paces.length - 2 ? (Math.min(WAY.length, Math.max(0, s)) - i * EVERY) / Math.max(1e-6, WAY.length - i * EVERY) : at - i)
  out.x = mix(a.x, b.x, t)
  out.z = mix(a.z, b.z, t)
  out.floor = mix(a.floor, b.floor, t)
  out.steps = mix(a.steps, b.steps, t)
  return out
}

/** Where in the walk the way in begins; it runs from there to the end. */
export const HOME_FROM = 0.92

/**
 * How far along the way in the walk is, in metres, at a point of it. Not at
 * one speed: a stair is slower than a pavement, a door is waited for, and the
 * last of it, up to the screen, is slowest.
 */
const LEGS: readonly (readonly [until: number, speed: number])[] = [
  [WAY.street - 1.4, 1.1],
  [WAY.street + 1.2, 1.1],
  [WAY.first, 0.9],
  [WAY.landing, 0.95],
  [WAY.flat - 0.5, 0.6],
  [WAY.flat + 1, 0.75],
  [WAY.length - 2.4, 0.85],
  [WAY.length - 0.9, 0.55],
  [WAY.length, 0.3],
]
const TIMES = (() => {
  let from = 0
  let time = 0
  const out: [time: number, at: number][] = [[0, 0]]
  for (const [until, speed] of LEGS) {
    time += (until - from) / speed
    from = until
    out.push([time, until])
  }
  return out.map(([t, at]) => [HOME_FROM + (t / time) * (1 - HOME_FROM), at] as const)
})()

/** Metres along the way in at a point of the walk: the legs above, eased into one another. */
function alongAt(p: number): number {
  const blur = 0.0012
  const raw = (q: number): number => {
    // On past either end at the pace of the leg there, so that the easing has something to lean on.
    let i = 0
    while (i < TIMES.length - 2 && q > TIMES[i + 1]![0]) i++
    const [t0, a0] = TIMES[i]!
    const [t1, a1] = TIMES[i + 1]!
    return a0 + ((q - t0) / (t1 - t0)) * (a1 - a0)
  }
  const at = (raw(p - blur) + raw(p - blur / 2) + raw(p) + raw(p + blur / 2) + raw(p + blur)) / 5
  return Math.min(WAY.length, at)
}

/** The point of the walk at which the way in has got `s` metres. */
export function whenAlong(s: number): number {
  let lo = HOME_FROM
  let hi = 1
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (alongAt(mid) < s) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** When each thing on the way in happens, as points of the walk. */
export const WHEN = {
  street: whenAlong(WAY.street),
  first: whenAlong(WAY.first),
  landing: whenAlong(WAY.landing),
  flat: whenAlong(WAY.flat),
  /** The last two steps, up to the screen. */
  screen: whenAlong(WAY.length - 2.2),
  /** The screen fills the frame from here, and the page takes over from it. */
  veil: whenAlong(WAY.length - 0.75),
} as const

/** How far open each door is at a point of the walk, 0 to 1: before whoever is walking has to wait for it. */
export function doorsAt(progress: number): { street: number; flat: number } {
  return {
    street: smooth(whenAlong(WAY.street - 4), whenAlong(WAY.street - 1), progress),
    flat: smooth(whenAlong(WAY.flat - 2.1), whenAlong(WAY.flat - 0.35), progress),
  }
}

export interface Inside {
  x: number
  y: number
  z: number
  tx: number
  ty: number
  tz: number
  fov: number
}

/** The height of the eyes over the floor. */
const EYES = 1.6
const here: Pace = { x: 0, z: 0, floor: 0, steps: 0 }
const ahead: Pace = { x: 0, z: 0, floor: 0, steps: 0 }

/** Where the eyes are on the way in and what they are on, at a point of the walk. */
export function insideAt(progress: number, out: Inside): Inside {
  const s = alongAt(progress)
  const left = WAY.length - s
  paceAt(s, here)
  // What is looked at is the way ahead: a couple of metres of it, taken
  // together, which turns the head into a landing before the feet are on it.
  let x = 0
  let y = 0
  let z = 0
  const LOOK = 9
  for (let k = 0; k < LOOK; k++) {
    paceAt(s + 0.6 + k * 0.19, ahead)
    x += ahead.x / LOOK
    y += ahead.floor / LOOK
    z += ahead.z / LOOK
  }
  // Up a stair the eyes are on the steps and not on the ceiling.
  y = here.floor + EYES - 0.1 + (y - here.floor) * 0.62
  // Through the door, and they are on the one thing in the room that is lit like that.
  const seen = smooth(WAY.flat - 0.9, WAY.flat + 2.2, s)
  out.tx = mix(x, SCREEN.x, seen)
  out.ty = mix(y, SCREEN.y, seen)
  out.tz = mix(z, SCREEN.z, seen)
  out.x = here.x
  out.z = here.z
  // Down to the level of it over the last few steps.
  out.y = mix(here.floor + EYES, SCREEN.y, 1 - smooth(0.2, 3, left))
  // A wide lens for a narrow stair, and a long one for the screen.
  out.fov = mix(mix(mix(44, 62, smooth(WAY.street - 3, WAY.street + 1.5, s)), 52, smooth(WAY.flat - 0.5, WAY.flat + 2, s)), 30, 1 - smooth(0.1, 2.6, left))
  return out
}

export interface Footfall {
  /** Footsteps taken so far. */
  steps: number
  /** How far the head has gone up and to the side of its path, in metres. */
  lift: number
  sway: number
}

/**
 * What walking does to the eyes: up over each step and down on to it, and
 * from one foot to the other. Deeper on a stair, where each step is climbed.
 */
export function footfallAt(progress: number, out: Footfall): Footfall {
  out.steps = 0
  out.lift = 0
  out.sway = 0
  if (progress <= HOME_FROM) return out
  const s = alongAt(progress)
  paceAt(s, here)
  paceAt(s + 0.1, ahead)
  const climbing = clamp01((ahead.floor - here.floor) / 0.04)
  // It comes on as the walk is taken up, and the screen is come to on tiptoe.
  const much = smooth(0, 2, s) * smooth(0.4, 2.6, WAY.length - s)
  const turn = here.steps * Math.PI
  out.steps = here.steps
  out.lift = -Math.cos(turn * 2) * mix(0.016, 0.034, climbing) * much
  out.sway = Math.sin(turn) * mix(0.014, 0.026, climbing) * much
  return out
}
