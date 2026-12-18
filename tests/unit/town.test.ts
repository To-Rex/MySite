import { describe, expect, it } from 'vitest'
import { towers } from '@/components/three/evoCity'
import { PLACE, groundAt } from '@/components/three/evoLand'
import { buildSite, cranes, craneUp } from '@/components/three/evoSite'
import { LANE, UNDER, buildTown, laneAt, townTrees, yards } from '@/components/three/evoTown'

/**
 * The town between the village and the city, and the sites the city is built
 * on: that the lane is left open, nobody's yard is in anybody else's, nothing
 * is taller than one storey and its roof, and all of it is finished in time.
 */

const box = (yard: ReturnType<typeof yards>[number]) => {
  const back = yard.z + yard.turn * yard.deep
  return { x0: yard.x - yard.wide / 2, x1: yard.x + yard.wide / 2, z0: Math.min(yard.z, back), z1: Math.max(yard.z, back) }
}

describe('the town', () => {
  const all = yards()

  it('is a few rows of yards, inside its own ground and out of one another', () => {
    expect(all.length).toBeGreaterThanOrEqual(18)
    const { x0, x1, z0, z1 } = PLACE.town
    all.forEach((yard, i) => {
      const a = box(yard)
      expect(a.x0).toBeGreaterThanOrEqual(x0)
      expect(a.x1).toBeLessThanOrEqual(x1 + 1e-6)
      expect(a.z0).toBeGreaterThanOrEqual(z0)
      expect(a.z1).toBeLessThanOrEqual(z1)
      for (const other of all.slice(i + 1)) {
        const b = box(other)
        expect(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 0, `yards at ${yard.x}, ${yard.z} and ${other.x}, ${other.z}`).toBe(false)
      }
    })
  })

  it('leaves the lane open, the village track running on into the street', () => {
    expect(laneAt(PLACE.city.from)).toBeCloseTo(PLACE.city.street, 6)
    for (const yard of all) {
      const { x0, x1, z0, z1 } = box(yard)
      for (let x = x0; x <= x1; x += 2) expect(laneAt(x) > z0 - LANE * 0.7 && laneAt(x) < z1 + LANE * 0.7).toBe(false)
    }
  })

  it('is one storey high, and every wall of it reaches the ground', () => {
    const { position, grow } = buildTown()
    for (let i = 0; i < position.length; i += 3) {
      expect(Number.isFinite(position[i]! + position[i + 1]! + position[i + 2]!)).toBe(true)
    }
    for (const yard of all) {
      for (const ex of [-0.5, 0.5]) for (const along of [0, 1]) expect(yard.y + UNDER).toBeLessThan(groundAt(yard.x + ex * yard.wide, yard.z + yard.turn * along * yard.deep))
      const { x0, x1, z0, z1 } = box(yard)
      // Roofs, not the aerials and chimneys on them: nothing but a bar or a stack is up there.
      let tallest = -Infinity
      for (let i = 0; i < position.length; i += 3) if (position[i]! > x0 && position[i]! < x1 && position[i + 2]! > z0 && position[i + 2]! < z1) tallest = Math.max(tallest, position[i + 1]! - yard.y)
      expect(tallest).toBeLessThan(9)
    }
    // All of it up, plaster and all, by the time the town is.
    for (let i = 0; i < grow.length; i += 4) expect(grow[i + 2]! + grow[i + 3]!).toBeLessThanOrEqual(1)
  })

  it('has its trees inside it', () => {
    for (const tree of townTrees()) {
      expect(tree.x).toBeGreaterThan(PLACE.town.x0)
      expect(tree.x).toBeLessThan(PLACE.town.x1)
    }
  })
})

describe('the building of the city', () => {
  it('has a crane by each of the first blocks, gone by the time it is done', () => {
    const all = cranes()
    expect(all.length).toBeGreaterThanOrEqual(5)
    for (const crane of all) {
      expect(craneUp(crane, 0)).toBe(0)
      expect(craneUp(crane, 1)).toBe(0)
      expect(Math.max(...Array.from({ length: 101 }, (_, i) => craneUp(crane, i / 100)))).toBeGreaterThan(0.95)
      // Beside the blocks and not in one.
      for (const block of towers()) expect(Math.abs(crane.x - block.x) < block.w / 2 && Math.abs(crane.z - block.z) < block.d / 2).toBe(false)
    }
  })

  it('has its fences up before they are cleared away', () => {
    const { position, grow } = buildSite()
    expect(position.every(Number.isFinite)).toBe(true)
    for (let i = 0; i < grow.length; i += 4) expect(grow[i + 2]! + grow[i + 3]!).toBeLessThan(0.6)
  })
})
