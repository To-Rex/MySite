import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { towers } from '@/components/three/evoCity'
import { DOORS, HOME, HOME_FROM, ROOM, SCREEN, SEAT, STAIRS, WHEN, doorsAt, floorAt, footfallAt, insideAt, type Footfall, type Inside } from '@/components/three/evoHome'
import { cameraAt, type Shot } from '@/components/three/evoScript'
import { OF, buildEntrance, buildGlass, buildInside, type Rooms } from '@/components/three/evoStairs'

/**
 * The end of the long walk: in at the street door of a block, up the stair to
 * the third floor, through the door of a flat and up to a screen. It is all
 * a function of how far the walk has got, so it can be walked here — into
 * every wall there is, if it were going to.
 */

const steps = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n)
const eyes = (): Inside => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, fov: 45 })

describe('the building', () => {
  it('is the block the city has there, with the stair and the flat inside it', () => {
    const [home, ...others] = towers().filter((b) => b.base > 0)
    expect(others).toHaveLength(0)
    expect(home!.x - home!.w / 2).toBeCloseTo(HOME.x0, 6)
    expect(home!.w).toBeCloseTo(HOME.width, 6)
    expect(home!.z + home!.d / 2).toBeCloseTo(HOME.front, 6)
    expect(home!.base).toBe(HOME.plinth)
    expect(home!.seed).toBe(HOME.seed)
    for (const [x0, x1, back, front, top] of [
      [STAIRS.x0, STAIRS.x1, STAIRS.back, STAIRS.front, floorAt(4)],
      [ROOM.x0, ROOM.x1, ROOM.back, ROOM.front, ROOM.floor + ROOM.height],
    ] as const) {
      expect(x0).toBeGreaterThan(HOME.x0)
      expect(x1).toBeLessThan(HOME.x0 + HOME.width)
      expect(back).toBeGreaterThan(home!.z - home!.d / 2)
      expect(front).toBeLessThan(HOME.front)
      expect(top).toBeLessThan(home!.h)
    }
    // The flat is next to the stair, its door in the wall they share, on the third floor.
    expect(DOORS.flat.x).toBe(STAIRS.x1)
    expect(DOORS.flat.storey).toBe(3)
    expect(ROOM.floor).toBe(floorAt(3))
    expect(SEAT.z).toBeLessThan(SCREEN.z)
  })

  it('is climbed by steps a person climbs', () => {
    expect(STAIRS.rise).toBeGreaterThan(0.14)
    expect(STAIRS.rise).toBeLessThan(0.19)
    // Two rises and a tread are a stride.
    expect(2 * STAIRS.rise + STAIRS.tread).toBeGreaterThan(0.56)
    expect(2 * STAIRS.rise + STAIRS.tread).toBeLessThan(0.66)
    expect(STAIRS.rise * STAIRS.steps * 2).toBeCloseTo(floorAt(2) - floorAt(1), 6)
  })
})

describe('the way in', () => {
  it('goes through no wall: by the street door, up the well of the stair, by the flat door', () => {
    const at = eyes()
    const before = insideAt(HOME_FROM, eyes())
    for (const p of steps(HOME_FROM, 1, 3000)) {
      insideAt(p, at)
      for (const value of Object.values(at)) expect(Number.isFinite(value)).toBe(true)
      expect(Math.hypot(at.x - before.x, at.y - before.y, at.z - before.z), `a jump at ${p}`).toBeLessThan(0.06)
      Object.assign(before, at)
      const street = at.z > STAIRS.front - 0.25
      const door = !street && at.x > STAIRS.x1 - 0.25 && at.x < ROOM.x0 + 0.2
      if (street) expect(Math.abs(at.x - DOORS.street.x), `at ${p}`).toBeLessThan(DOORS.street.wide / 2 - 0.2)
      else if (door) expect(Math.abs(at.z - DOORS.flat.z), `at ${p}`).toBeLessThan(DOORS.flat.wide / 2 - 0.2)
      else {
        const well = at.x < STAIRS.x1
        expect(at.x, `at ${p}`).toBeGreaterThan((well ? STAIRS.x0 : ROOM.x0) + 0.2)
        expect(at.x, `at ${p}`).toBeLessThan((well ? STAIRS.x1 : ROOM.x1) - 0.2)
        expect(at.z, `at ${p}`).toBeGreaterThan(STAIRS.back + 0.25)
        // Up on a stair or a floor, and under the next one.
        expect(at.y).toBeLessThan(floorAt(3) + ROOM.height - 0.2)
      }
    }
  })

  it('climbs, floor after floor, and never goes down till it is at the screen', () => {
    const at = eyes()
    let last = -Infinity
    const reached = new Set<number>()
    for (const p of steps(HOME_FROM, WHEN.flat, 2000)) {
      insideAt(p, at)
      expect(at.y, `at ${p}`).toBeGreaterThanOrEqual(last - 1e-6)
      last = at.y
      for (const storey of [1, 2, 3]) if (at.z < STAIRS.landing && Math.abs(at.y - floorAt(storey) - 1.6) < 0.03) reached.add(storey)
    }
    expect([...reached]).toEqual([1, 2, 3])
  })

  it('takes everything in its order, and ends on the screen', () => {
    const order = [HOME_FROM, WHEN.street, WHEN.first, WHEN.landing, WHEN.flat, WHEN.screen, WHEN.veil, 1]
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThan(order[i - 1]!)
    const at = insideAt(1, eyes())
    expect(at.x).toBeCloseTo(SCREEN.x, 2)
    expect(at.y).toBeCloseTo(SCREEN.y, 1)
    expect([at.tx, at.ty, at.tz]).toEqual([expect.closeTo(SCREEN.x, 3), expect.closeTo(SCREEN.y, 3), expect.closeTo(SCREEN.z, 3)])
  })

  it('is taken up from the street without a jump', () => {
    const step = 0.0004
    const moved = (p: number) => {
      const [a, b] = [cameraAt(p - step / 2, {} as Shot), cameraAt(p + step / 2, {} as Shot)]
      return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
    }
    expect(moved(HOME_FROM)).toBeLessThan(Math.max(moved(HOME_FROM - step), moved(HOME_FROM + step)) * 1.2)
  })

  it('finds each door shut from far off and open by the time it gets there', () => {
    expect(doorsAt(HOME_FROM - 0.01)).toEqual({ street: 0, flat: 0 })
    expect(doorsAt(WHEN.street).street).toBe(1)
    expect(doorsAt(WHEN.street).flat).toBe(0)
    expect(doorsAt(WHEN.flat).flat).toBeCloseTo(1, 2)
    const at = eyes()
    for (const p of steps(HOME_FROM, 1, 2000)) {
      insideAt(p, at)
      if (Math.abs(at.z - DOORS.street.z) < 0.9) expect(doorsAt(p).street, `at ${p}`).toBeGreaterThan(0.97)
    }
  })

  it('is walked: the eyes rise and fall a little with every step, and are still by the end', () => {
    const foot: Footfall = { steps: 0, lift: 0, sway: 0 }
    expect(footfallAt(0.5, foot)).toEqual({ steps: 0, lift: 0, sway: 0 })
    let last = 0
    let highest = 0
    for (const p of steps(HOME_FROM, 1, 4000)) {
      footfallAt(p, foot)
      expect(foot.steps).toBeGreaterThanOrEqual(last)
      last = foot.steps
      highest = Math.max(highest, Math.abs(foot.lift))
      expect(Math.abs(foot.sway)).toBeLessThan(0.03)
    }
    expect(highest).toBeGreaterThan(0.025)
    expect(highest).toBeLessThan(0.04)
    // Two storeys and a half flight of steps, and the paces between them.
    expect(last).toBeGreaterThan(36)
    expect(last).toBeLessThan(80)
    footfallAt(1, foot)
    expect(Math.abs(foot.lift) + Math.abs(foot.sway)).toBeLessThan(1e-3)
  })

  it('hands over to the page when the screen fills the frame: the stylesheet says when, too', () => {
    const css = readFileSync('src/styles/components.css', 'utf8')
    const [, from, over] = /var\(--walk\) - ([\d.]+)\) \/ ([\d.]+)\), 1\);\n\}\n\n\.evolution-captions/.exec(css) ?? []
    expect(Math.abs(Number(from) - WHEN.veil)).toBeLessThan(0.0005)
    expect(Number(from) + Number(over)).toBeLessThan(1)
  })
})

describe('what it is built of', () => {
  const built: [string, Rooms][] = [
    ['inside', buildInside()],
    ['entrance', buildEntrance()],
    ['glass', buildGlass()],
  ]
  it.each(built)('%s: sound, every surface of a kind there is, facing the way it says it does', (_name, rooms) => {
    const { position, normal, made, index } = rooms
    const count = position.length / 3
    expect(index.length / 3).toBeGreaterThan(4)
    expect(index.length / 3).toBeLessThan(60000)
    expect(position.every(Number.isFinite) && normal.every(Number.isFinite)).toBe(true)
    expect(index.every((i) => i >= 0 && i < count)).toBe(true)
    const kinds = new Set<number>(Object.values(OF))
    const stride = made.length / count
    for (let i = 0; i < count; i++) if (!kinds.has(made[i * stride]!)) throw new Error(`no kind ${made[i * stride]} at ${i}`)
    let wrong = 0
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t]! * 3, index[t + 1]! * 3, index[t + 2]! * 3]
      const u = [0, 1, 2].map((k) => position[b + k]! - position[a + k]!)
      const v = [0, 1, 2].map((k) => position[c + k]! - position[a + k]!)
      const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]
      if (Math.hypot(...n) < 1e-9) continue
      if (n.reduce((sum, value, k) => sum + value * (normal[a + k]! + normal[b + k]! + normal[c + k]!), 0) <= 0) wrong++
    }
    expect(wrong).toBe(0)
  })
})
