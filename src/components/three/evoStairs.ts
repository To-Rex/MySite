import { CanvasTexture, Group, LinearMipmapLinearFilter, Mesh, SRGBColorSpace, ShaderMaterial, Vector3, Color, type BufferGeometry } from 'three'
import { AIR_PARS, type Air } from './evoAir'
import { DOORS, HOME, ROOM, SCREEN, SEAT, STAIRS, doorsAt, floorAt } from './evoHome'
import { hash2 } from './evoLand'
import { BUMP, LIN } from './evoMaterials'
import { LIGHT_PARS } from './evoTashkent'
import { Pile } from './evoTown'
import type { Beat, Part } from './evoWalk'

/**
 * The inside of the building the walk ends in: the entrance on the street, the
 * stairwell up to the third floor, and the shell of the room the screen is in.
 *
 * A stairwell of the kind most of Tashkent lives off: oil paint to shoulder
 * height and whitewash above it, worn terrazzo, a steel rail with a plastic
 * grip, letter boxes by the door, the number of each floor stencilled on the
 * wall, and no two neighbours' doors alike.
 *
 * It takes none of three's lights. There is a lamp on every landing, one in
 * the room and the street outside, and where they are never changes, so what
 * each of them throws on a surface is worked out in the shader — which also
 * means no program has to be built a second time because a lamp came on. What
 * stands in the room is `evoStudio.ts`'s, and is lit by a real one.
 */

type Tint = readonly [number, number, number]
type Point = readonly [number, number, number]

const hex = (value: number): Tint => [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255]

/** What a surface is made of: the shader draws each its own way. */
export const OF = {
  lime: 0,
  paint: 1,
  terrazzo: 2,
  steel: 3,
  grip: 4,
  padded: 5,
  board: 6,
  lamp: 7,
  tile: 8,
  paper: 9,
  parquet: 10,
  label: 11,
  concrete: 12,
  cloth: 13,
  leaf: 14,
  suzani: 15,
  rug: 16,
} as const

/** Which part of the place a surface is in, and so what lights it. */
const ZONE = { stairs: 0, room: 1, street: 2 } as const

/** The sides of a surface that meet another in a corner, where less light gets. */
const FOOT = 1
const HEAD = 2
const LEFT = 4
const RIGHT = 8
const ALL = 15

/** A surface to put things on: along it, up it and out from it, in metres. */
interface Plane {
  at(u: number, v: number, t: number): Point
}

/**
 * The town's pile of surfaces, and what a room needs besides: each surface
 * knows its own size and which of its edges are corners.
 */
export class Rooms extends Pile {
  private zone: number = ZONE.stairs

  enter(zone: number): void {
    this.zone = zone
    this.rising(0, 0, 0, zone)
  }

  /** Four corners, anticlockwise from the front; the first two are its foot. */
  face(a: Point, b: Point, c: Point, d: Point, of: number, tint: Tint, seed = 0, corners = 0): void {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
    const ad = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const
    const wide = Math.hypot(...ab) || 1
    const lean = (ab[0] * ad[0] + ab[1] * ad[1] + ab[2] * ad[2]) / wide
    this.rising(wide, Math.sqrt(Math.max(0, ad[0] ** 2 + ad[1] ** 2 + ad[2] ** 2 - lean * lean)), corners, this.zone)
    const first = this.made.length
    this.quad(a, b, c, d, of, tint, seed)
    // Up it is from its own foot here, not from the ground.
    if (Math.abs(this.normal[this.normal.length - 2]!) < 0.1) for (let k = 0; k < 4; k++) this.made[first + k * 4 + 2]! -= a[1]
    this.rising(0, 0, 0, this.zone)
  }

  /** An upright wall along a line of the plan; it faces the left of that line, with +x right and +z down. */
  wall(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, of: number, tint: Tint, seed = 0, corners = 0): void {
    this.face([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], of, tint, seed, corners)
  }

  /** The same, with openings in it: from where to where along it, and from what height to what. */
  pierced(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, holes: readonly (readonly [from: number, to: number, low: number, high: number])[], of: number, tint: Tint, corners = 0): void {
    const long = Math.hypot(x1 - x0, z1 - z0)
    const piece = (from: number, to: number, low: number, high: number) => {
      if (to - from < 1e-4 || high - low < 1e-4) return
      const edges = (low === y0 ? corners & FOOT : 0) | (high === y1 ? corners & HEAD : 0) | (from === 0 ? corners & LEFT : 0) | (to === long ? corners & RIGHT : 0)
      const at = (u: number): readonly [number, number] => [x0 + ((x1 - x0) * u) / long, z0 + ((z1 - z0) * u) / long]
      this.wall(...at(from), ...at(to), low, high, of, tint, 0, edges)
    }
    let u = 0
    for (const [from, to, low, high] of holes) {
      piece(u, from, y0, y1)
      piece(from, to, y0, low)
      piece(from, to, high, y1)
      u = to
    }
    piece(u, long, y0, y1)
  }

  /** A level surface: a floor, or a ceiling. */
  level(x0: number, z0: number, x1: number, z1: number, y: number, up: boolean, of: number, tint: Tint, seed = 0, corners = 0): void {
    if (up) this.face([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], of, tint, seed, corners)
    else this.face([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], of, tint, seed, corners)
  }

  /** A wall's face to hang things on: `out` is which way it faces, the origin where 0, 0, 0 is. */
  plane(x: number, y: number, z: number, out: readonly [x: number, z: number]): Plane {
    const [ox, oz] = out
    return { at: (u, v, t) => [x + oz * u + ox * t, y + v, z - ox * u + oz * t] }
  }

  /** A board on a plane, standing out from `t0` to `t1`. */
  slab(on: Plane, u0: number, v0: number, u1: number, v1: number, t0: number, t1: number, of: number, tint: Tint, seed = 0): void {
    const p = on.at
    this.face(p(u0, v0, t1), p(u1, v0, t1), p(u1, v1, t1), p(u0, v1, t1), of, tint, seed)
    this.face(p(u1, v0, t1), p(u1, v0, t0), p(u1, v1, t0), p(u1, v1, t1), of, tint, seed)
    this.face(p(u0, v0, t0), p(u0, v0, t1), p(u0, v1, t1), p(u0, v1, t0), of, tint, seed)
    this.face(p(u0, v1, t1), p(u1, v1, t1), p(u1, v1, t0), p(u0, v1, t0), of, tint, seed)
    this.face(p(u0, v0, t0), p(u1, v0, t0), p(u1, v0, t1), p(u0, v0, t1), of, tint, seed)
  }

  /** Just the front of one: paper on a wall. */
  sheet(on: Plane, u0: number, v0: number, u1: number, v1: number, t: number, of: number, tint: Tint, seed = 0): void {
    this.face(on.at(u0, v0, t), on.at(u1, v0, t), on.at(u1, v1, t), on.at(u0, v1, t), of, tint, seed)
  }

  /** Something turned: from one radius and height to another, round an upright line. */
  round(x: number, z: number, y0: number, y1: number, r0: number, r1: number, of: number, tint: Tint, sides = 10): void {
    for (let i = 0; i < sides; i++) {
      const a = (-i / sides) * Math.PI * 2
      const b = (-(i + 1) / sides) * Math.PI * 2
      this.face([x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0], [x + Math.cos(b) * r0, y0, z + Math.sin(b) * r0], [x + Math.cos(b) * r1, y1, z + Math.sin(b) * r1], [x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1], of, tint)
    }
  }
}

// ------------------------------------------------------------------- colours

const LIME = hex(0xe8e3d6)
const OIL = hex(0x5f8f8c)
const STONE = hex(0x9c978c)
const IRON = hex(0x3a4246)
const GRIP = hex(0x4c2416)
const WHITE = hex(0xe9e8e3)
const BROWN = hex(0x4a2c1c)
const RED_BROWN = hex(0x5a2320)
const GREY = hex(0x9aa0a2)
const BLUE = hex(0x3f5f86)
const YELLOW = hex(0xd8a92c)
const CLAY = hex(0xa5583a)
const LEAF = hex(0x3f6b34)
const PAPER = hex(0xd9cdb6)
const OAK = hex(0xa9763f)
const CREAM = hex(0xe9dfc8)

// -------------------------------------------------------------------- labels

/** The little pictures there are, and where in the one canvas each is: eight to a row. */
const LABEL = { floor: 0, plate: 4, notice: 16, timetable: 17, drawing: 18, entrance: 20 } as const
const LABELS = { columns: 8, rows: 4, cell: 128 } as const

/** Numbers on doors and walls, and what people pin up in an entrance: nobody's name and nobody's telephone. */
function drawLabels(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  const { columns, rows, cell } = LABELS
  canvas.width = columns * cell
  canvas.height = rows * cell
  const g = canvas.getContext('2d')
  if (!g) return canvas
  const into = (n: number, draw: () => void) => {
    g.save()
    g.translate((n % columns) * cell, Math.floor(n / columns) * cell)
    draw()
    g.restore()
  }
  const font = (size: number) => `800 ${size}px Manrope, "Manrope Variable", system-ui, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (let n = 0; n < 4; n++) {
    into(LABEL.floor + n, () => {
      g.fillStyle = '#1f3d55'
      g.font = font(124)
      g.fillText(String(n + 1), 64, 70)
      // The bridges of the stencil.
      g.globalCompositeOperation = 'destination-out'
      g.fillRect(0, 62, 128, 6)
    })
  }
  for (let n = 0; n < 12; n++) {
    into(LABEL.plate + n, () => {
      g.fillStyle = '#f4f2ea'
      g.beginPath()
      g.ellipse(64, 64, 60, 44, 0, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = '#26303a'
      g.lineWidth = 4
      g.beginPath()
      g.ellipse(64, 64, 54, 38, 0, 0, Math.PI * 2)
      g.stroke()
      g.fillStyle = '#1b2229'
      g.font = font(58)
      g.fillText(String(n + 1), 64, 68)
    })
  }
  const lines = (from: number, to: number, gap: number, x0 = 16, x1 = 112) => {
    g.fillStyle = 'rgba(40,44,52,0.6)'
    for (let y = from, i = 0; y < to; y += gap, i++) g.fillRect(x0, y, (x1 - x0) * (0.62 + 0.38 * Math.abs(Math.sin(i * 12.9))), 3)
  }
  into(LABEL.notice, () => {
    g.fillStyle = '#f3efe2'
    g.fillRect(6, 4, 116, 120)
    g.fillStyle = '#b0271f'
    g.font = font(26)
    g.fillText('EʼLON', 64, 24)
    lines(44, 92, 9)
    // Strips to tear off, two of them gone.
    g.strokeStyle = 'rgba(40,44,52,0.5)'
    for (let x = 6; x <= 122; x += 14.5) {
      g.beginPath()
      g.moveTo(x, 98)
      g.lineTo(x, 124)
      g.stroke()
    }
    g.clearRect(35, 99, 14, 26)
    g.clearRect(93, 99, 14, 26)
  })
  into(LABEL.timetable, () => {
    g.fillStyle = '#e8edf0'
    g.fillRect(4, 8, 120, 112)
    g.strokeStyle = 'rgba(30,60,110,0.65)'
    g.lineWidth = 2
    for (let i = 0; i <= 5; i++) g.strokeRect(10, 28 + i * 14, 108, 14)
    for (let i = 1; i < 4; i++) g.strokeRect(10, 28, i * 27, 84)
    lines(16, 20, 9, 30, 98)
  })
  into(LABEL.drawing, () => {
    // Somebody small lives here.
    g.lineWidth = 5
    g.lineCap = 'round'
    const stroke = (color: string, points: readonly (readonly [number, number])[]) => {
      g.strokeStyle = color
      g.beginPath()
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.stroke()
    }
    stroke('#b3372c', [[22, 104], [22, 62], [50, 36], [78, 62], [78, 104], [22, 104]])
    stroke('#b3372c', [[42, 104], [42, 80], [58, 80], [58, 104]])
    g.strokeStyle = '#c98b12'
    g.beginPath()
    g.arc(100, 28, 12, 0, Math.PI * 2)
    g.stroke()
    stroke('#2f7a3a', [[6, 106], [30, 108], [64, 105], [98, 109], [122, 106]])
    stroke('#2c4f9a', [[100, 104], [100, 78], [90, 88], [100, 80], [110, 88]])
  })
  into(LABEL.entrance, () => {
    g.fillStyle = '#173d6b'
    g.fillRect(2, 34, 252, 60)
    g.strokeStyle = '#eef2f6'
    g.lineWidth = 3
    g.strokeRect(8, 40, 240, 48)
    g.fillStyle = '#eef2f6'
    g.font = font(36)
    g.fillText('1-YOʻLAK', 128, 66)
  })
  return canvas
}

// --------------------------------------------------------------------- doors

/** A door into somebody's flat, shut: its frame on the wall, its leaf, a lock, a bell and a number. */
function flatDoor(m: Rooms, on: Plane, number: number, style: number): void {
  const half = DOORS.flat.wide / 2
  const high = DOORS.flat.high
  frameOf(m, on, half, high, style === 1 ? WHITE : IRON)
  leafOf(m, on, -half, half, high, 0.004, 0.03, style)
  // A bell beside it, a number over it, and a mat before it.
  m.slab(on, half + 0.16, 1.32, half + 0.22, 1.42, 0, 0.018, OF.steel, WHITE)
  m.sheet(on, -0.075, high + 0.12, 0.075, high + 0.27, 0.012, OF.label, WHITE, LABEL.plate + number - 1)
  const a = on.at(-0.34, 0.012, 0.12)
  const b = on.at(0.34, 0.012, 0.56)
  m.level(Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2]), a[1], true, OF.cloth, style === 1 ? hex(0x5a3a2c) : hex(0x3c4238), 3)
}

function frameOf(m: Rooms, on: Plane, half: number, high: number, tint: Tint): void {
  m.slab(on, -half - 0.08, 0, -half, high + 0.08, 0, 0.045, OF.steel, tint)
  m.slab(on, half, 0, half + 0.08, high + 0.08, 0, 0.045, OF.steel, tint)
  m.slab(on, -half, high, half, high + 0.08, 0, 0.045, OF.steel, tint)
}

/** The leaf of a door: what it is faced with, its handle and its lock. */
function leafOf(m: Rooms, on: Plane, u0: number, u1: number, high: number, t0: number, t1: number, style: number): void {
  const of = style === 1 ? OF.padded : style === 2 ? OF.steel : OF.board
  const tint = style === 1 ? RED_BROWN : style === 2 ? hex(0x46525a) : style === 3 ? hex(0x7a4a26) : BROWN
  m.slab(on, u0 + 0.006, 0.01, u1 - 0.006, high - 0.006, t0, t1, of, tint, style)
  const h = u1 - 0.09
  m.slab(on, h - 0.025, 0.9, h + 0.025, 1.14, t1, t1 + 0.008, OF.steel, hex(0xb9b4a6))
  m.slab(on, h - 0.14, 1.045, h + 0.015, 1.068, t1 + 0.035, t1 + 0.055, OF.steel, hex(0xc9c4b6))
  m.slab(on, h - 0.01, 1.045, h + 0.012, 1.068, t1, t1 + 0.055, OF.steel, hex(0xc9c4b6))
  m.slab(on, (u0 + u1) / 2 - 0.013, 1.5, (u0 + u1) / 2 + 0.013, 1.526, t1, t1 + 0.006, OF.steel, hex(0x8a8577))
}

// ------------------------------------------------------------------- stairs

const PAINTED = 1.5

/** The stairwell, from the street door to the landing over the one the walk gets to. */
function stairwell(m: Rooms): void {
  const S = STAIRS
  const roof = floorAt(4) + 2.6
  m.enter(ZONE.stairs)

  // ---- the four walls, whitewashed to the top --------------------------------
  const { flat, street } = DOORS
  const F3 = floorAt(flat.storey)
  const flatHole = [flat.z - flat.wide / 2 - S.back, flat.z + flat.wide / 2 - S.back, F3, F3 + flat.high] as const
  m.wall(S.x0, S.front, S.x0, S.back, S.hall, roof, OF.lime, LIME, 0, LEFT | RIGHT)
  m.pierced(S.x1, S.back, S.x1, S.front, S.hall, roof, [flatHole], OF.lime, LIME, LEFT | RIGHT)
  m.wall(S.x0, S.back, S.x1, S.back, floorAt(1), roof, OF.lime, LIME, 0, LEFT | RIGHT)
  const panes = [1, 2].map((storey) => floorAt(storey) + 1.45)
  const win = { half: 0.66, sill: 0.95, high: 1.32 }
  // The front wall is one strip of the stair to a storey, each with its window, over the one with the door.
  m.pierced(S.x1, S.front, S.x0, S.front, S.hall, panes[0]!, [[S.x1 - street.x - street.wide / 2, S.x1 - street.x + street.wide / 2, S.hall, S.hall + street.high]], OF.lime, LIME, LEFT | RIGHT)
  panes.forEach((floor, i) => {
    const until = panes[i + 1] ?? roof
    m.pierced(S.x1, S.front, S.x0, S.front, floor, until, [[S.x1 - S.middle - win.half, S.x1 - S.middle + win.half, floor + win.sill, floor + win.sill + win.high]], OF.lime, LIME, LEFT | RIGHT | FOOT)
  })
  m.level(S.x0, S.back, S.x1, S.front, roof, false, OF.lime, LIME, 0, ALL)

  // ---- the hall inside the door ---------------------------------------------
  const foot = S.landing + (S.shortSteps - 1) * S.tread
  const under = S.half - 0.15
  const split = S.middle + 0.1
  m.level(S.x0, under, S.x1, S.front, S.hall, true, OF.tile, STONE, 0, FOOT | LEFT | RIGHT)
  m.level(S.x0, foot, split, under, S.hall, true, OF.tile, STONE, 0, LEFT | RIGHT)
  // Under the first flight: shut off, with the letter boxes on the front of it.
  m.wall(split, under, S.x1, under, S.hall, floorAt(1) + 1.45 - 0.16, OF.lime, LIME, 0, FOOT | RIGHT)
  m.wall(split, under + 0.004, S.x1, under + 0.004, S.hall, S.hall + PAINTED, OF.paint, OIL, 1, FOOT | RIGHT)
  m.face([split, S.hall, S.landing], [split, S.hall, under], [split, floorAt(1) + 1.45 - 0.2, under], [split, floorAt(1), S.landing], OF.paint, OIL, 2, FOOT)
  const boxes = m.plane(split + 0.15, S.hall + 0.95, under, [0, 1])
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const u = col * 0.275
      const v = row * 0.315
      m.slab(boxes, u, v, u + 0.265, v + 0.305, 0, 0.14, OF.steel, BLUE, row * 4 + col + 1)
      m.slab(boxes, u + 0.04, v + 0.23, u + 0.225, v + 0.25, 0.14, 0.146, OF.steel, hex(0x10161c))
      m.sheet(boxes, u + 0.09, v + 0.1, u + 0.175, v + 0.185, 0.1425, OF.label, WHITE, LABEL.plate + (2 - row) * 4 + col)
    }
  }
  const beside = m.plane(S.x0, S.hall, S.half + 0.55, [1, 0])
  m.sheet(beside, -0.1, 1.32, 0.16, 1.6, 0.006, OF.label, WHITE, LABEL.notice)
  m.sheet(beside, -0.46, 1.24, -0.16, 1.54, 0.006, OF.label, WHITE, LABEL.timetable)

  // ---- floors, half floors and what is under them -----------------------------
  const THICK = 0.2
  for (let storey = 1; storey <= 4; storey++) {
    const y = floorAt(storey)
    m.level(S.x0, S.back, S.x1, S.landing, y, true, OF.terrazzo, STONE, storey, HEAD | LEFT | RIGHT)
    m.level(S.x0, S.back, S.x1, S.landing, y - THICK, false, OF.lime, LIME, storey, FOOT | LEFT | RIGHT)
    // Its edge, between one flight and the other.
    m.wall(S.x0, S.landing, S.x1, S.landing, y - THICK, y, OF.paint, OIL, 3)
    if (storey === 4) break
    const half = y + STAIRS.rise * 9
    m.level(S.x0, S.half, S.x1, S.front, half, true, OF.terrazzo, STONE, storey + 5, FOOT | LEFT | RIGHT)
    m.level(S.x0, S.half, S.x1, S.front, half - THICK, false, OF.lime, LIME, storey + 5, HEAD | LEFT | RIGHT)
    m.wall(S.x1, S.half, S.x0, S.half, half - THICK, half, OF.paint, OIL, 3)
  }

  // ---- the flights -----------------------------------------------------------
  const flight = (from: number, to: number, y0: number, steps: number, z0: number, way: 1 | -1, thick: number) => {
    const rise = steps === S.steps ? S.rise : (floorAt(1) - S.hall) / S.shortSteps
    // Which way the wall side and the well side lie: `from` is at the wall.
    const lo = Math.min(from, to)
    const hi = Math.max(from, to)
    for (let n = 0; n < steps; n++) {
      const z = z0 + way * n * S.tread
      const y = y0 + n * rise
      const seed = (z0 * 7 + y * 3 + n) % 17
      // The riser, and the tread behind it — the last riser's tread is the landing.
      if (way < 0) m.wall(lo, z, hi, z, y, y + rise, OF.terrazzo, STONE, 30 + seed, FOOT)
      else m.wall(hi, z, lo, z, y, y + rise, OF.terrazzo, STONE, 30 + seed, FOOT)
      if (n === steps - 1) continue
      const next = z + way * S.tread
      const top = y + rise
      if (way < 0) m.face([lo, top, z], [hi, top, z], [hi, top, next], [lo, top, next], OF.terrazzo, STONE, seed, HEAD)
      else m.face([hi, top, z], [lo, top, z], [lo, top, next], [hi, top, next], OF.terrazzo, STONE, seed, HEAD)
      // The end of the step, over the well.
      const low = (k: number) => y0 + (k + 1) * rise - thick
      const here: readonly [Point, Point] = [[to, low(n), z], [to, top, z]]
      const there: readonly [Point, Point] = [[to, low(n + 1), next], [to, top, next]]
      // Seen from +x it runs towards -z, and from the other side the other way.
      const [a, b] = to > from === way < 0 ? [here, there] : [there, here]
      m.face(a[0], b[0], b[1], a[1], OF.paint, OIL, 4)
    }
    const until = z0 + way * (steps - 1) * S.tread
    const yEnd = y0 + (steps - 1) * rise
    // What is seen of it from below.
    const start = (x: number): Point => [x, y0 + rise - thick, z0]
    const end = (x: number): Point => [x, yEnd + rise - thick, until]
    if (way < 0) m.face(end(lo), end(hi), start(hi), start(lo), OF.lime, LIME, 7, LEFT | RIGHT)
    else m.face(start(lo), start(hi), end(hi), end(lo), OF.lime, LIME, 7, LEFT | RIGHT)
  }

  /** Oil paint up the wall beside a flight, at the slope of it. */
  const painted = (x: number, z0: number, y0: number, z1: number, y1: number) => {
    const out = x < S.middle ? 0.004 : -0.004
    const at = (z: number, y: number): Point => [x + out, y, z]
    const along = x < S.middle ? z0 > z1 : z0 < z1
    const [za, ya, zb, yb] = along ? [z0, y0, z1, y1] : [z1, y1, z0, y0]
    // Down behind the steps, where there is a slope.
    const low = ya === yb ? 0 : 0.17
    m.face(at(za, ya - low), at(zb, yb - low), at(zb, yb + PAINTED), at(za, ya + PAINTED), OF.paint, OIL, 1, low ? 0 : FOOT)
  }
  const railing = (x: number, z0: number, y0: number, z1: number, y1: number, steps: number) => {
    const high = 0.92
    const count = (steps - 1) * 2
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const z = z0 + (z1 - z0) * t
      const y = y0 + (y1 - y0) * t
      m.bar([x, y - 0.12, z], [x, y + high, z], 0.016, OF.steel, IRON)
    }
    m.bar([x, y0 + 0.1, z0], [x, y1 + 0.1, z1], 0.028, OF.steel, IRON)
    m.bar([x, y0 + high, z0], [x, y1 + high, z1], 0.052, OF.grip, GRIP)
  }
  const gap = 0.07
  const inner = S.away + S.wide / 2
  const outer = S.towards - S.wide / 2
  flight(S.x0, split, S.hall, S.shortSteps, foot, -1, 0.5)
  painted(S.x0, foot, S.hall, S.landing, floorAt(1))
  painted(S.x0, S.front, S.hall, foot, S.hall)
  painted(S.x1, S.front, S.hall, under, S.hall)
  for (let storey = 1; storey <= 3; storey++) {
    const y = floorAt(storey)
    const half = y + S.rise * 9
    // Towards the street, round, and away from it again.
    flight(S.x1, outer, y, S.steps, S.landing, 1, 0.3)
    flight(S.x0, inner, half, S.steps, S.half, -1, 0.3)
    painted(S.x1, S.landing, y, S.half, half)
    painted(S.x1, S.half, half, S.front, half)
    painted(S.x0, S.front, half, S.half, half)
    painted(S.x0, S.half, half, S.landing, y + S.rise * 18)
    railing(outer + gap, S.landing, y + S.rise, S.half, half, S.steps)
    railing(inner - gap, S.half, half + S.rise, S.landing, y + S.rise * 18, S.steps)
    // Round the end of the well, from one to the other.
    m.bar([outer + gap, half + 0.92, S.half], [inner - gap, half + S.rise + 0.92, S.half], 0.05, OF.grip, GRIP)
    m.bar([inner - gap, y + S.rise * 18 + 0.92, S.landing], [outer + gap, y + S.rise * 19 + 0.92, S.landing], 0.05, OF.grip, GRIP)
  }
  m.bar([inner - gap, floorAt(1) + 0.92, S.landing], [outer + gap, floorAt(1) + S.rise + 0.92, S.landing], 0.05, OF.grip, GRIP)
  m.bar([inner - gap, floorAt(1) - 0.1, S.landing - 0.02], [inner - gap, floorAt(1) + 0.92, S.landing - 0.02], 0.03, OF.steel, IRON)

  // ---- the landings: paint, doors, a number on the wall --------------------------
  const west = (y: number) => m.plane(S.x0, y, flat.z, [1, 0])
  const east = (y: number) => m.plane(S.x1, y, flat.z, [-1, 0])
  for (let storey = 1; storey <= 4; storey++) {
    const y = floorAt(storey)
    painted(S.x0, S.landing, y, S.back, y)
    if (storey === flat.storey) {
      painted(S.x1, S.landing, y, flat.z + flat.wide / 2 + 0.08, y)
      painted(S.x1, flat.z - flat.wide / 2 - 0.08, y, S.back, y)
    } else painted(S.x1, S.landing, y, S.back, y)
    m.face([S.x0, y, S.back + 0.004], [S.x1, y, S.back + 0.004], [S.x1, y + PAINTED, S.back + 0.004], [S.x0, y + PAINTED, S.back + 0.004], OF.paint, OIL, 1, FOOT | LEFT | RIGHT)
    const north = m.plane(S.middle - 0.42, y, S.back, [0, 1])
    const numbers = (storey - 1) * 3 + 1
    if (storey < 4) {
      flatDoor(m, west(y), numbers, [0, 2, 1][storey - 1]!)
      flatDoor(m, north, numbers + 1, [1, 3, 0][storey - 1]!)
      if (storey !== flat.storey) flatDoor(m, east(y), numbers + 2, [2, 0][storey - 1]!)
      // The floor's number, up where it is seen from the flight below.
      m.sheet(m.plane(S.x1 - 0.5, y, S.back, [0, 1]), -0.19, 1.62, 0.19, 2.0, 0.008, OF.label, WHITE, LABEL.floor + storey - 1)
    }
    // The meters' cupboard.
    const cupboard = m.plane(S.x1 - 0.5, y, S.back, [0, 1])
    m.slab(cupboard, -0.27, 0.72, 0.27, 1.46, 0, 0.1, OF.steel, GREY, 9)
    m.slab(cupboard, -0.004, 0.74, 0.004, 1.44, 0.1, 0.104, OF.steel, IRON)
    for (const k of [-1, 1]) m.slab(cupboard, k * 0.135 - 0.07, 1.2, k * 0.135 + 0.07, 1.32, 0.1, 0.104, OF.steel, hex(0x1c2428))
    // The lamp on the ceiling.
    m.round(S.middle, S.landing - 0.9, y + 2.7 - 0.075, y + 2.7, 0.12, 0.145, OF.lamp, WHITE, 16)
    m.face([S.middle - 0.1, y + 2.626, S.landing - 1.0], [S.middle + 0.1, y + 2.626, S.landing - 1.0], [S.middle + 0.1, y + 2.626, S.landing - 0.8], [S.middle - 0.1, y + 2.626, S.landing - 0.8], OF.lamp, WHITE)
  }
  m.round(S.middle + 0.5, S.half + 0.6, floorAt(1) + 1.45 - THICK - 0.07, floorAt(1) + 1.45 - THICK, 0.11, 0.13, OF.lamp, WHITE, 14)
  m.level(S.middle + 0.41, S.half + 0.51, S.middle + 0.59, S.half + 0.69, floorAt(1) + 1.45 - THICK - 0.069, false, OF.lamp, WHITE)

  // ---- the flat's door: the wall it goes through, its frame and its threshold ------
  const jamb = (z: number, facing: 1 | -1) => {
    const a: Point = [S.x1, F3, z]
    const b: Point = [ROOM.x0, F3, z]
    if (facing > 0) m.wall(a[0], z, b[0], z, F3, F3 + flat.high, OF.paint, WHITE, 0)
    else m.wall(b[0], z, a[0], z, F3, F3 + flat.high, OF.paint, WHITE, 0)
  }
  jamb(flat.z - flat.wide / 2, 1)
  jamb(flat.z + flat.wide / 2, -1)
  m.level(S.x1, flat.z - flat.wide / 2, ROOM.x0, flat.z + flat.wide / 2, F3 + flat.high, false, OF.paint, WHITE)
  m.level(S.x1, flat.z - flat.wide / 2, ROOM.x0, flat.z + flat.wide / 2, F3 + 0.012, true, OF.board, OAK, 5)
  const ours = east(F3)
  frameOf(m, ours, flat.wide / 2, flat.high, IRON)
  m.slab(ours, flat.wide / 2 + 0.16, 1.32, flat.wide / 2 + 0.22, 1.42, 0, 0.018, OF.steel, WHITE)
  m.sheet(ours, -0.075, flat.high + 0.12, 0.075, flat.high + 0.27, 0.012, OF.label, WHITE, LABEL.plate + flat.storey * 3 - 1)
  m.level(S.x1 - 0.6, flat.z - 0.36, S.x1 - 0.12, flat.z + 0.36, F3 + 0.012, true, OF.cloth, hex(0x4a3d2e), 3)

  // ---- windows on the way: a sill with somebody's plants, a radiator under it -----------
  panes.forEach((y, i) => {
    const on = m.plane(S.middle, y, S.front, [0, -1])
    casement(m, on, win.half, win.sill, win.high, HOME.front - S.front, i + 1)
    m.slab(on, -win.half - 0.08, win.sill - 0.04, win.half + 0.08, win.sill, 0, 0.16, OF.paint, WHITE)
    radiator(m, on, 0.62, 0.14, 0.72)
    if (i === 0) {
      for (const [u, size] of [[-0.46, 1], [-0.2, 0.75], [0.48, 1.15]] as const) {
        const [x, py, z] = on.at(u, win.sill, 0.02)
        m.round(x, z, py, py + 0.13 * size, 0.055 * size, 0.08 * size, OF.paint, CLAY)
        for (let k = 0; k < 3; k++) {
          const a = k * 1.05 + u * 4
          const dx = Math.cos(a) * 0.17 * size
          const dz = Math.sin(a) * 0.17 * size
          const top = py + 0.5 * size
          m.face([x - dx, py + 0.1, z - dz], [x + dx, py + 0.1, z + dz], [x + dx, top, z + dz], [x - dx, top, z - dz], OF.leaf, LEAF, k + 1)
          m.face([x + dx, py + 0.1, z + dz], [x - dx, py + 0.1, z - dz], [x - dx, top, z - dz], [x + dx, top, z + dz], OF.leaf, LEAF, k + 1)
        }
      }
    } else m.sheet(m.plane(S.x0, y, S.front - 0.7, [1, 0]), -0.22, 0.75, 0.22, 1.19, 0.008, OF.label, WHITE, LABEL.drawing)
  })
  // Gas and heating, up through every floor.
  m.bar([S.x0 + 0.07, S.hall, S.front - 0.07], [S.x0 + 0.07, roof, S.front - 0.07], 0.045, OF.paint, WHITE)
  m.bar([S.x1 - 0.07, floorAt(1), S.back + 0.07], [S.x1 - 0.07, roof, S.back + 0.07], 0.04, OF.steel, YELLOW)

  bicycle(m, S.x1 - 1.02, floorAt(2), S.back + 0.2)
}

/** A window in a wall: its reveal, its frame with a bar down the middle, and a small pane that opens. */
function casement(m: Rooms, on: Plane, half: number, sill: number, high: number, deep: number, seed: number): void {
  const p = on.at
  const back = -Math.abs(deep)
  m.face(p(half, sill, back), p(half, sill, 0), p(half, sill + high, 0), p(half, sill + high, back), OF.lime, LIME, seed)
  m.face(p(-half, sill, 0), p(-half, sill, back), p(-half, sill + high, back), p(-half, sill + high, 0), OF.lime, LIME, seed)
  m.face(p(-half, sill + high, 0), p(-half, sill + high, back), p(half, sill + high, back), p(half, sill + high, 0), OF.lime, LIME, seed)
  m.face(p(-half, sill, 0), p(half, sill, 0), p(half, sill, back), p(-half, sill, back), OF.paint, WHITE, seed)
  const t0 = back * 0.62
  const t1 = t0 + 0.06
  const bar = (u0: number, v0: number, u1: number, v1: number) => m.slab(on, u0, v0, u1, v1, t0, t1, OF.paint, WHITE)
  bar(-half, sill, half, sill + 0.06)
  bar(-half, sill + high - 0.06, half, sill + high)
  bar(-half, sill + 0.06, -half + 0.06, sill + high - 0.06)
  bar(half - 0.06, sill + 0.06, half, sill + high - 0.06)
  bar(-0.035, sill + 0.06, 0.035, sill + high - 0.06)
  if (half > 0.8) return
  bar(0.035, sill + high * 0.7, half - 0.06, sill + high * 0.7 + 0.045)
}

function radiator(m: Rooms, on: Plane, half: number, low: number, high: number): void {
  const ribs = Math.round((half * 2) / 0.085)
  for (let i = 0; i < ribs; i++) {
    const u = -half + (i * half * 2) / ribs
    m.slab(on, u + 0.006, low, u + 0.079, high, 0.04, 0.13, OF.paint, WHITE)
  }
  m.slab(on, -half, low + 0.04, half, low + 0.08, 0.06, 0.11, OF.paint, WHITE)
  m.slab(on, -half, high - 0.08, half, high - 0.04, 0.06, 0.11, OF.paint, WHITE)
}

/** Somebody's bicycle, up two floors because it would not be there in the morning otherwise. */
function bicycle(m: Rooms, x: number, y: number, z: number): void {
  const R = 0.32
  const hubs = [x - 0.5, x + 0.5] as const
  const at = (dx: number, dy: number, dz = 0): Point => [x + dx, y + dy, z + dz]
  for (const hub of hubs) {
    const rim = (i: number): Point => [hub + Math.cos((i / 16) * Math.PI * 2) * R, y + R + Math.sin((i / 16) * Math.PI * 2) * R, z]
    for (let i = 0; i < 16; i++) m.bar(rim(i), rim(i + 1), 0.034, OF.steel, hex(0x17181a))
    for (let i = 0; i < 16; i += 2) m.bar([hub, y + R, z], rim(i), 0.005, OF.steel, GREY)
  }
  const RED = hex(0xa32a22)
  const seat = at(-0.2, 0.86)
  const crank = at(-0.06, 0.28)
  const head = at(0.36, 0.84)
  for (const [a, b] of [[crank, seat], [crank, head], [at(-0.17, 0.78), at(0.35, 0.78)], [at(-0.5, R), crank], [at(-0.5, R), at(-0.17, 0.78)], [head, at(0.5, R)]] as const) m.bar(a, b, 0.03, OF.steel, RED)
  m.bar(head, at(0.33, 0.96), 0.026, OF.steel, GREY)
  m.bar(at(0.33, 0.96, -0.26), at(0.33, 0.96, 0.26), 0.026, OF.steel, GREY)
  m.box(x - 0.33, y + 0.86, z - 0.06, x - 0.08, y + 0.91, z + 0.06, OF.padded, hex(0x1a1a1c), 1)
}

// --------------------------------------------------------------------- room

/** The room's shell: what is round whoever is working in it. */
function room(m: Rooms): void {
  m.enter(ZONE.room)
  const R = ROOM
  const y0 = R.floor
  const y1 = R.floor + R.height
  const { flat } = DOORS
  m.pierced(R.x0, R.front, R.x0, R.back, y0, y1, [[R.front - flat.z - flat.wide / 2, R.front - flat.z + flat.wide / 2, y0, y0 + flat.high]], OF.paper, PAPER, ALL)
  m.wall(R.x0, R.back, R.x1, R.back, y0, y1, OF.paper, PAPER, 0, ALL)
  m.wall(R.x1, R.back, R.x1, R.front, y0, y1, OF.paper, PAPER, 0, ALL)
  const half = R.window.wide / 2
  const holes = [...R.windows].sort((a, b) => b - a).map((x) => [R.x1 - x - half, R.x1 - x + half, y0 + R.window.sill, y0 + R.window.sill + R.window.high] as const)
  m.pierced(R.x1, R.front, R.x0, R.front, y0, y1, holes, OF.paper, PAPER, ALL)
  m.level(R.x0, R.back, R.x1, R.front, y0, true, OF.parquet, OAK, 0, ALL)
  m.level(R.x0, R.back, R.x1, R.front, y1, false, OF.lime, hex(0xf1eee6), 1, ALL)
  // Skirting, and a moulding round the ceiling.
  const trim = (x0: number, z0: number, x1: number, z1: number, out: readonly [number, number], from = 0) => {
    const long = Math.hypot(x1 - x0, z1 - z0)
    const on = m.plane(x0, y0, z0, out)
    m.slab(on, from, 0, long, 0.08, 0, 0.018, OF.paint, WHITE)
    m.slab(on, 0, R.height - 0.07, long, R.height, 0, 0.05, OF.paint, WHITE)
  }
  trim(R.x0, R.back, R.x1, R.back, [0, 1])
  trim(R.x1, R.back, R.x1, R.front, [-1, 0])
  trim(R.x1, R.front, R.x0, R.front, [0, -1])
  trim(R.x0, R.front, R.x0, flat.z + flat.wide / 2 + 0.08, [1, 0])
  // The inside of the door's frame.
  frameOf(m, m.plane(R.x0, y0, flat.z, [1, 0]), flat.wide / 2, flat.high, WHITE)

  for (const x of R.windows) {
    const on = m.plane(x, y0, R.front, [0, -1])
    casement(m, on, half, R.window.sill, R.window.high, HOME.front - R.front, 4)
    m.slab(on, -half - 0.1, R.window.sill - 0.04, half + 0.1, R.window.sill, 0, 0.14, OF.paint, WHITE)
    if (x !== R.windows[1]) radiator(m, on, 0.7, 0.14, 0.7)
    // Curtains: drawn back, and hanging in folds from a rod.
    const top = R.height - 0.16
    const rod = on.at(0, top + 0.03, 0.12)
    m.bar([rod[0] - half - 0.5, rod[1], rod[2]], [rod[0] + half + 0.5, rod[1], rod[2]], 0.025, OF.steel, hex(0x6a5a44))
    for (const side of [-1, 1]) {
      const folds = 14
      const wide = 0.46
      const edge = (i: number) => side * (half + 0.36) + (i / folds - 0.5) * wide
      const depth = (i: number) => 0.12 + (i % 2 ? 0.05 : -0.035)
      for (let i = 0; i < folds; i++) {
        m.face(on.at(edge(i), 0.06, depth(i)), on.at(edge(i + 1), 0.06, depth(i + 1)), on.at(edge(i + 1), top, depth(i + 1) * 0.9), on.at(edge(i), top, depth(i) * 0.9), OF.cloth, hex(0x7f8a6c), 1)
      }
    }
  }
  // A suzani on the wall, as there is in every home, and a rug.
  m.sheet(m.plane(R.x1, y0, R.back + 2.35, [-1, 0]), -1.05, 0.95, 1.05, 2.28, 0.012, OF.suzani, CREAM)
  m.level(R.desk.x - 2.75, R.desk.z - 3.35, R.desk.x + 0.55, R.desk.z - 1.15, y0 + 0.012, true, OF.rug, hex(0x7a1f1c))
}

/** Where the laptop's lid is hinged, how big it is, and how far it leans back. */
export const LAPTOP = { x: SEAT.x, y: ROOM.floor + 0.784, z: ROOM.desk.z + 0.06, width: 0.34, height: 0.23, lean: 0.26 } as const

/** What stands in the room: the desk and what is on it, a chair, shelves, a sofa under the suzani, a wardrobe, a plant. */
function furniture(m: Rooms): void {
  m.enter(ZONE.room)
  const y0 = ROOM.floor
  const { desk } = ROOM
  const DARK = hex(0x1a1b1f)
  const ALLOY = hex(0xa9adb3)
  const OAKEN = hex(0x9a6f45)
  const PALE = hex(0xc8ab80)
  const roll = (n: number, salt: number) => hash2(n, salt)

  // ---- the desk ---------------------------------------------------------------
  const top = y0 + 0.768
  const table = (x0: number, z0: number, x1: number, z1: number, y: number, thick: number, tint: Tint) => {
    m.box(x0, y - thick, z0, x1, y, z1, OF.board, tint, 2)
    m.level(x0, z0, x1, z1, y - thick, false, OF.board, tint, 2)
  }
  table(desk.x - 1.05, desk.z - 0.43, desk.x + 1.05, desk.z + 0.43, top, 0.04, OAKEN)
  for (const dx of [-0.98, 0.98]) for (const dz of [-0.37, 0.37]) m.bar([desk.x + dx, y0, desk.z + dz], [desk.x + dx, top - 0.04, desk.z + dz], 0.045, OF.steel, DARK)
  // Drawers under one end of it.
  m.box(desk.x - 0.95, y0 + 0.08, desk.z - 0.34, desk.x - 0.53, top - 0.05, desk.z + 0.34, OF.board, PALE, 3)
  const drawers = m.plane(desk.x - 0.74, y0, desk.z - 0.34, [0, -1])
  for (let i = 0; i < 3; i++) {
    m.slab(drawers, -0.2, 0.1 + i * 0.205, 0.2, 0.295 + i * 0.205, 0, 0.016, OF.board, PALE, 4 + i)
    m.slab(drawers, -0.06, 0.235 + i * 0.205, 0.06, 0.25 + i * 0.205, 0.016, 0.034, OF.steel, DARK)
  }
  // The monitor's back and edge, its arm and its foot.
  const back = m.plane(SCREEN.x, SCREEN.y, SCREEN.z + 0.004, [0, -1])
  const w = SCREEN.width / 2 + 0.012
  const h = SCREEN.height / 2 + 0.012
  m.slab(back, -w, -h, w, h, -0.03, 0, OF.steel, DARK)
  m.slab(back, -0.03, -0.33, 0.03, -h, -0.05, -0.025, OF.steel, DARK)
  m.box(SCREEN.x - 0.13, top, SCREEN.z - 0.08, SCREEN.x + 0.13, top + 0.012, SCREEN.z + 0.12, OF.steel, DARK)
  // The laptop: what is typed on, and the back of its lid.
  const L = LAPTOP
  m.box(L.x - L.width / 2, top, L.z - 0.25, L.x + L.width / 2, top + 0.015, L.z, OF.steel, ALLOY)
  m.level(L.x - L.width / 2 + 0.02, L.z - 0.15, L.x + L.width / 2 - 0.02, L.z - 0.03, top + 0.0155, true, OF.steel, DARK, 1)
  const lid = (k: number, out: number): readonly [number, number] => [L.y + k * L.height * Math.cos(L.lean) + out * Math.sin(L.lean), L.z + k * L.height * Math.sin(L.lean) - out * Math.cos(L.lean)]
  const [ya, za] = lid(0, 0)
  const [yb, zb] = lid(1, 0)
  const [l0, l1] = [L.x - L.width / 2, L.x + L.width / 2]
  m.face([l1, ya, za], [l0, ya, za], [l0, yb, zb], [l1, yb, zb], OF.steel, DARK)
  m.face([l0, ya, za + 0.008], [l1, ya, za + 0.008], [l1, yb, zb + 0.008], [l0, yb, zb + 0.008], OF.steel, ALLOY)
  // A keyboard, a mouse, some paper.
  m.box(SCREEN.x - 0.2, top, desk.z - 0.31, SCREEN.x + 0.2, top + 0.018, desk.z - 0.18, OF.steel, DARK, 1)
  for (let row = 0; row < 4; row++) for (let key = 0; key < 14; key++) m.level(SCREEN.x - 0.192 + key * 0.0275, desk.z - 0.303 + row * 0.03, SCREEN.x - 0.168 + key * 0.0275, desk.z - 0.277 + row * 0.03, top + 0.021, true, OF.steel, hex(0x3a3c42), 1)
  m.box(SCREEN.x + 0.26, top, desk.z - 0.29, SCREEN.x + 0.315, top + 0.026, desk.z - 0.19, OF.steel, DARK, 1)
  m.level(desk.x - 0.9, desk.z - 0.2, desk.x - 0.69, desk.z + 0.1, top + 0.004, true, OF.lime, hex(0xf2efe6), 1)
  m.box(desk.x - 0.93, top, desk.z + 0.14, desk.x - 0.7, top + 0.035, desk.z + 0.32, OF.cloth, hex(0x274a5e), 1)
  m.box(desk.x - 0.915, top + 0.035, desk.z + 0.15, desk.x - 0.705, top + 0.06, desk.z + 0.31, OF.cloth, hex(0x8c3b2a), 1)
  // Tea: a pot and a bowl, white and blue.
  const tea = (x: number, z: number, size: number, pot: boolean) => {
    const WARE = hex(0xe9ebee)
    const COBALT = hex(0x1c3f87)
    m.round(x, z, top, top + 0.03 * size, 0.03 * size, 0.055 * size, OF.paint, WARE, 14)
    m.round(x, z, top + 0.03 * size, top + 0.07 * size, 0.055 * size, 0.062 * size, OF.paint, COBALT, 14)
    if (!pot) {
      m.round(x, z, top + 0.07 * size, top + 0.078 * size, 0.062 * size, 0.064 * size, OF.paint, WARE, 14)
      m.round(x, z, top + 0.06 * size, top + 0.0605 * size, 0.06 * size, 0.0, OF.paint, hex(0x6a4a1e), 14)
      return
    }
    m.round(x, z, top + 0.07 * size, top + 0.11 * size, 0.062 * size, 0.034 * size, OF.paint, WARE, 14)
    m.round(x, z, top + 0.11 * size, top + 0.125 * size, 0.036 * size, 0.012 * size, OF.paint, COBALT, 14)
    m.round(x, z, top + 0.125 * size, top + 0.14 * size, 0.012 * size, 0.004 * size, OF.paint, WARE, 8)
    m.bar([x - 0.055 * size, top + 0.04 * size, z], [x - 0.11 * size, top + 0.1 * size, z], 0.017 * size, OF.paint, WARE)
    m.bar([x + 0.058 * size, top + 0.085 * size, z], [x + 0.095 * size, top + 0.08 * size, z], 0.012 * size, OF.paint, WARE)
    m.bar([x + 0.095 * size, top + 0.08 * size, z], [x + 0.06 * size, top + 0.035 * size, z], 0.012 * size, OF.paint, WARE)
  }
  tea(SCREEN.x + 0.43, desk.z + 0.24, 1.25, true)
  tea(SCREEN.x + 0.42, desk.z - 0.04, 0.8, false)

  // ---- the chair ----------------------------------------------------------------
  const { x: cx, z: cz } = SEAT
  table(cx - 0.24, cz - 0.23, cx + 0.24, cz + 0.23, y0 + 0.53, 0.07, hex(0x2a2c31))
  m.slab(m.plane(cx, y0, cz - 0.24, [0, 1]), -0.22, 0.6, 0.22, 1.08, -0.05, 0, OF.cloth, hex(0x2a2c31), 1)
  m.slab(m.plane(cx, y0, cz - 0.29, [0, -1]), -0.22, 0.6, 0.22, 1.08, 0, 0.002, OF.cloth, hex(0x2a2c31), 1)
  m.bar([cx, y0 + 0.42, cz - 0.27], [cx, y0 + 0.64, cz - 0.3], 0.05, OF.steel, DARK)
  m.round(cx, cz, y0 + 0.09, y0 + 0.46, 0.03, 0.03, OF.steel, hex(0x6a6e74), 8)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3
    m.bar([cx, y0 + 0.1, cz], [cx + Math.cos(a) * 0.29, y0 + 0.065, cz + Math.sin(a) * 0.29], 0.035, OF.steel, DARK)
    m.round(cx + Math.cos(a) * 0.29, cz + Math.sin(a) * 0.29, y0, y0 + 0.055, 0.026, 0.026, OF.steel, DARK, 6)
  }

  // ---- shelves by the window, full of books ------------------------------------------
  const shelves = m.plane(ROOM.x1, y0, ROOM.front - 1.95, [-1, 0])
  const [wide, tall, deep] = [0.98, 2.02, 0.28]
  m.slab(shelves, 0, 0, 0.025, tall, 0, deep, OF.board, PALE, 3)
  m.slab(shelves, wide - 0.025, 0, wide, tall, 0, deep, OF.board, PALE, 3)
  m.sheet(shelves, 0, 0, wide, tall, 0.02, OF.lime, hex(0x8a7558), 1)
  const spines = [0x7a2e24, 0x27455e, 0xc9b27a, 0x2f4a3a, 0xd8d3c8, 0x5a3a5e, 0xb0652a, 0x1f2a38].map(hex)
  for (let shelf = 0; shelf < 6; shelf++) {
    const y = 0.06 + shelf * 0.385
    m.slab(shelves, 0.025, y, wide - 0.025, y + 0.025, 0, deep, OF.board, PALE, 3)
    if (shelf === 5) break
    let u = 0.04
    for (let i = 0; u < wide - 0.1; i++) {
      const n = i + shelf * 31
      const thick = 0.018 + roll(n, 67) * 0.034
      const high = 0.2 + roll(n, 71) * 0.12
      // A gap now and then, and something else standing in it.
      if (roll(n, 73) > 0.1) m.slab(shelves, u, y + 0.026, u + thick, y + 0.026 + high, 0.05, 0.2 + roll(n, 77) * 0.05, OF.cloth, spines[Math.floor(roll(n, 79) * spines.length)]!, n)
      else u += 0.07
      u += thick + 0.0015
    }
  }

  // ---- a sofa under the suzani -----------------------------------------------------------
  const sofa = m.plane(ROOM.x1, y0, ROOM.back + 1.32, [-1, 0])
  const COVER = hex(0x55665e)
  m.slab(sofa, 0, 0.1, 2.06, 0.4, 0, 0.86, OF.cloth, COVER, 1)
  m.slab(sofa, 0, 0.4, 2.06, 0.82, 0, 0.24, OF.cloth, COVER, 2)
  for (const u of [0, 1.88]) m.slab(sofa, u, 0.4, u + 0.18, 0.6, 0.24, 0.86, OF.cloth, COVER, 3)
  for (const u of [0.2, 1.04]) m.slab(sofa, u, 0.4, u + 0.82, 0.48, 0.24, 0.84, OF.cloth, hex(0x5f7168), 4)
  for (const [u, tint] of [[0.26, 0x9a3b2c], [1.42, 0xc09a4a]] as const) {
    const p = sofa.at
    m.face(p(u, 0.49, 0.5), p(u + 0.4, 0.49, 0.5), p(u + 0.4, 0.86, 0.28), p(u, 0.86, 0.28), OF.suzani, hex(tint))
    m.face(p(u + 0.4, 0.49, 0.5), p(u + 0.4, 0.49, 0.36), p(u + 0.4, 0.86, 0.24), p(u + 0.4, 0.86, 0.28), OF.cloth, hex(tint))
    m.face(p(u, 0.49, 0.36), p(u, 0.49, 0.5), p(u, 0.86, 0.28), p(u, 0.86, 0.24), OF.cloth, hex(tint))
  }

  // ---- a wardrobe on the back wall -----------------------------------------------------------
  const robe = m.plane(398.7, y0, ROOM.back, [0, 1])
  m.slab(robe, 0, 0.06, 1.6, 2.2, 0, 0.56, OF.board, OAKEN, 6)
  for (let i = 0; i < 3; i++) {
    m.slab(robe, i * 0.533 + 0.008, 0.09, i * 0.533 + 0.525, 2.18, 0.56, 0.578, OF.board, OAKEN, 7 + i)
    m.slab(robe, i * 0.533 + (i === 1 ? 0.04 : 0.46), 1.0, i * 0.533 + (i === 1 ? 0.055 : 0.475), 1.2, 0.578, 0.6, OF.steel, hex(0xb08a4a))
  }

  // ---- a rubber plant in the corner by the window, and the shade of the lamp ------------------------
  const [px, pz] = [ROOM.x1 - 0.42, ROOM.front - 0.45]
  m.round(px, pz, y0, y0 + 0.34, 0.14, 0.19, OF.paint, hex(0xc7c2b4), 14)
  m.round(px, pz, y0 + 0.31, y0 + 0.311, 0.18, 0, OF.concrete, hex(0x3a2c20), 12)
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4
    const y = y0 + 0.5 + (i / 26) * 1.15
    const reach = 0.36 * (1.1 - (i / 26) * 0.5)
    const dx = Math.cos(a)
    const dz = Math.sin(a)
    const half = 0.055
    // A leaf: out from the stem, up and then over.
    const at = (k: number, s: number, up: number): Point => [px + dx * reach * k - dz * half * s, y + up, pz + dz * reach * k + dx * half * s]
    for (const [k0, k1, u0, u1, s0, s1] of [[0.1, 0.55, 0, 0.12, 0.35, 1], [0.55, 1, 0.12, 0.1, 1, 0.1]] as const) {
      m.face(at(k0, -s0, u0), at(k1, -s1, u1), at(k1, s1, u1), at(k0, s0, u0), OF.grip, hex(0x2f5a34), 1)
      m.face(at(k1, -s1, u1 - 0.002), at(k0, -s0, u0 - 0.002), at(k0, s0, u0 - 0.002), at(k1, s1, u1 - 0.002), OF.grip, hex(0x3d6b3c), 1)
    }
  }
  m.bar([px, y0 + 0.3, pz], [px + 0.02, y0 + 1.7, pz], 0.022, OF.board, hex(0x5a4630))
  const { x, y, z } = PENDANT
  m.bar([x, y + 0.2, z], [x, y0 + ROOM.height, z], 0.008, OF.steel, DARK)
  m.round(x, z, y + 0.02, y + 0.2, 0.2, 0.07, OF.cloth, hex(0xe8cfa0), 18)
  m.round(x, z, y - 0.01, y + 0.075, 0.05, 0.05, OF.lamp, WHITE, 12)
  m.level(x - 0.045, z - 0.045, x + 0.045, z + 0.045, y - 0.01, false, OF.lamp, WHITE)
}

// ------------------------------------------------------------------ entrance

/** The front of the building at the pavement: the plinth, the doorway, the canopy over it. */
function entrance(m: Rooms): void {
  m.enter(ZONE.street)
  const { street } = DOORS
  const z = HOME.front
  const half = street.wide / 2
  const right = HOME.x0 + HOME.width
  const TINT = hex(0x8d877b)
  const deep = 15
  // The plinth stands a hand out from the wall, with a slope on it for the rain.
  const proud = 0.05
  const strip = (x0: number, x1: number, first: boolean, last: boolean) => {
    const a = first ? x0 - proud : x0
    const b = last ? x1 + proud : x1
    m.wall(a, z + proud, b, z + proud, -0.2, HOME.plinth, OF.concrete, TINT, 1, 0)
    m.face([a, HOME.plinth, z + proud], [b, HOME.plinth, z + proud], [b, HOME.plinth + 0.04, z], [a, HOME.plinth + 0.04, z], OF.concrete, TINT, 1)
  }
  strip(HOME.x0, street.x - half - 0.08, true, false)
  strip(street.x + half + 0.08, right, false, true)
  m.wall(HOME.x0 - proud, z - deep, HOME.x0 - proud, z + proud, -0.2, HOME.plinth, OF.concrete, TINT, 1)
  m.wall(right + proud, z + proud, right + proud, z - deep, -0.2, HOME.plinth, OF.concrete, TINT, 1)
  // The doorway: a steel frame, and the thickness of the wall it goes through.
  const on = m.plane(street.x, STAIRS.hall, z, [0, 1])
  m.slab(on, -half - 0.1, -0.2, -half, street.high + 0.1, -0.05, 0.06, OF.steel, IRON)
  m.slab(on, half, -0.2, half + 0.1, street.high + 0.1, -0.05, 0.06, OF.steel, IRON)
  m.slab(on, -half, street.high, half, street.high + 0.1, -0.05, 0.06, OF.steel, IRON)
  m.box(street.x - half - 0.35, -0.1, z, street.x + half + 0.35, STAIRS.hall - 0.01, z + 0.42, OF.concrete, hex(0x9a958a), 2)
  // What is on the wall beside it: the entrance's number, and the buttons to be let in by.
  m.sheet(on, half + 0.3, 1.66, half + 0.96, 1.99, 0.012, OF.label, WHITE, LABEL.entrance)
  m.slab(on, half + 0.24, 1.18, half + 0.4, 1.46, 0, 0.03, OF.steel, hex(0xaeb2b4), 1)
  for (let i = 0; i < 9; i++) m.slab(on, half + 0.265 + (i % 3) * 0.04, 1.21 + Math.floor(i / 3) * 0.045, half + 0.293 + (i % 3) * 0.04, 1.24 + Math.floor(i / 3) * 0.045, 0.03, 0.036, OF.steel, hex(0x2a3034))
  // A slab held out over it on two brackets, and the lamp under that.
  const top = STAIRS.hall + street.high + 0.34
  m.box(street.x - 1.25, top, z, street.x + 1.25, top + 0.14, z + 1.25, OF.concrete, hex(0xa39e92), 3)
  m.level(street.x - 1.25, z, street.x + 1.25, z + 1.25, top, false, OF.concrete, hex(0x8c877c), 3)
  for (const k of [-1, 1]) m.bar([street.x + k * 0.8, top - 0.62, z + 0.02], [street.x + k * 0.8, top, z + 1.0], 0.06, OF.steel, IRON)
  m.round(street.x, z + 0.5, top - 0.08, top, 0.13, 0.15, OF.lamp, WHITE, 16)
  m.level(street.x - 0.1, z + 0.4, street.x + 0.1, z + 0.6, top - 0.079, false, OF.lamp, WHITE)

  // Inside it, the thickness of the wall.
  m.enter(ZONE.stairs)
  const inner = STAIRS.front
  m.wall(street.x - half, z, street.x - half, inner, STAIRS.hall, STAIRS.hall + street.high, OF.paint, OIL, 1)
  m.wall(street.x + half, inner, street.x + half, z, STAIRS.hall, STAIRS.hall + street.high, OF.paint, OIL, 1)
  m.level(street.x - half, inner, street.x + half, z, STAIRS.hall + street.high, false, OF.lime, LIME)
  m.level(street.x - half, inner, street.x + half, z + 0.02, STAIRS.hall, true, OF.concrete, hex(0x8c877c))
}

/** Everything that stands still inside, as one pile. */
export function buildInside(): Rooms {
  const m = new Rooms()
  stairwell(m)
  room(m)
  furniture(m)
  return m
}
/** And what is on the street. */
export function buildEntrance(): Rooms {
  const m = new Rooms()
  entrance(m)
  return m
}

/** The street's door, hung at its right edge: shut, it lies back along -x from its hinge. */
function streetLeaf(): Rooms {
  const m = new Rooms()
  const { wide, high } = DOORS.street
  m.enter(ZONE.street)
  const out = m.plane(-wide / 2, 0, 0.03, [0, 1])
  const GREEN = hex(0x2f4a44)
  m.slab(out, -wide / 2 + 0.01, 0.01, wide / 2 - 0.01, high - 0.01, -0.06, 0, OF.steel, GREEN, 2)
  m.slab(out, -wide / 2 + 0.12, 0.2, wide / 2 - 0.12, 0.95, 0, 0.012, OF.steel, GREEN, 3)
  m.slab(out, -wide / 2 + 0.12, 1.15, wide / 2 - 0.12, high - 0.15, 0, 0.012, OF.steel, GREEN, 3)
  // The long handle down the side away from the hinge.
  m.bar([-wide + 0.12, 0.85, 0.09], [-wide + 0.12, 1.35, 0.09], 0.028, OF.steel, hex(0xb9bcbc))
  for (const y of [0.88, 1.32]) m.bar([-wide + 0.12, y, 0.03], [-wide + 0.12, y, 0.09], 0.02, OF.steel, hex(0xb9bcbc))
  m.enter(ZONE.stairs)
  m.slab(m.plane(-wide / 2, 0, -0.03, [0, -1]), -wide / 2 + 0.01, 0.01, wide / 2 - 0.01, high - 0.01, 0, 0.002, OF.steel, GREEN, 2)
  return m
}

/** The flat's: hung at its far edge, it lies along +z from its hinge until it is pushed in. */
function flatLeaf(): Rooms {
  const m = new Rooms()
  const { wide, high } = DOORS.flat
  m.enter(ZONE.stairs)
  leafOf(m, m.plane(-0.005, 0.005, wide / 2, [-1, 0]), -wide / 2, wide / 2, high, -0.05, 0.005, 0)
  m.enter(ZONE.room)
  const inside = m.plane(0.05, 0.005, wide / 2, [1, 0])
  m.slab(inside, -wide / 2 + 0.006, 0.01, wide / 2 - 0.006, high - 0.006, -0.01, 0.004, OF.board, hex(0xc9b48e), 4)
  m.slab(inside, -wide / 2 + 0.07, 1.04, -wide / 2 + 0.22, 1.063, 0.04, 0.06, OF.steel, hex(0xc9c4b6))
  return m
}

// ------------------------------------------------------------------- shaders

const f1 = (value: number) => value.toFixed(3)
const v3 = (x: number, y: number, z: number) => `vec3(${x.toFixed(3)}, ${y.toFixed(3)}, ${z.toFixed(3)})`
/** The lamp that hangs in the room: `evoStudio.ts` has the one that lights what stands there, in the same place. */
export const PENDANT = { x: ROOM.desk.x - 1.55, y: ROOM.floor + ROOM.height - 0.72, z: ROOM.desk.z - 2.1, color: '#ffc78a', reach: 11, decay: 1.6, power: 15 } as const

const INSIDE_VERT = /* glsl */ `
  attribute vec3 aTint;
  attribute vec4 aMade;
  attribute vec4 aGrow;
  varying vec3 vEvoWorld;
  varying vec3 vNormal;
  varying vec3 vTint;
  varying vec4 vMade;
  varying vec4 vQuad;
  void main() {
    vec4 at = modelMatrix * vec4(position, 1.0);
    vEvoWorld = at.xyz;
    vNormal = mat3(modelMatrix) * normal;
    vTint = aTint;
    vMade = aMade;
    // Its own size, its corners, and the part of the place it is in.
    vQuad = aGrow;
    gl_Position = projectionMatrix * viewMatrix * at;
  }
`

const INSIDE_FRAG = /* glsl */ `
  uniform sampler2D uLabels;
  uniform float uBump;
  uniform float uOpen;
  varying vec3 vNormal;
  varying vec3 vTint;
  varying vec4 vMade;
  varying vec4 vQuad;
  ${LIGHT_PARS}
  ${LIN}
  ${BUMP}

  const vec3 COLD = vec3(0.93, 0.97, 1.0);
  const vec3 WARM = vec3(1.0, 0.573, 0.254);

  float evoHigh;
  float evoShine;
  float evoShade;
  vec3 evoGlow;

  // How dark a pattern's line is at 'x', one every whole number, 'w' wide; gone where a pixel is wider.
  float evoRule(float x, float w, float aa) {
    float d = min(fract(x), 1.0 - fract(x));
    return (1.0 - smoothstep(w * 0.5 - aa, w * 0.5 + aa, d)) * (1.0 - smoothstep(0.2, 0.6, aa));
  }

  // A rosette of a suzani: rings within rings, with petals round the outer one.
  vec4 evoRosette(vec2 p, float r, float petals, float pick) {
    float d = length(p) / r;
    float a = atan(p.y, p.x);
    float scallop = 1.0 + 0.1 * cos(a * petals);
    vec3 red = evoLin(vec3(0.62, 0.1, 0.12));
    vec3 wine = evoLin(vec3(0.34, 0.06, 0.11));
    vec3 gold = evoLin(vec3(0.8, 0.52, 0.16));
    vec3 blue = evoLin(vec3(0.13, 0.22, 0.36));
    if (d > scallop) return vec4(0.0);
    vec3 c = d > scallop - 0.07 ? blue : d > 0.72 ? (cos(a * petals) > 0.1 ? red : gold) : d > 0.64 ? wine : d > 0.4 ? (pick > 0.5 ? red : wine) : d > 0.33 ? gold : d > 0.16 ? (cos(a * 8.0) > 0.0 ? blue : red) : gold;
    return vec4(c, 1.0);
  }

  // What the surface is here: its colour; how it shines, how far it stands out, what it gives off.
  vec3 evoSurface(float kind, vec2 p, float seed, vec3 tint) {
    vec3 w = vEvoWorld;
    float aa = fwidth(p.x) + fwidth(p.y);
    float high = vQuad.y;
    float n1 = evoNoise(vec2(w.x + w.z * 1.3, w.y * 1.1 + w.z * 0.4) * 1.7);
    float n2 = evoNoise(vec2(w.x * 1.1 - w.z, w.y + w.x * 0.3) * 7.3);
    float n3 = evoNoise(p * 46.0 + seed * 3.1);
    evoShine = 0.04;
    evoHigh = 0.0;
    evoShade = 1.0;
    evoGlow = vec3(0.0);

    if (kind < 0.5) {
      // Whitewash, coat on coat of it, over plaster trowelled by hand: grey
      // where hands and shoulders have been, and yellow where a pipe has leaked.
      evoHigh = n1 * 0.35 + n2 * 0.22 + n3 * 0.05;
      vec3 c = tint * (0.88 + 0.12 * n1 + 0.05 * n2);
      float leak = smoothstep(0.7, 0.86, evoNoise(vec2(w.x * 0.9 + w.z * 1.1, w.y * 0.33) + 4.7));
      c = mix(c, c * vec3(0.84, 0.74, 0.56), leak * 0.45);
      // A crack, thin and not straight, where the panels meet behind it.
      float crack = abs(fract((w.x + w.z) / 2.6 + 0.02 * evoNoise(vec2(w.y * 5.0, 3.0)) + 0.012 * evoNoise(vec2(w.y * 23.0, 9.0))) - 0.5) * 2.6;
      c *= 1.0 - 0.32 * (1.0 - smoothstep(0.0, 0.003 + aa * 0.6, crack)) * smoothstep(0.35, 0.6, n1) * (1.0 - smoothstep(0.006, 0.02, aa));
      return c;
    }
    if (kind < 1.5) {
      // Oil paint: glossy, laid on with a wide brush, chipped to the colour
      // before it, and a dark line ruled along the top of it.
      float brush = evoNoise(vec2(p.x * 38.0, p.y * 1.4 + seed));
      evoHigh = brush * 0.12 + n2 * 0.3 + n1 * 0.2;
      evoShine = 0.5;
      vec3 c = tint * (0.86 + 0.12 * n1 + 0.06 * brush);
      if (seed > 0.5 && seed < 4.5) {
        float chip = evoNoise(p * vec2(9.0, 11.0) + seed * 5.0) * 0.7 + evoNoise(p * 31.0) * 0.3 + (1.0 - smoothstep(0.0, 0.35, p.y)) * 0.12;
        float gone = smoothstep(0.85, 0.865, chip);
        float rim = smoothstep(0.83, 0.85, chip) - gone;
        c = mix(c, evoLin(vec3(0.72, 0.74, 0.66)), gone * 0.85);
        c *= 1.0 - 0.35 * rim;
        evoHigh -= gone * 0.5;
        evoShine *= 1.0 - gone;
        // Scuffed by whatever has been carried up and down, and dusty at the foot.
        c *= 1.0 - 0.3 * smoothstep(0.66, 0.9, evoNoise(vec2(p.x * 1.6, p.y * 14.0) + 3.0)) * (1.0 - smoothstep(0.5, 1.1, p.y));
        c = mix(c, evoLin(vec3(0.4, 0.37, 0.32)), 0.4 * (1.0 - smoothstep(0.0, 0.16, p.y + n2 * 0.07)));
      }
      if (seed > 0.5 && seed < 1.5 && p.y > high - 0.035) c = evoLin(vec3(0.16, 0.25, 0.27));
      return c;
    }
    if (kind < 2.5) {
      // Terrazzo: chips of marble in grey cement, polished by feet along the
      // middle of every step and never swept right into the corners.
      vec2 q = p * 62.0 + seed * 11.0;
      vec2 id = floor(q);
      vec2 off = vec2(evoHash(id), evoHash(id + 7.0)) * 0.5 + 0.25;
      float chip = 1.0 - smoothstep(0.2, 0.34, length(fract(q) - off) * (0.8 + 0.7 * evoHash(id + 3.0)));
      float near = 1.0 - smoothstep(0.004, 0.02, aa);
      float tone = evoHash(id + 13.0);
      vec3 stone = tone < 0.35 ? vec3(0.62, 0.6, 0.55) : tone < 0.6 ? vec3(0.07, 0.07, 0.075) : tone < 0.8 ? vec3(0.36, 0.2, 0.12) : vec3(0.3, 0.33, 0.28);
      vec3 c = tint * (0.8 + 0.22 * n1 + 0.08 * n2);
      c = mix(c, stone, chip * 0.62 * near);
      float edge = seed > 29.5 ? 0.0 : 1.0;
      float worn = smoothstep(0.1, 0.5, p.x / vQuad.x) * smoothstep(0.1, 0.5, 1.0 - p.x / vQuad.x);
      c *= 1.0 + 0.16 * worn * edge;
      evoShine = 0.16 + 0.3 * worn * edge;
      // The nosing, gone pale, and a chip out of it here and there.
      float nose = (1.0 - smoothstep(0.012, 0.03, p.y)) * edge;
      c = mix(c, tint * 1.25, nose * 0.5);
      c = mix(c, evoLin(vec3(0.3, 0.28, 0.25)), 0.5 * smoothstep(0.55, 0.9, evoNoise(p * vec2(5.0, 9.0) + seed)) * (1.0 - worn) * (seed > 29.5 ? 1.0 : 0.6));
      evoHigh = n2 * 0.08 - nose * 0.25 * step(0.72, evoNoise(vec2(p.x * 14.0, seed)));
      return c;
    }
    if (kind < 3.5) {
      evoShine = 0.45;
      evoHigh = n3 * 0.05 + n2 * 0.08;
      vec3 c = tint * (0.86 + 0.16 * n1) * (0.95 + 0.08 * n3);
      return mix(c, c * 0.6, 0.5 * smoothstep(0.68, 0.9, evoNoise(p * vec2(3.0, 22.0) + seed)));
    }
    if (kind < 4.5) {
      evoShine = 0.6;
      return tint * (0.85 + 0.3 * evoNoise(vec2(p.y * 3.0, p.x * 30.0)));
    }
    if (kind < 5.5) {
      // Leatherette over wadding, pulled in by brass tacks.
      vec2 q = vec2(p.x + p.y, p.x - p.y) / 0.16;
      vec2 c = abs(fract(q) - 0.5);
      float bulge = (0.5 - c.x) * (0.5 - c.y) * 4.0;
      vec2 tack = fract(q + 0.5) - 0.5;
      float brass = 1.0 - smoothstep(0.05, 0.08, length(tack));
      evoHigh = sqrt(max(bulge, 0.0)) * 2.2;
      evoShine = 0.4 + brass * 0.5;
      return mix(tint * (0.6 + 0.6 * bulge) * (0.9 + 0.2 * n3), evoLin(vec3(0.72, 0.55, 0.25)), brass);
    }
    if (kind < 6.5) {
      // A board pressed to look like joinery: two long panels, one over the other.
      vec2 s = vec2(vQuad.x, high);
      float grain = evoNoise(vec2(p.x * 60.0 + 4.0 * evoNoise(p * 2.0), p.y * 1.7) + seed * 9.0);
      vec3 c = tint * (0.74 + 0.4 * grain);
      evoShine = 0.28;
      if (high > 1.0) {
        vec2 q = abs(vec2(p.x - s.x * 0.5, p.y < s.y * 0.44 ? p.y - s.y * 0.25 : p.y - s.y * 0.7));
        vec2 size = vec2(s.x * 0.33, p.y < s.y * 0.44 ? s.y * 0.15 : s.y * 0.2);
        float rim = max(q.x - size.x, q.y - size.y);
        evoHigh = 1.6 * (smoothstep(-0.05, -0.015, rim) - smoothstep(0.0, 0.03, rim));
        c *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.012, abs(rim)));
      }
      return c;
    }
    if (kind < 7.5) {
      evoGlow = (vQuad.w > 0.5 && vQuad.w < 1.5 ? vec3(1.0, 0.82, 0.6) : COLD) * 3.6;
      return vec3(0.8);
    }
    if (kind < 8.5) {
      // The hall's tiles: two colours, corner to corner, worn and some of them cracked.
      vec2 q = p / 0.15;
      vec2 id = floor(q);
      float each = evoHash(id + seed);
      vec3 c = mod(id.x + id.y, 2.0) < 0.5 ? evoLin(vec3(0.46, 0.26, 0.19)) : evoLin(vec3(0.68, 0.62, 0.5));
      vec2 m = abs(fract(q) - 0.5);
      if (m.x + m.y < 0.26) c = mix(c, evoLin(vec3(0.3, 0.33, 0.34)), 0.8 * (1.0 - smoothstep(0.03, 0.09, aa)));
      float grout = max(evoRule(q.x, 0.05, aa / 0.15), evoRule(q.y, 0.05, aa / 0.15));
      evoHigh = -grout * 0.5 + each * 0.2;
      evoShine = 0.34;
      return mix(c * (0.75 + 0.3 * each) * (0.85 + 0.2 * n1), vec3(0.06, 0.055, 0.05), grout * 0.8);
    }
    if (kind < 9.5) {
      // Wallpaper, printed in stripes with a sprig in every other one, and its seams.
      float stripe = p.x / 0.105;
      float broad = step(0.5, fract(stripe));
      vec2 q = vec2(fract(stripe) * 2.0 - broad, fract(p.y / 0.21 + 0.5 * mod(floor(stripe), 2.0)));
      float sprig = (1.0 - broad) * (1.0 - smoothstep(0.16, 0.2, length((q - 0.5) * vec2(0.55, 1.0)) * (1.0 + 0.5 * cos(5.0 * atan(q.y - 0.5, q.x - 0.5)))));
      float near = 1.0 - smoothstep(0.02, 0.06, aa);
      evoHigh = (sprig * 0.3 + n3 * 0.1) * near;
      vec3 c = tint * (0.97 + 0.06 * broad) * (0.95 + 0.07 * n1);
      return mix(c, c * vec3(0.8, 0.84, 0.72), sprig * near * 0.55 + 0.1 * (1.0 - near)) * (1.0 - 0.12 * evoRule(p.x / 0.53, 0.006, aa / 0.53));
    }
    if (kind < 10.5) {
      // Parquet laid in a herringbone: five of a plank's widths to its length.
      const float LONG = 5.0;
      vec2 q = p / 0.075;
      vec2 c = floor(q);
      float k = mod(c.x - c.y, LONG * 2.0);
      bool flat_ = k < LONG;
      vec2 id = flat_ ? vec2(c.x - k, c.y) : vec2(c.x, c.y - (LONG * 2.0 - 1.0 - k));
      vec2 at = flat_ ? vec2(q.x - id.x, q.y - c.y) : vec2(q.y - id.y, q.x - c.x);
      float each = evoHash(id + (flat_ ? 0.0 : 57.0));
      float grain = evoNoise(vec2(at.x * 1.3 + each * 40.0, at.y * 9.0 + each * 17.0)) * 0.6 + evoNoise(vec2(at.x * 4.0, at.y * 24.0 + each * 9.0)) * 0.4;
      float px = aa / 0.075;
      float seam = max(evoRule(at.y, 0.07, px), max(1.0 - smoothstep(0.02, 0.05 + px, at.x), 1.0 - smoothstep(0.02, 0.05 + px, LONG - at.x)) * (1.0 - smoothstep(0.3, 0.8, px)));
      evoHigh = -seam * 0.35 + each * 0.1;
      evoShine = 0.5 * (0.7 + 0.3 * n1);
      // What stands on it keeps the light off it.
      vec2 desk = max(abs(w.xz - vec2(${ROOM.desk.x.toFixed(2)}, ${ROOM.desk.z.toFixed(2)})) - vec2(0.95, 0.3), 0.0);
      vec2 chair = w.xz - vec2(${SEAT.x.toFixed(2)}, ${SEAT.z.toFixed(2)});
      evoShade = (1.0 - 0.62 * exp(-dot(desk, desk) * 14.0)) * (1.0 - 0.55 * exp(-dot(chair, chair) * 5.0));
      return tint * (0.62 + 0.3 * each + 0.34 * grain) * (1.0 - 0.7 * seam);
    }
    if (kind < 11.5) {
      float wide = seed > 19.5 ? 2.0 : 1.0;
      vec2 cell = vec2(mod(seed, ${LABELS.columns.toFixed(1)}), floor(seed / ${LABELS.columns.toFixed(1)}));
      vec2 at = vec2(p.x / vQuad.x * wide, 1.0 - p.y / high);
      vec4 ink = texture2D(uLabels, vec2((cell.x + at.x) / ${LABELS.columns.toFixed(1)}, 1.0 - (cell.y + at.y) / ${LABELS.rows.toFixed(1)}));
      // Paint on a wall is not all there any more; enamel and paper are.
      float there = ink.a * (seed < 3.5 || (seed > 17.5 && seed < 18.5) ? 0.82 - 0.5 * smoothstep(0.62, 0.8, evoNoise(p * 60.0) * 0.6 + n2 * 0.4) : 1.0);
      if (there < 0.45) discard;
      evoShine = seed > 3.5 && seed < 15.5 ? 0.5 : 0.06;
      return ink.rgb / max(ink.a, 0.01) * 0.92;
    }
    if (kind < 12.5) {
      evoHigh = n2 * 0.3 + n3 * 0.2;
      vec3 c = tint * (0.8 + 0.2 * n1 + 0.1 * n3);
      c = mix(c, evoLin(vec3(0.3, 0.27, 0.23)), 0.5 * (1.0 - smoothstep(0.0, 0.5, w.y + n2 * 0.2)));
      return c * (1.0 - 0.3 * evoRule(p.x / 3.2, 0.006, aa / 3.2));
    }
    if (kind < 13.5) {
      float weave = evoNoise(p * vec2(260.0, 120.0));
      evoHigh = weave * 0.12;
      return tint * (0.8 + 0.2 * weave) * (0.9 + 0.14 * n2);
    }
    if (kind < 14.5) {
      vec2 q = p * 15.0 + seed * 3.7;
      vec2 id = floor(q);
      vec2 at = fract(q) - 0.5 + (vec2(evoHash(id), evoHash(id + 5.0)) - 0.5) * 0.5;
      float there = evoHash(id + 9.0) * 0.6 + 0.75 - length((p / vQuad.xy - vec2(0.5, 0.55)) * vec2(1.6, 1.5));
      if (length(at * vec2(1.0, 1.3)) > 0.5 || there < 0.42) discard;
      // A few of them are flowers.
      vec3 c = evoHash(id + 31.0) < 0.13 && p.y > high * 0.5 ? evoLin(vec3(0.82, 0.2, 0.24)) : tint * (0.6 + 0.9 * evoHash(id + 2.0));
      evoShine = 0.12;
      return c;
    }
    if (kind < 15.5) {
      // A suzani: rosettes sewn in silk on cotton, big ones down the middle and small ones round the border.
      vec2 s = vQuad.xy;
      vec2 c = p - s * 0.5;
      float stitch = 0.86 + 0.28 * evoNoise(p * vec2(34.0, 260.0));
      vec3 cotton = tint * (0.92 + 0.1 * evoNoise(p * 240.0));
      vec2 rim = s * 0.5 - abs(c);
      float border = 0.2;
      vec4 sewn = vec4(0.0);
      if (min(rim.x, rim.y) < border) {
        float along = rim.x < rim.y ? c.y : c.x;
        float steps = 0.21;
        vec2 q = vec2((fract(along / steps) - 0.5) * steps, min(rim.x, rim.y) - border * 0.5);
        sewn = evoRosette(q, 0.07, 6.0, fract(floor(along / steps) * 0.5));
        if (abs(min(rim.x, rim.y) - border + 0.012) < 0.012) sewn = vec4(evoLin(vec3(0.34, 0.06, 0.11)), 1.0);
      } else {
        vec2 g = vec2(0.62, 0.48);
        vec2 q = (fract(c / g + 0.5) - 0.5) * g;
        sewn = evoRosette(q, 0.19, 12.0, fract(dot(floor(c / g + 0.5), vec2(0.5, 0.5))));
        // Vines between them.
        if (sewn.a < 0.5) {
          vec2 v = (fract(c / g) - 0.5) * g;
          float vine = abs(length(v) - 0.085 - 0.02 * sin(atan(v.y, v.x) * 4.0));
          if (vine < 0.009) sewn = vec4(evoLin(vec3(0.2, 0.3, 0.16)), 1.0);
          if (length(v) < 0.035) sewn = vec4(evoLin(vec3(0.62, 0.1, 0.12)), 1.0);
        }
      }
      evoHigh = sewn.a * 0.35 + stitch * 0.1;
      evoShine = sewn.a * 0.22;
      return mix(cotton, sewn.rgb * stitch, sewn.a);
    }
    // A rug: rows of guls on red, inside three borders.
    vec2 s = vQuad.xy;
    vec2 rim = min(p, s - p);
    float edge = min(rim.x, rim.y);
    vec3 black = evoLin(vec3(0.1, 0.07, 0.09));
    vec3 bone = evoLin(vec3(0.78, 0.68, 0.5));
    vec3 rust = evoLin(vec3(0.66, 0.27, 0.14));
    vec3 c = tint;
    if (edge < 0.3) {
      float along = rim.x < rim.y ? p.y : p.x;
      float band = edge < 0.05 ? 0.0 : edge < 0.12 ? 1.0 : edge < 0.24 ? 2.0 : 1.0;
      c = band < 0.5 ? black : band < 1.5 ? (fract(along / 0.07) < 0.5 ? bone : rust) : (abs(fract(along / 0.16) - 0.5) + abs((edge - 0.18) / 0.16) < 0.32 ? bone : tint * 0.7);
    } else {
      vec2 g = vec2(0.36, 0.26);
      vec2 row = vec2(0.5 * mod(floor(p.y / g.y), 2.0), 0.0);
      vec2 q = abs(fract(p / g + row) - 0.5) * g;
      float oct = max(max(q.x / 0.13, q.y / 0.095), (q.x + q.y) / 0.16);
      c = oct < 0.28 ? rust : oct < 0.42 ? bone : oct < 0.85 ? (q.x * 0.095 > q.y * 0.13 ? black : rust) : oct < 1.0 ? bone : tint;
    }
    float pile = evoNoise(p * 190.0);
    evoHigh = pile * 0.4;
    vec2 chair = w.xz - vec2(${SEAT.x.toFixed(2)}, ${SEAT.z.toFixed(2)});
    evoShade = 1.0 - 0.55 * exp(-dot(chair, chair) * 5.0);
    return c * (0.75 + 0.4 * pile);
  }

  // One lamp on a surface: what comes off it every way, and the shine of it. 'power' already over pi.
  vec3 evoLamp(vec3 to, float decay, vec3 color, float power, vec3 albedo, vec3 n, vec3 view, float occ) {
    float far = length(to);
    vec3 l = to / max(far, 1e-3);
    float on = max(dot(n, l), 0.0);
    float fall = power / (pow(far, decay) + 0.06);
    vec3 halfway = normalize(l - view);
    float spark = pow(max(dot(n, halfway), 0.0), mix(12.0, 190.0, evoShine)) * evoShine * (0.25 + 1.4 * evoShine) * step(0.001, on);
    return color * fall * (albedo * on * occ + spark);
  }

  void main() {
    float kind = vMade.x;
    vec2 p = vMade.yz;
    float zone = vQuad.w;
    vec3 n = normalize(vNormal);
    vec3 view = normalize(vEvoWorld - cameraPosition);
    // Cloth and leaves are looked at from both sides.
    if (kind > 12.5 && kind < 14.5 && dot(n, view) > 0.0) n = -n;
    vec3 flat_ = n;
    vec3 albedo = evoSurface(kind, p, vMade.w, evoLin(vTint));
    n = evoBump(vEvoWorld, n, evoHigh, uBump * 0.3 * (1.0 - smoothstep(3.0, 9.0, length(vEvoWorld - cameraPosition))));

    // Less light gets into a corner.
    float bits = vQuad.z + 0.5;
    vec4 has = vec4(step(1.0, mod(bits, 2.0)), step(2.0, mod(bits, 4.0)), step(4.0, mod(bits, 8.0)), step(8.0, mod(bits, 16.0)));
    float reach = min(0.34, vQuad.y * 0.45) + 0.001;
    vec4 nook = has * exp(-max(vec4(p.y, vQuad.y - p.y, p.x, vQuad.x - p.x), 0.0) / vec4(reach, reach, 0.34, 0.34));
    float occ = (1.0 - 0.46 * nook.x) * (1.0 - 0.34 * nook.y) * (1.0 - 0.4 * nook.z) * (1.0 - 0.4 * nook.w) * evoShade;

    vec3 lit;
    if (zone < 0.5) {
      // A lamp to every landing, and what gets down the well from the one above and up from the one below.
      lit = albedo * occ * vec3(0.1, 0.105, 0.11);
      for (int i = 1; i <= 4; i++) {
        float y = ${floorAt(1).toFixed(3)} + float(i - 1) * 2.9;
        // Past the edge of the landing above it, its light goes up at the slant that edge lets it.
        float out_ = max(vEvoWorld.z - ${f1(STAIRS.landing)}, 0.0);
        float lid = y + 2.7 + 0.155 * out_;
        float gets = smoothstep(y - 2.5, y - 0.7, vEvoWorld.y) * (1.0 - smoothstep(lid - 0.02 - 0.12 * out_, lid + 0.02 + 0.12 * out_, vEvoWorld.y));
        if (gets < 0.002) continue;
        lit += gets * evoLamp(${v3(STAIRS.middle, 0, STAIRS.landing - 0.9)} + vec3(0.0, y + 2.56, 0.0) - vEvoWorld, 1.8, COLD, 1.5, albedo, n, view, occ);
      }
      // The one over the hall, under the first half landing.
      if (vEvoWorld.y < ${(floorAt(1) + 1.26).toFixed(2)}) lit += evoLamp(${v3(STAIRS.middle + 0.5, floorAt(1) + 1.12, STAIRS.half + 0.6)} - vEvoWorld, 1.8, COLD, 0.85, albedo, n, view, occ) * step(${(STAIRS.landing - 0.1).toFixed(2)}, vEvoWorld.z);
      // The street, through the window on each half landing.
      for (int i = 0; i < 2; i++) {
        vec3 to = ${v3(STAIRS.middle, floorAt(1) + 1.45 + 1.6, STAIRS.front + 0.15)} + vec3(0.0, float(i) * 2.9, 0.0) - vEvoWorld;
        float far = dot(to, to);
        if (far < 14.0) lit += albedo * occ * vec3(1.0, 0.62, 0.3) * max(dot(n, to), 0.0) * max(to.z, 0.0) / (far * far + 0.3) * 0.34 * uLamps * (1.0 - smoothstep(6.0, 14.0, far));
      }
      // And out of the flat, as its door is opened: a warm slab of it across the landing.
      if (uOpen > 0.001 && vEvoWorld.y > ${(floorAt(3) - 1.6).toFixed(2)} && vEvoWorld.y < ${(floorAt(3) + 2.68).toFixed(2)}) {
        vec3 to = ${v3(STAIRS.x1 + 0.3, floorAt(3) + 1.25, DOORS.flat.z)} - vEvoWorld;
        float far = dot(to, to);
        lit += albedo * occ * WARM * max(dot(n, to), 0.0) * max(to.x, 0.0) / (far * far + 0.4) * 2.6 * uOpen;
      }
    } else if (zone < 1.5) {
      // One warm lamp, what it sends back off the walls and the ceiling, and the screen's own light.
      float ceiling = smoothstep(${(ROOM.floor + 1.2).toFixed(2)}, ${(ROOM.floor + ROOM.height).toFixed(2)}, vEvoWorld.y);
      lit = albedo * occ * vec3(0.3, 0.21, 0.135) * (0.75 + 0.35 * ceiling + 0.25 * max(-flat_.y, 0.0));
      lit += evoLamp(${v3(PENDANT.x, PENDANT.y, PENDANT.z)} - vEvoWorld, ${PENDANT.decay.toFixed(1)}, WARM, ${(PENDANT.power / Math.PI).toFixed(2)}, albedo, n, view, mix(occ, 1.0, 0.25));
      lit += evoLamp(${v3(SCREEN.x, SCREEN.y, SCREEN.z - 0.3)} - vEvoWorld, 2.0, vec3(0.5, 0.62, 1.0), 0.16, albedo, n, view, occ);
      // The shade throws a cooler, paler ring on the ceiling over it.
      vec2 over = vEvoWorld.xz - vec2(${PENDANT.x.toFixed(2)}, ${PENDANT.z.toFixed(2)});
      lit += albedo * WARM * max(-flat_.y, 0.0) * 0.35 * exp(-dot(over, over) * 0.9);
    } else {
      lit = evoDaylight(albedo, n, view, evoShine * 0.5, 1.0);
      lit += albedo * (evoStreetLight(vEvoWorld, n, 0.2) * 0.42 + vec3(1.0, 0.74, 0.46) * 0.1) * uLamps;
      // Its own lamp, under the canopy, comes on with the street's.
      lit += evoLamp(${v3(DOORS.street.x, STAIRS.hall + DOORS.street.high + 0.22, HOME.front + 0.5)} - vEvoWorld, 1.9, vec3(1.0, 0.86, 0.66), 1.25, albedo, n, view, 1.0) * uLamps;
      if (kind > 6.5 && kind < 7.5) evoGlow *= uLamps;
    }
    lit += evoGlow;
    gl_FragColor = vec4(zone > 1.5 ? evoAir(lit) : lit, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Glass at night, from the lit side of it: the street through it, and over that the room looking back. */
const GLASS_FRAG = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vTint;
  varying vec4 vMade;
  varying vec4 vQuad;
  ${LIGHT_PARS}
  void main() {
    vec3 n = normalize(vNormal);
    vec3 view = normalize(vEvoWorld - cameraPosition);
    float shown = 0.07 + 0.9 * pow(1.0 - abs(dot(view, n)), 4.0);
    vec3 back = reflect(view, n);
    bool room = vQuad.w > 0.5;
    vec3 lamp = room ? ${v3(PENDANT.x, PENDANT.y, PENDANT.z)} : vec3(${STAIRS.middle.toFixed(2)}, vEvoWorld.y + 0.6, ${(STAIRS.landing - 0.9).toFixed(2)});
    vec3 to = lamp - vEvoWorld;
    float miss = length(to - back * dot(to, back));
    vec3 c = room ? vec3(0.36, 0.23, 0.13) : vec3(0.2, 0.22, 0.23);
    c *= 0.6 + 0.5 * smoothstep(-0.3, 0.6, back.y);
    c += (room ? vec3(3.4, 2.5, 1.6) : vec3(2.4)) * (1.0 - smoothstep(0.1, 0.2, miss)) + c * exp(-miss * miss * 2.0);
    gl_FragColor = vec4(c, shown);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** The panes of the two windows on the stairs and the two in the room. */
export function buildGlass(): Rooms {
  const m = new Rooms()
  const pane = (x: number, y: number, half: number, sill: number, high: number) => {
    const on = m.plane(x, y, STAIRS.front + 0.12, [0, -1])
    m.sheet(on, -half + 0.04, sill + 0.04, half - 0.04, sill + high - 0.04, 0, 0, WHITE)
  }
  m.enter(ZONE.stairs)
  for (const storey of [1, 2]) pane(STAIRS.middle, floorAt(storey) + 1.45, 0.66, 0.95, 1.32)
  m.enter(ZONE.room)
  for (const x of ROOM.windows) pane(x, ROOM.floor, ROOM.window.wide / 2, ROOM.window.sill, ROOM.window.high)
  return m
}

const finite = (value: number, fallback = 0): number => (Number.isFinite(value) ? value : fallback)

export function createStairs(air: Air, bump: number): Part {
  const root = new Group()
  const disposers: (() => void)[] = []
  const keep = <T extends { dispose(): void }>(thing: T): T => {
    disposers.push(() => thing.dispose())
    return thing
  }
  const labels = keep(new CanvasTexture(drawLabels()))
  labels.colorSpace = SRGBColorSpace
  labels.minFilter = LinearMipmapLinearFilter
  labels.anisotropy = 4
  const open = { value: 0 }
  const shared = {
    uLamps: { value: 0 },
    uTime: { value: 0 },
    uLight: { value: new Color() },
    uLightDir: { value: new Vector3(0, 1, 0) },
    uAmbient: { value: new Color() },
    uHaze: air.uHaze,
    uGlow: air.uGlow,
    uSunDir: air.uSunDir,
    uAir: air.uAir,
    uZenith: air.uZenith,
    uHorizon: air.uHorizon,
    uLabels: { value: labels },
    uBump: { value: bump },
    uOpen: open,
  }
  const material = keep(new ShaderMaterial({ uniforms: shared, vertexShader: INSIDE_VERT, fragmentShader: `${AIR_PARS}\n${INSIDE_FRAG}` }))
  // Cloth and leaves have two sides and everything else has one, which is what the walls' backs rely on.
  const add = (geometry: BufferGeometry, of: ShaderMaterial = material): Mesh => {
    const mesh = new Mesh(keep(geometry), of)
    mesh.frustumCulled = false
    root.add(mesh)
    return mesh
  }
  const front = add(buildEntrance().geometry())
  const inside = add(buildInside().geometry())
  const streetDoor = add(streetLeaf().geometry())
  streetDoor.position.set(DOORS.street.x + DOORS.street.wide / 2, STAIRS.hall, HOME.front - 0.03)
  const flatDoor = add(flatLeaf().geometry())
  flatDoor.position.set(DOORS.flat.x + 0.02, floorAt(DOORS.flat.storey), DOORS.flat.z - DOORS.flat.wide / 2)
  const glass = add(buildGlass().geometry(), keep(new ShaderMaterial({ uniforms: shared, vertexShader: INSIDE_VERT, fragmentShader: `${AIR_PARS}\n${GLASS_FRAG}`, transparent: true, depthWrite: false })))
  glass.renderOrder = 8
  // Before the city: from in here nearly all of it is behind a wall.
  inside.renderOrder = -1

  const toLight = new Vector3()
  return {
    object: root,
    update(beat: Beat) {
      const seen = beat.stage.city > 0.9
      root.visible = seen
      if (!seen) return
      const doors = doorsAt(beat.p)
      const within = doors.street > 0
      for (const mesh of [inside, flatDoor, glass]) mesh.visible = within
      streetDoor.rotation.y = -1.62 * doors.street
      flatDoor.rotation.y = 1.66 * doors.flat
      open.value = Math.sin((Math.min(1, doors.flat) * Math.PI) / 2)
      front.visible = beat.camera.position.z > HOME.front - 1
      shared.uLamps.value = finite(beat.lamps)
      shared.uTime.value = finite(beat.t)
      shared.uLight.value.copy(beat.light)
      shared.uAmbient.value.copy(beat.ambient)
      const { sky } = beat
      const bySun = sky.elevation > -3
      toLight.set(finite(bySun ? sky.sx : sky.mx), Math.max(finite(bySun ? sky.sy : sky.my), 0.06), finite(bySun ? sky.sz : sky.mz))
      if (toLight.lengthSq() > 1e-8) shared.uLightDir.value.copy(toLight.normalize())
    },
    dispose() {
      for (const dispose of disposers) dispose()
    },
  }
}
