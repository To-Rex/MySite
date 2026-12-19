import { BufferAttribute, BufferGeometry, Vector3 } from 'three'

/**
 * What the landmarks at the end of the walk are piled up out of: the colours,
 * the kinds of surface, and the pile itself. The tower (`evoTower.ts`), the
 * mosque (`evoMosque.ts`) and the rest of the square (`evoTashkent.ts`) all go
 * into one of these, and so into one mesh and one program.
 */

export type Tint = readonly [number, number, number]
export type Profile = readonly (readonly [number, number])[]
export type Point = readonly [number, number, number]

/** A colour written the way it is seen, as the linear light the shader works in. */
export const lin = (r: number, g: number, b: number): Tint => [r ** 2.2, g ** 2.2, b ** 2.2]
export const glsl = ([r, g, b]: Tint): string => `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`

export const MARBLE = lin(0.93, 0.915, 0.87)
export const GRANITE = lin(0.5, 0.49, 0.47)
export const PAVING = lin(0.62, 0.6, 0.55)
export const ROOF = lin(0.6, 0.59, 0.56)
export const STEEL = lin(0.74, 0.76, 0.78)
export const CONCRETE = lin(0.62, 0.61, 0.58)
export const GOLD = lin(0.86, 0.64, 0.2)
export const POLE = lin(0.8, 0.81, 0.83)
export const CASE = lin(0.1, 0.1, 0.11)
export const TURQUOISE = lin(0.13, 0.62, 0.66)
export const RED = lin(0.8, 0.12, 0.08)

/** What a surface is: the fragment shader draws each its own way. */
export const SURFACE = {
  stone: 0,
  /** Marble in courses. */
  marble: 1,
  /** Glazed tile: `extra` is the pattern, 0 stars and strapwork, 1 a scroll of leaves. */
  tile: 2,
  dome: 3,
  /** The tile over an arch, up to the frame round it. `u` from the middle of the arch; `extra` is where it springs. */
  spandrel: 4,
  minaret: 5,
  shaft: 6,
  beacon: 7,
  signal: 8,
  /** The back of a niche: a pierced screen with a lit room behind it. `u` from the middle, `extra` where the arch springs. */
  window: 9,
  door: 10,
  /** The stalactites of the portal's vault: `u` in cells, `v` up the tier, `extra` how deep in. */
  vault: 11,
  column: 12,
  /** A moulding held out on little arches. */
  cornice: 13,
  /** The inside of an opening: `u` round it, `v` how far in, `extra` how much light comes from behind. */
  jamb: 14,
  /** One of the tower's legs. */
  leg: 15,
} as const
/** What lights a thing after dark: the street and the square's lanterns, the mosque's floodlights, the tower's. */
export const FLOOD = { street: 0, mosque: 1, tower: 2 } as const

/**
 * A pile of surfaces, put up in the world's own coordinates.
 *
 * Every vertex carries what it is (`surface`: kind, then where on that surface
 * it is — metres along and up for a wall, the way round and metres up for
 * anything turned — and one number more), how big the surface is (`dim`), a
 * colour, and when it rises out of the ground as the city is built.
 */
export class Mass {
  readonly position: number[] = []
  readonly normal: number[] = []
  readonly surface: number[] = []
  readonly dim: number[] = []
  readonly tint: number[] = []
  readonly grow: number[] = []
  readonly index: number[] = []
  private base = 0
  private height = 1
  private delay = 0
  private span = 0.3
  private flood: number = FLOOD.street

  /**
   * Whatever is put up after this comes up out of the ground at `base` —
   * `height` of it, all told — between `delay` and `delay + span` of the
   * city's own rising.
   */
  rising(base: number, height: number, delay: number, span: number, flood: number): this {
    this.base = base
    this.height = height
    this.delay = delay
    this.span = span
    this.flood = flood
    return this
  }

  private put(x: number, y: number, z: number, nx: number, ny: number, nz: number, kind: number, u: number, v: number, extra: number, wide: number, high: number, tint: Tint): number {
    const n = this.position.length / 3
    this.position.push(x, y, z)
    this.normal.push(nx, ny, nz)
    this.surface.push(kind, u, v, extra)
    this.dim.push(wide, high, this.flood)
    this.tint.push(tint[0], tint[1], tint[2])
    this.grow.push(this.base, this.height, this.delay, this.span)
    return n
  }

  /**
   * Four corners in order round it. `towards` is the side it is seen from —
   * the corners may be given either way round — and where `round` is given,
   * a normal for each corner, the surface is shaded as a curve.
   */
  quad(corners: readonly [Point, Point, Point, Point], uvs: readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]], towards: Point, kind: number, tint: Tint, extra = 0, wide = 1, high = 1, round?: readonly [Point, Point, Point, Point]): void {
    const [p, q, r, s] = corners
    // Across the diagonals, so that a corner come to a point does not matter.
    const ax = r[0] - p[0]
    const ay = r[1] - p[1]
    const az = r[2] - p[2]
    const bx = s[0] - q[0]
    const by = s[1] - q[1]
    const bz = s[2] - q[2]
    let nx = ay * bz - az * by
    let ny = az * bx - ax * bz
    let nz = ax * by - ay * bx
    const length = Math.hypot(nx, ny, nz) || 1
    const side = nx * towards[0] + ny * towards[1] + nz * towards[2] < 0 ? -1 : 1
    nx *= side / length
    ny *= side / length
    nz *= side / length
    const at = corners.map(([x, y, z], i) => {
      const n = round?.[i] ?? [nx, ny, nz]
      return this.put(x, y, z, n[0], n[1], n[2], kind, uvs[i]![0], uvs[i]![1], extra, wide, high, tint)
    }) as [number, number, number, number]
    if (side > 0) this.index.push(at[0], at[1], at[2], at[0], at[2], at[3])
    else this.index.push(at[0], at[2], at[1], at[0], at[3], at[2])
  }

  /** An upright wall from one point of the ground to another; it faces the left of that line, seen from above with +x right and +z down. */
  wall(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, kind: number, tint: Tint, extra = 0): void {
    const dx = x1 - x0
    const dz = z1 - z0
    const length = Math.hypot(dx, dz) || 1
    const nx = -dz / length
    const nz = dx / length
    const high = y1 - y0
    const a = this.put(x0, y0, z0, nx, 0, nz, kind, 0, 0, extra, length, high, tint)
    const b = this.put(x1, y0, z1, nx, 0, nz, kind, length, 0, extra, length, high, tint)
    const c = this.put(x1, y1, z1, nx, 0, nz, kind, length, high, extra, length, high, tint)
    const d = this.put(x0, y1, z0, nx, 0, nz, kind, 0, high, extra, length, high, tint)
    this.index.push(a, b, c, a, c, d)
  }

  /** A level surface, facing up. */
  slab(x0: number, z0: number, x1: number, z1: number, y: number, tint: Tint, extra = 0): void {
    const wide = x1 - x0
    const deep = z1 - z0
    const a = this.put(x0, y, z1, 0, 1, 0, SURFACE.stone, 0, 0, extra, wide, deep, tint)
    const b = this.put(x1, y, z1, 0, 1, 0, SURFACE.stone, wide, 0, extra, wide, deep, tint)
    const c = this.put(x1, y, z0, 0, 1, 0, SURFACE.stone, wide, deep, extra, wide, deep, tint)
    const d = this.put(x0, y, z0, 0, 1, 0, SURFACE.stone, 0, deep, extra, wide, deep, tint)
    this.index.push(a, b, c, a, c, d)
  }

  /** Four walls and a roof. `front` is what the wall towards +z is, if not what the others are. */
  box(cx: number, cz: number, wide: number, deep: number, y0: number, y1: number, kind: number, tint: Tint, roof: Tint, front: number = kind, extra = 0): void {
    const x0 = cx - wide / 2
    const x1 = cx + wide / 2
    const z0 = cz - deep / 2
    const z1 = cz + deep / 2
    this.wall(x0, z1, x1, z1, y0, y1, front, tint, extra)
    this.wall(x1, z1, x1, z0, y0, y1, kind, tint, extra)
    this.wall(x1, z0, x0, z0, y0, y1, kind, tint, extra)
    this.wall(x0, z0, x0, z1, y0, y1, kind, tint, extra)
    this.slab(x0, z0, x1, z1, y1, roof)
  }

  /**
   * A profile turned about an upright axis: `[radius, height]` pairs from the
   * bottom up, heights from `y0`. `crisp` keeps every corner of the profile a
   * corner; without it the surface is one curve, as a dome is. `ribs` swells
   * it into that many ribs, each standing out by that share of the radius.
   */
  lathe(cx: number, cz: number, y0: number, profile: Profile, segments: number, kind: number, tint: Tint, options: { crisp?: boolean; extra?: number; ribs?: { count: number; depth: number } } = {}): void {
    const extra = options.extra ?? 0
    const last = profile.length - 1
    const high = profile[last]![1] - profile[0]![1]
    const widest = Math.max(...profile.map(([r]) => r))
    const ring = (r: number, y: number, nr: number, ny: number): number => {
      const first = this.position.length / 3
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2
        const c = Math.cos(a)
        const s = Math.sin(a)
        if (!options.ribs) {
          this.put(cx + r * c, y0 + y, cz + r * s, nr * c, ny, nr * s, kind, i / segments, y, extra, widest, high, tint)
          continue
        }
        const { count, depth } = options.ribs
        const across = ((i * count) % segments) / segments
        const out = r * (1 - depth * (1 - 2 * across) ** 2)
        // Leaning towards whichever side of the rib this is; straight out at its crest and in the valley.
        const lean = across === 0 ? 0 : (4 * depth * (1 - 2 * across) * count) / (2 * Math.PI)
        const nx = nr * (c + lean * s)
        const nz = nr * (s - lean * c)
        const length = Math.hypot(nx, ny, nz) || 1
        this.put(cx + out * c, y0 + y, cz + out * s, nx / length, ny / length, nz / length, kind, i / segments, y, extra, widest, high, tint)
      }
      return first
    }
    const join = (lo: number, hi: number): void => {
      for (let i = 0; i < segments; i++) this.index.push(lo + i, hi + i, hi + i + 1, lo + i, hi + i + 1, lo + i + 1)
    }
    if (options.crisp) {
      for (let j = 0; j < last; j++) {
        const [r0, ya] = profile[j]!
        const [r1, yb] = profile[j + 1]!
        const length = Math.hypot(r1 - r0, yb - ya) || 1
        const nr = (yb - ya) / length
        const ny = -(r1 - r0) / length
        join(ring(r0, ya, nr, ny), ring(r1, yb, nr, ny))
      }
      return
    }
    const rings = profile.map(([r, y], j) => {
      const [ra, ya] = profile[Math.max(0, j - 1)]!
      const [rb, yb] = profile[Math.min(last, j + 1)]!
      const length = Math.hypot(rb - ra, yb - ya) || 1
      return ring(r, y, (yb - ya) / length, -(rb - ra) / length)
    })
    for (let j = 0; j < last; j++) join(rings[j]!, rings[j + 1]!)
  }

  /** A round bar from one point to another, as thick as `ra` at the first and `rb` at the second. */
  tube(ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number, segments: number, tint: Tint, extra = 0, kind: number = SURFACE.stone): void {
    const axis = new Vector3(bx - ax, by - ay, bz - az)
    const length = axis.length() || 1
    axis.divideScalar(length)
    const e1 = new Vector3(0, 1, 0).cross(axis)
    if (e1.lengthSq() < 1e-8) e1.set(1, 0, 0)
    e1.normalize()
    const e2 = e1.clone().cross(axis)
    const ring = (x: number, y: number, z: number, r: number, along: number): number => {
      const first = this.position.length / 3
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2
        const nx = Math.cos(a) * e1.x + Math.sin(a) * e2.x
        const ny = Math.cos(a) * e1.y + Math.sin(a) * e2.y
        const nz = Math.cos(a) * e1.z + Math.sin(a) * e2.z
        this.put(x + nx * r, y + ny * r, z + nz * r, nx, ny, nz, kind, i / segments, along, extra, Math.max(ra, rb), length, tint)
      }
      return first
    }
    const lo = ring(ax, ay, az, ra, 0)
    const hi = ring(bx, by, bz, rb, length)
    for (let i = 0; i < segments; i++) this.index.push(lo + i, hi + i, hi + i + 1, lo + i, hi + i + 1, lo + i + 1)
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3))
    geometry.setAttribute('aSurface', new BufferAttribute(new Float32Array(this.surface), 4))
    geometry.setAttribute('aDim', new BufferAttribute(new Float32Array(this.dim), 3))
    geometry.setAttribute('aTint', new BufferAttribute(new Float32Array(this.tint), 3))
    geometry.setAttribute('aGrow', new BufferAttribute(new Float32Array(this.grow), 4))
    geometry.setIndex(new BufferAttribute(new Uint32Array(this.index), 1))
    geometry.computeBoundingSphere()
    return geometry
  }
}
