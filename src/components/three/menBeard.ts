import type { MenChoice } from '@/lib/men'
import { Near, bury, clearOf, curl, sideburn, strew, type Cut, type Head, type Styled } from './menHair'
import { beyond, clamp, degrees, hypot, lerp, own, radians, smoothstep, type Covered, type Vec } from './menMath'

/**
 * The beards and moustaches of `/men`. Nothing of them is a file: where a man's
 * beard grows, how thick and which way was measured out on this face, and each
 * style is the comb, the length and the scissors a barber would take to it.
 */

export type Beard = Exclude<MenChoice['beard'], 'none'>

const { sin, cos, sqrt, atan2, floor, min, max, abs, exp, sign } = Math

/** A place on the skin, told as a barber would: how far from the middle of the face, and how far round the jaw. */
interface Place {
  x: number
  y: number
  z: number
  side: number
  wide: number
  /** In degrees round an upright line through the neck: 0 the chin, 22 the corner of the mouth, 85 before the ear. */
  round: number
}
const AXIS = 2
const place = (x: number, y: number, z: number): Place => ({ x, y, z, side: x < 0 ? -1 : 1, wide: abs(x), round: degrees(atan2(abs(x), z - AXIS)) })

/** The line through these points, level before the first and after the last. */
const line = (...points: [at: number, value: number][]) => (v: number) => {
  let n = 0
  while (n < points.length && points[n]![0] <= v) n++
  if (!n || n === points.length) return points[max(0, n - 1)]![1]
  const [a, b] = [points[n - 1]!, points[n]!]
  return lerp(a[1], b[1], (v - a[0]) / (b[0] - a[0]))
}
/** 0 outside, 1 inside, and so many centimetres between the two. */
const edge = (inside: number, soft: number) => smoothstep(inside, -soft, soft)

const CHEEK = line([0, -3.2], [26, -3.2], [34, -3.3], [44, -3.1], [55, -2.6], [66, -1.8], [72, -0.8], [75.5, 0.6], [77, 2], [80, 4.5])
const JAW = line([0, -8], [20, -8], [30, -7.2], [40, -6.7], [50, -6.5], [60, -6.2], [70, -5.8], [80, -5.8], [100, -6])
const NECK = line([0, -11.1], [20, -11], [40, -10.6], [60, -9.6], [75, -8.5], [85, -7.2], [95, -5.2], [100, -3.4])
const upperLip = (x: number) => -2.6 - 0.95 * (min(abs(x), 2.95) / 2.9) ** 2
const lowerLip = (x: number) => -3.7 - 0.98 * sqrt(max(0, 1 - (x / 2.95) ** 2))
const underNose = (wide: number) => (wide < 1.6 ? -1.1 : -1.1 - 1.05 * (wide - 1.6))
/** Whether it is of the moustache. */
const ofLip = ({ x, y, z, wide }: Place) => z > 8.5 && wide < 3.6 && y > -3.6 && y < underNose(wide) && y > upperLip(x)

/** Hairs to a square centimetre where nothing is shaved. */
function grows(p: Place): number {
  const { x, y, z, wide, round } = p
  if (round > 101) return 0
  const jaw = JAW(round)
  const under = CHEEK(round) - y
  const low = smoothstep(y - NECK(round), -0.05, 0.5)
  let much = smoothstep(under, 0, 0.9) * (48 + 17 * smoothstep(jaw + 1.2 - y, 0, 1.5)) * low
  if (y < jaw - 0.9) much = min(much, 38) * low
  if (y < -5.5 && y > jaw - 1.2) much = max(much, 80 * (1 - smoothstep(wide, 2.8, 4)) * low)
  if (round > 71 && y > -1.5) much = max(much, 78 * smoothstep(under, 0, 0.7) * (1 - smoothstep(y, 3.8, 4.8)))
  if (ofLip(p)) much = max(much, 90 * smoothstep(underNose(wide) - y, 0, 0.35) * (1 - 0.4 * smoothstep(wide, 3, 3.6)) * (1 - 0.35 * exp(-((x / 0.22) ** 2))))
  if (wide > 2.75 && wide < 4.4 && y < -2.9 && y > -6 && z > 7) much = max(much, 55 * smoothstep(under, 0, 0.6))
  // Under the lip there is a tuft in the middle, and next to nothing on either side of it.
  if (z > 8 && wide < 2.95 && y > -5.9 && y < lowerLip(x)) much = max(80 * (1 - smoothstep(wide, 0.7, 1.05)), 12 + 43 * smoothstep(hypot((wide - 1.75) / 0.95, (y + 5.15) / 0.6), 0.75, 1.25))
  return much
}

const FAN = line([0, 0], [20, 0.25], [30, 0.45], [45, 0.35], [60, 0.1], [75, -0.1], [95, -0.05])
const PARTED = line([0, 0.05], [0.35, 0.3], [1, 0.75], [2, 1.05], [3, 0.9], [3.6, 0.5])
/** Which way it leaves the skin: down, from the chin out and back, and under the jaw forward. */
function grain(p: Place, [nx, ny, nz]: Vec): Vec {
  const { y, side, wide, round } = p
  const angle = radians(round)
  const fan = FAN(round)
  let way: Vec = [side * cos(angle) * fan, -1, -sin(angle) * fan]
  if (ofLip(p)) way = [side * PARTED(wide), -1, 0]
  else if (y < JAW(round) - 0.9) way = [-side * 0.25, -0.75, 0.35]
  const straight = way[0] * nx + way[1] * ny + way[2] * nz
  const along: Vec = [way[0] - nx * straight, way[1] - ny * straight, way[2] - nz * straight]
  const size = hypot(...along) || 1
  return [along[0] / size, along[1] / size, along[2] / size]
}

/** Which way a hair that is so many centimetres from its root at `q` is combed. */
type Comb = (from: Place, q: Vec, gone: number) => Vec
/** Out from the neck, at that place. */
const outward = ([x, , z]: Vec): [number, number] => {
  const far = hypot(x, z - AXIS) || 1
  return [x / far, (z - AXIS) / far]
}
/** How far forward the point of a pointed beard is. */
const POINT = 10.6
const down =
  (out = 0, forward = 0, together = 0): Comb =>
  (_, q) => {
    const [ox, oz] = outward(q)
    const behind = q[2] - POINT
    return [ox * out - sign(q[0]) * min(1, abs(q[0]) / 2) * together, -1, oz * out + forward - (together > 0.3 ? sign(behind) * min(1, abs(behind) / 2) * together : 0)]
  }
const ASIDE = line([0, 0.02], [0.3, 0.2], [1, 0.6], [2.2, 1], [3.4, 0.8])
const parted =
  (aside: number, out = 0.1): Comb =>
  ({ side, wide }, q) => {
    const [ox, oz] = outward(q)
    return [side * ASIDE(wide) * aside + ox * out, -1, oz * out]
  }
const both =
  (lip: Comb, rest: Comb): Comb =>
  (from, q, gone) =>
    (ofLip(from) ? lip : rest)(from, q, gone)
/** The points of a moustache whose ends turn up. */
const upturned: Comb = (from, q, gone) => {
  const [a, b, c] = parted(1.5, 0.05)(from, q, gone)
  const t = smoothstep(abs(q[0]), 3, 3.9)
  return [lerp(a, from.side * 0.9, t), lerp(b, 0.75, t), lerp(c, -0.2, t)]
}
/** With wax: the whole half is one lock, out along the lip, past the corner of the mouth, and round upwards. */
const HANDLE: Vec[] = [[0, -2.2, 12.35], [1.2, -2.45, 12.3], [2.4, -2.95, 11.7], [3.5, -3.3, 10.9], [4.5, -3.25, 10.4], [5.25, -2.75, 10.15], [5.6, -2.05, 10.1], [5.45, -1.45, 10.15], [5, -1.25, 10.25]]
const waxed: Comb = ({ side, wide }, q, gone) => {
  const on = clamp((min(wide, 3.4) * 2.9) / 3.4 + gone / 1.02, 0, HANDLE.length - 1.001)
  const [a, b] = [HANDLE[min(floor(on) + 1, HANDLE.length - 1)]!, HANDLE[min(floor(on) + 2, HANDLE.length - 1)]!]
  const f = on % 1
  return [side * (lerp(a[0], b[0], f) - abs(q[0])), lerp(a[1], b[1], f) - q[1], lerp(a[2], b[2], f) - q[2]]
}

/** The scissors: whether a place is within the shape. `lot` is the hair's own, for no edge is quite even. */
type Shape = (q: Vec, lot: number) => boolean
const above = (ragged: number, ...points: [number, number][]): Shape => {
  const least = line(...points)
  return (q, lot) => q[1] > least(abs(q[0])) + ragged * (lot - 0.5)
}
/** The same all round, for one that ends in a point. */
const pointed = (ragged: number, ...points: [number, number][]): Shape => {
  const least = line(...points)
  return (q, lot) => q[1] > least(hypot(q[0], q[1] < -8 ? 0.8 * (q[2] - POINT) : 0)) + ragged * (lot - 0.5)
}
/** Nothing hangs into the mouth: no lower over the lip than so. */
const lip = (over: number): Shape => (q, lot) => !(abs(q[0]) < 3 && q[2] > 9 && q[1] > -5.2 && q[1] < upperLip(q[0]) - over + 0.12 * (lot - 0.5))

interface Style {
  /** How many hairs there are drawn beside what grows: the shorter it is the more of the skin they have to cover. */
  dense: number
  /** How thick one hair is, where the length of them does not have them look so. */
  fine?: number
  where?: (p: Place) => number
  /** Centimetres, on the lip and elsewhere. */
  long: (p: Place) => number
  /** How far off the skin the outermost of them are. */
  thick: (p: Place) => number
  comb: Comb
  /** How big its locks are, how much of one each is, and how many hairs have one between them. */
  locks?: [size: number, much: number, each?: number]
  /** It waves: so much, one wave in so many centimetres. */
  wave?: [much: number, pitch: number]
  /** Degrees off the skin where it leaves it. */
  rise: number
  /** How many centimetres from the root the light is all there. */
  dark: number
  /** How dark the skin under it is. */
  shade: number
  uneven?: number
  /** In how many centimetres the comb has it. */
  settle?: number
  within?: Shape[]
  /** So long that it hangs, and nobody sees through it. */
  hangs?: boolean
}

const all = () => 1
const by = (on: (p: Place) => number, lipped?: number) => (p: Place) => (lipped !== undefined && ofLip(p) ? lipped : on(p))
const round = (...points: [number, number][]) => {
  const at = line(...points)
  return (p: Place) => at(p.round)
}
const wide = (...points: [number, number][]) => {
  const at = line(...points)
  return (p: Place) => at(p.wide)
}
/** Before the ear every beard is short: it meets the hair there. */
const joined = (on: (p: Place) => number) => (p: Place) => on(p) * (1 - 0.8 * smoothstep(p.y, -2.6, 0.6))
const moustache = (to: number, soft: number) => (p: Place) => (ofLip(p) ? edge(to - p.wide, soft) : 0)

const TUFT = line([-9.6, 1.2], [-8.5, 1.9], [-7, 2.1], [-6, 1.5], [-5.6, 0.75], [-4.7, 0.6])
const [ANCHOR, ANCHOR_HALF] = [line([0, -8.2], [12, -8], [25, -7.7], [38, -6.9], [46, -6.2]), line([0, 1.9], [12, 1.5], [25, 0.95], [38, 0.7], [46, 0.05])]
const [STRAP, STRAP_HALF] = [line([0, -8.7], [12, -8.5], [25, -7.9], [40, -7.1], [55, -6.4], [70, -5.6], [82, -4.8]), line([0, 0.75], [30, 0.6], [70, 0.55], [80, 0.6])]
const CHOPS = line([20, -4.2], [26, -6.6], [34, -7.8], [50, -8], [70, -7.4], [85, -6.6], [100, -5])
const BARS = line([-9.5, 3.3], [-6.5, 3.55], [-3.4, 3.6])
const ROOF = line([0, -3.05], [1, -3.12], [2, -3.3], [3, -3.75], [3.7, -4.2], [4.2, -4])

const STYLES: Record<Beard, Style> = {
  stubble: { dense: 1.25, long: () => 0.09, thick: () => 0.06, comb: down(), rise: 38, dark: 0.1, shade: 0.3 },
  heavy: { dense: 2.3, fine: 0.0098, long: () => 0.38, thick: () => 0.22, comb: down(0.3), locks: [0.3, 0.15], rise: 35, dark: 0.3, shade: 0.42 },
  boxed: {
    dense: 2.1,
    fine: 0.011,
    where: (p) => max(edge(CHEEK(p.round) - 0.35 - p.y, 0.08), moustache(3.55, 0.1)(p)) * edge(p.y - JAW(p.round) + 1.35, 0.08),
    long: by(round([20, 1.3], [45, 1], [70, 0.8], [80, 0.55], [95, 0.35]), 0.75),
    thick: round([0, 0.8], [25, 0.75], [60, 0.6], [80, 0.4], [95, 0.2]),
    comb: both(parted(0.6), down(0.35)),
    locks: [0.3, 0.25],
    rise: 35,
    dark: 0.55,
    shade: 0.5,
    within: [lip(0), above(0.3, [0, -10.4], [1.5, -10.2], [3, -9.7], [4.5, -8.8], [6, -7.4], [7.4, -5.4], [9, -2])],
  },
  full: {
    dense: 1.6,
    long: by(round([0, 3], [25, 2.8], [50, 2.2], [75, 1.4], [95, 0.6]), 1.2),
    thick: round([0, 1.6], [25, 1.5], [60, 1.2], [80, 0.7], [95, 0.25]),
    comb: both(parted(0.7, 0.2), down(0.45)),
    locks: [0.45, 0.4],
    wave: [0.07, 1.5],
    rise: 40,
    dark: 0.9,
    shade: 0.55,
    within: [lip(0.1), above(0.6, [0, -12], [1.5, -11.8], [3, -11.2], [4.5, -10.2], [6, -8.7], [7.3, -6.7], [8.3, -4], [9.4, 0])],
  },
  ducktail: {
    dense: 1.25,
    long: by(round([0, 8.5], [20, 8], [38, 4], [60, 1.3], [80, 0.7], [95, 0.4]), 1.3),
    thick: round([0, 1.6], [25, 1.4], [60, 0.8], [80, 0.45], [95, 0.2]),
    comb: both(parted(0.8), down(0.02, 0.1, 0.42)),
    locks: [0.7, 0.5],
    wave: [0.05, 2.2],
    rise: 32,
    dark: 1.1,
    shade: 0.55,
    within: [lip(0.1), pointed(0.3, [0, -15.6], [0.5, -15], [1.6, -13.2], [3, -11.4], [4.4, -9.8], [6, -8], [7.3, -6], [9, -2])],
    hangs: true,
  },
  garibaldi: {
    dense: 1,
    long: by(joined(round([0, 11], [25, 11], [50, 10], [70, 7], [80, 2.2], [95, 0.8])), 2.4),
    thick: round([0, 3.4], [25, 3.2], [60, 2], [78, 0.9], [95, 0.2]),
    comb: both(parted(1, 0.25), down(0.36, 0.05)),
    locks: [0.8, 0.5],
    wave: [0.2, 1.9],
    rise: 45,
    dark: 1.7,
    shade: 0.6,
    within: [lip(0.45), above(1.2, [0, -17], [2, -16.7], [4, -15.7], [6, -13.8], [7.4, -11.4], [8.3, -8.6], [8.7, -6], [8.8, -3])],
    hangs: true,
  },
  natural: {
    dense: 1,
    long: by(joined(round([0, 13], [25, 12.5], [50, 10], [70, 5], [80, 2], [95, 0.8])), 2.6),
    thick: round([0, 2.6], [25, 2.4], [60, 1.5], [78, 0.8], [95, 0.2]),
    comb: both(parted(1, 0.2), down(0.16, 0.03, 0.05)),
    locks: [0.9, 0.62, 28],
    wave: [0.24, 3.4],
    rise: 40,
    dark: 1.6,
    shade: 0.6,
    uneven: 0.55,
    within: [lip(0.4), above(2.4, [0, -18.4], [1.5, -18.2], [3.2, -17.2], [4.6, -15.2], [5.8, -12.6], [6.9, -9.6], [7.9, -6.4], [8.6, -3])],
    hangs: true,
  },
  circle: {
    dense: 1.67,
    where: (p) => (p.z > 6.5 ? edge(3.75 - hypot(p.wide, (p.y + 5.6) * (p.y > -5.6 ? 0.9 : 0.93)), 0.08) : 0),
    long: by(() => 0.95, 0.7),
    thick: () => 0.6,
    comb: both(parted(0.8), down(0.3, 0, 0.05)),
    locks: [0.3, 0.25],
    rise: 33,
    dark: 0.5,
    shade: 0.5,
    within: [lip(0), above(0.12, [0, -10], [1.8, -9.8], [3.2, -8.8], [4, -7.5], [4.2, -2])],
  },
  vandyke: {
    dense: 1.43,
    where: (p) => (p.z > 6.5 ? max(p.y < -4.6 ? edge(TUFT(p.y) - p.wide, 0.1) : 0, moustache(3.3, 0.1)(p)) : 0),
    long: (p) => (ofLip(p) ? wide([0, 1.6], [1, 2.4], [3.3, 2])(p) : p.y > -5.8 ? 1.2 : 5.5),
    thick: by(() => 1, 0.45),
    comb: both(upturned, down(0, 0.12, 0.55)),
    locks: [1, 0.65],
    rise: 30,
    dark: 0.8,
    shade: 0.5,
    within: [lip(0), pointed(0.2, [0, -13.4], [0.4, -12.8], [1.2, -11.2], [1.9, -9.8], [2.4, -8], [2.6, -6], [2.8, -3.9])],
  },
  anchor: {
    dense: 1.67,
    where: (p) => {
      if (p.z < 5) return 0
      const over = p.y - upperLip(p.x)
      const line = ofLip(p) ? edge(3 - p.wide, 0.12) * edge(over, 0.05) * edge(0.75 - over, 0.08) * edge(p.wide - 0.12, 0.08) : 0
      const stem = p.y < -4.6 && p.y > -7.2 ? edge(0.5 - p.wide, 0.08) : 0
      const strip = p.round < 46 && p.y < -5.5 ? edge(ANCHOR_HALF(p.round) - abs(p.y - ANCHOR(p.round)), 0.08) : 0
      return max(line, stem, strip)
    },
    long: by(wide([0, 1.9], [1.2, 1.2], [2.5, 0.6]), 0.5),
    thick: wide([0, 0.8], [1.2, 0.6], [3, 0.35]),
    comb: both(parted(1), down(0.15, 0, 0.3)),
    locks: [0.3, 0.25],
    rise: 30,
    dark: 0.45,
    shade: 0.5,
    within: [lip(0), above(0.1, [0, -10.9], [0.5, -10.4], [1.5, -9.9], [3, -9.3], [5, -7.6], [9, -2])],
  },
  strap: {
    dense: 2.1,
    fine: 0.011,
    where: (p) => max(p.round < 84 ? edge(STRAP_HALF(p.round) - abs(p.y - STRAP(p.round)), 0.07) : 0, p.round >= 79.5 ? edge(p.y + 5.4, 0.2) : 0),
    long: () => 0.5,
    thick: () => 0.35,
    comb: down(0.2),
    locks: [0.3, 0.15],
    rise: 30,
    dark: 0.35,
    shade: 0.55,
  },
  chops: {
    dense: 1.7,
    where: (p) => (ofLip(p) ? 1 : edge(p.wide - 3.15, 0.12) * edge(p.y - CHOPS(p.round), 0.12)),
    long: by(joined(round([20, 2.2], [35, 3.2], [60, 3.4], [80, 2.4], [95, 1])), 1.7),
    thick: by(round([20, 1], [35, 1.5], [60, 1.5], [78, 0.7], [95, 0.2]), 0.7),
    comb: both(parted(1.15), ({ side }, q) => {
      const [ox, oz] = outward(q)
      return [ox * 0.45 + side * 0.25, -0.9, oz * 0.45]
    }),
    locks: [0.5, 0.45],
    wave: [0.08, 1.7],
    rise: 40,
    dark: 0.9,
    shade: 0.5,
    within: [lip(0.1), (q) => abs(q[0]) >= 3 || q[1] >= -3.9, above(0.3, [2.9, -3.9], [3.05, -8], [4.5, -9.4], [6.2, -9.2], [7.8, -7.6], [9.2, -4.5])],
  },
  chevron: { dense: 1.43, where: moustache(3.45, 0.1), long: wide([0, 1.5], [2, 1.7], [3.4, 1.4]), thick: () => 0.75, comb: parted(0.65, 0.15), locks: [0.35, 0.3], rise: 35, dark: 0.7, shade: 0.5, within: [(q, lot) => q[1] > ROOF(abs(q[0])) + 0.12 * (lot - 0.5)] },
  pencil: {
    dense: 2,
    where: (p) => moustache(3.1, 0.12)(p) * edge(p.wide - 0.16, 0.05) * edge(upperLip(p.x) + 0.42 - p.y, 0.04),
    long: () => 0.3,
    thick: () => 0.14,
    comb: parted(1.6),
    locks: [0.3, 0.1],
    rise: 20,
    dark: 0.15,
    shade: 0.2,
    within: [lip(-0.03)],
  },
  handlebar: { dense: 1.25, where: moustache(3.4, 0.1), long: wide([0, 2.2], [0.8, 5.2], [2, 6.2], [3.4, 5.4]), thick: () => 0.8, comb: waxed, locks: [1.6, 0.8, 50], rise: 28, dark: 0.7, shade: 0.5, uneven: 0.2, settle: 0.25 },
  walrus: {
    dense: 1.67,
    where: moustache(3.6, 0.1),
    long: wide([0, 2.7], [2, 3.4], [3.6, 3.6]),
    thick: () => 1.25,
    comb: parted(0.62, 0.22),
    locks: [0.5, 0.5],
    rise: 45,
    dark: 1,
    shade: 0.5,
    within: [above(0.4, [0, -4], [1.5, -4.15], [2.8, -4.6], [3.6, -5.6], [4.4, -5.8], [5.2, -4.8])],
  },
  horseshoe: {
    dense: 1.67,
    where: (p) => (p.z > 5 ? max(ofLip(p) ? 1 : 0, p.y < -2.9 ? edge(0.72 - abs(p.wide - BARS(p.y)), 0.08) * edge(p.y + 9.2, 0.1) : 0) : 0),
    long: by(() => 1.1, 1.3),
    thick: () => 0.65,
    comb: both(parted(0.8), down(0.2)),
    locks: [0.35, 0.35],
    rise: 33,
    dark: 0.6,
    shade: 0.5,
    within: [lip(0.05), above(0.15, [0, -3.6], [2.6, -3.6], [2.75, -9.9], [4.5, -9.9], [6, -6])],
  },
}

/** Two degrees by a quarter of a centimetre, from so low. */
const [COLUMNS, ROWS, LOW] = [111, 79, -14.5]

/** The skin round the neck and the jaw: how far out of the middle it is each way at each height, without the ears. */
class Jaw {
  private far = new Float32Array(COLUMNS * ROWS)

  constructor(rest: Float32Array, index: Uint16Array) {
    const { far } = this
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t]! * 3, index[t + 1]! * 3, index[t + 2]! * 3]
      // Its corners are farther from each other than the cells are.
      for (let i = 0; i <= 5; i++) {
        for (let j = 0; j <= 5 - i; j++) {
          const [p, q] = [i / 5, j / 5]
          const [x, y, z] = [0, 1, 2].map((k) => rest[a + k]! * (1 - p - q) + rest[b + k]! * p + rest[c + k]! * q) as Vec
          const ear = y > -3.3 ? (y < -1.8 ? 2.5 : 1.95) : 0.5
          if (abs(x) > 6.4 && z < ear - 0.05 && y > -3.4) continue
          const [u, v] = [Math.round(degrees(atan2(x, z - AXIS)) / 2) + 55, Math.round((y - LOW) / 0.25)]
          if (u >= 0 && v >= 0 && u < COLUMNS && v < ROWS) far[v * COLUMNS + u] = max(far[v * COLUMNS + u]!, hypot(x, z - AXIS))
        }
      }
    }
    // Where nothing was measured it is as beside it.
    for (let pass = 0; pass < 40; pass++) {
      const was = far.slice()
      for (let i = 0; i < far.length; i++) {
        if (was[i]) continue
        const u = i % COLUMNS
        const beside = [u ? was[i - 1]! : 0, u < COLUMNS - 1 ? was[i + 1]! : 0, was[i - COLUMNS] ?? 0, was[i + COLUMNS] ?? 0].filter(Boolean)
        if (beside.length) far[i] = beside.reduce((sum, v) => sum + v, 0) / beside.length
      }
    }
  }

  /** `around` in degrees to either side. */
  reach(around: number, y: number): number {
    const { far } = this
    const u = clamp(around / 2 + 55, 0, COLUMNS - 1.001)
    const v = clamp((y - LOW) / 0.25, 0, ROWS - 1.001)
    const [i, j] = [floor(u), floor(v)]
    const o = j * COLUMNS + i
    return lerp(lerp(far[o]!, far[o + 1]!, u - i), lerp(far[o + COLUMNS]!, far[o + COLUMNS + 1]!, u - i), v - j)
  }
}
let measured: { of: Float32Array; jaw: Jaw; index: Uint16Array } | null = null

/** What is under a mask lies flat against the skin, and beyond its edges less and less so. */
const FLAT = 0.08

export interface Bearded extends Styled {
  /** Where each strand stands: three corners of the skin, and how much of it is at each. */
  on: { corners: Uint16Array; shares: Float32Array }
}

/** The beard that way, `share` of the strands there would be; `masked`, what of it a mask covers; and `hair` is what it meets before the ears. */
export function groomBeard(name: Beard, head: Head, share = 1, masked: Covered | null = null, hair: Cut = 'own'): Bearded {
  const least = sideburn(hair)
  const { rest, normals, shoulders } = head
  if (measured?.of !== rest) {
    // Of all the head only what is round the jaw: a tenth of it.
    const index = head.index.filter((_, i) => {
      const o = head.index[i - (i % 3)]! * 3
      return rest[o + 1]! < 5.4 && rest[o + 2]! > -2
    })
    measured = { of: rest, index, jaw: new Jaw(rest, index) }
  }
  const { jaw, index } = measured
  const style = STYLES[name]
  const { dense, where = all, long, thick, comb, locks, wave, rise, dark, uneven = 0.25, settle = 0.7, within = [], hangs, fine } = style
  const short = name === 'stubble'
  const [children, knots] = short ? [1, 2] : hangs ? [4, 14] : [3, long(place(0, -7, 11)) < 1 && long(place(0, -2, 12)) < 1 ? 6 : 12]
  const outer = (x: number, z: number) => degrees(atan2(x, z - AXIS))
  const many = (x: number, y: number, z: number, corners: Vec, by: Vec) => {
    const p = place(x, y, z)
    // Not on the ears, nor in the nose and the mouth.
    if (z < (y > -3.3 ? (y < -1.8 ? 2.5 : 1.95) : 0.6) || (abs(x) < 3.03 && z > 8 && y < upperLip(x) + 0.08 && y > lowerLip(x) - 0.08)) return 0
    if (y > -6 && hypot(x, z - AXIS) < jaw.reach(outer(x, z), y) - 0.45) return 0
    const angle = atan2(x, z - AXIS)
    const facing = [0, 2].map((k) => corners.reduce((sum, i, n) => sum + normals[i * 3 + k]! * by[n]!, 0))
    if (facing[0]! * sin(angle) + facing[1]! * cos(angle) < 0) return 0
    return grows(p) * where(p) * lerp(1, least, smoothstep(y, -1, 2.5))
  }
  const most = (90 * dense * share) / children
  const { count, at: from, out, corners, shares } = strew(rest, index, normals, (...at) => (many(...at) * dense * share) / children, most)

  const row = knots * 3
  const at = new Float32Array(count * row)
  const places: Place[] = []
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [from[i * 3]!, from[i * 3 + 1]!, from[i * 3 + 2]!]
    const n: Vec = [out[i * 3]!, out[i * 3 + 1]!, out[i * 3 + 2]!]
    const p = place(x, y, z)
    places.push(p)
    const [lot, layer] = [own(i, 81), own(i, 83)]
    const length = long(p) * (1 + (lot - 0.5) * uneven) * lerp(1, max(0.2, least), smoothstep(y, -1, 2.5))
    const high = thick(p)
    const step = length / (knots - 1)
    const angle = radians(rise + (own(i, 82) - 0.5) * 20)
    const [gx, gy, gz] = grain(p, n)
    let [dx, dy, dz] = [gx * cos(angle) + n[0] * sin(angle), gy * cos(angle) + n[1] * sin(angle), gz * cos(angle) + n[2] * sin(angle)]
    const q: Vec = [x, y, z]
    at.set(q, i * row)
    let farthest = 0
    for (let k = 1; k < knots; k++) {
      const gone = step * k
      const held = 0.55 * (1 - exp(-gone / settle))
      const way = comb(p, q, gone)
      const size = hypot(...way) || 1
      dx = lerp(dx, way[0] / size, held)
      dy = lerp(dy, way[1] / size, held)
      dz = lerp(dz, way[2] / size, held)
      const long = hypot(dx, dy, dz) || 1
      dx /= long
      dy /= long
      dz /= long
      q[0] += dx * step
      q[1] += dy * step
      q[2] += dz * step
      const far = hypot(q[0], q[2] - AXIS) || 1
      const skin = q[1] > -11.2 ? jaw.reach(outer(q[0], q[2]), q[1]) : 0
      farthest = max(farthest, skin)
      const nearest = skin + 0.8 * min(gone * 0.45, 0.05 + layer * high)
      // No farther out than the style is thick, over the farthest the skin has been on the way: or it would go in again under the jaw.
      let most = gone > 0.5 ? farthest + max(0.12, high * (0.35 + 0.65 * layer)) : Infinity
      const free = masked && q[2] > 0 ? min(1, beyond(masked, q[0], q[1]) / 1.6) : 1
      if (free < 1) most = min(most, (skin || farthest) + FLAT + 0.9 * free)
      const to = max(far, nearest)
      const is = to > most ? lerp(to, most, free < 1 ? 1 : 0.7) : to
      q[0] *= is / far
      q[2] = AXIS + ((q[2] - AXIS) * is) / far
      if (shoulders && q[1] < -8) clearOf(shoulders, q, 0.35)
      at.set(q, i * row + k * 3)
    }
  }

  if (locks) {
    const [size, much, each = 17] = locks
    const middles = Array.from({ length: Math.ceil((count * children) / each) }, (_, n) => (n * 7919) % count)
    const near = new Near(from, 3, size * 1.5, middles)
    const was = at.slice()
    for (let i = 0; i < count; i++) {
      const o = i * row
      const lock = near.to(from[i * 3]!, from[i * 3 + 1]!, from[i * 3 + 2]!) * row
      // The two halves of a moustache are never one lock.
      if (lock < 0 || lock === o || (ofLip(places[i]!) && was[lock]! * was[o]! < 0)) continue
      for (let k = 1; k < knots; k++) {
        const t = k / (knots - 1)
        const pull = much * (0.6 + 0.4 * own(i, 84)) * t ** 1.3
        for (let c = 0; c < 3; c++) at[o + k * 3 + c] = lerp(was[o + k * 3 + c]!, was[lock + k * 3 + c]! + (was[o + c]! - was[lock + c]!) * (1 - 0.75 * t), pull)
      }
    }
  }
  /** So much of it is free of a mask there. */
  const open = (i: number, t: number) => {
    const o = (i * knots + Math.round(t * (knots - 1))) * 3
    return masked && at[o + 2]! > 0 ? min(1, beyond(masked, at[o]!, at[o + 1]!) / 1.6) : 1
  }
  if (wave) curl(at, knots, (t, i) => wave[0] * min(1, t * long(places[i]!)) * (0.6 + 0.8 * own(i, 84)) * open(i, t), wave[1], 0.7, 1)

  // The scissors: each is cut where it first leaves the shape.
  const uncut = new Float32Array(row)
  for (let i = 0; i < count && within.length; i++) {
    uncut.set(at.subarray(i * row, i * row + row))
    let k = 1
    while (k < knots && within.every((shape) => shape([uncut[k * 3]!, uncut[k * 3 + 1]!, uncut[k * 3 + 2]!], own(i, 81)))) k++
    if (k === knots) continue
    const left = max(0.3, k - 0.5)
    for (let j = 1; j < knots; j++) {
      const s = (j / (knots - 1)) * left
      const a = min(knots - 2, floor(s))
      for (let c = 0; c < 3; c++) at[i * row + j * 3 + c] = lerp(uncut[a * 3 + c]!, uncut[a * 3 + 3 + c]!, s - a)
    }
  }

  let deep: Float32Array<ArrayBuffer>
  let shut: Float32Array<ArrayBuffer> | undefined
  if (hangs) {
    ;({ deep, shut } = bury(at, knots, ((name === 'ducktail' ? 520 : 240) / children) * share, head))
    for (let i = 0; i < deep.length; i++) deep[i] = max(deep[i]!, 0.29 * (1 - smoothstep((i % knots) / knots, 0, 0.3)))
  } else {
    deep = new Float32Array(count * knots)
    for (let i = 0; i < count; i++) {
      const layer = own(i, 83)
      let gone = 0
      for (let k = 0; k < knots; k++) {
        const o = i * row + k * 3
        if (k) gone += hypot(at[o]! - at[o - 3]!, at[o + 1]! - at[o - 2]!, at[o + 2]! - at[o - 1]!)
        deep[i * knots + k] = (1 - min(1, (0.42 + 0.58 * smoothstep(gone, 0, dark)) * (0.7 + 0.45 * layer))) / 0.84
      }
    }
  }

  // The skin is darker for it, from a little inside its edge.
  const scalp = new Uint8Array(rest.length / 3)
  for (const i of new Set(index)) {
    const p = place(rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!)
    if (p.z > 0.6 && !(p.wide < 3.2 && p.z > 8 && p.y < upperLip(p.x) + 0.2 && p.y > lowerLip(p.x) - 0.2)) scalp[i] = 255 * style.shade * min(1, (grows(p) * where(p)) / 55)
  }
  const ribbons = short ? { children, bends: 2, width: 0.011, spread: 0, uneven: 0.2 } : hangs ? { children, bends: knots - 1, spread: 0.12, gather: 0.8, stray: 0.05, uneven: 0.12, solid: true, sheen: 0.0025 } : { children, bends: min(8, knots - 1), spread: 0.06, uneven: 0.1, ...(fine && { width: fine }) }
  return { groom: { knots, at, deep, shut }, ribbons, scalp, shade: 1, on: { corners, shares } }
}
