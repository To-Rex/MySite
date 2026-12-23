import { describe, expect, it } from 'vitest'
import { beforeTheTower } from '@/components/three/evoCity'
import { LAND } from '@/components/three/evoLand'
import { SKYLINE_FAR, SKYLINE_NEAR, skyline } from '@/components/three/evoSkyline'
import { PLAZA } from '@/components/three/evoStreet'

describe('the rest of the city, beyond the street', () => {
  const { blocks, trees, lamps } = skyline()

  it('stands behind the rows the walk goes past, and on the land', () => {
    expect(SKYLINE_FAR).toBeLessThan(PLAZA.back)
    for (const b of blocks) {
      expect(b.z < SKYLINE_FAR + 7 || b.z > SKYLINE_NEAR - 7).toBe(true)
      expect(b.z).toBeGreaterThan(LAND.z0)
      expect(b.z).toBeLessThan(LAND.z1)
    }
    for (const t of trees) expect(t.z < PLAZA.back || t.z > SKYLINE_NEAR - 7).toBe(true)
    expect(lamps.length).toBeGreaterThan(150)
  })

  it('leaves the television tower in sight', () => {
    for (const thing of [...blocks, ...trees]) expect(beforeTheTower(thing.x, thing.z, Math.min(thing.w, thing.d) / 2)).toBe(false)
  })

  it('is a city and not a few houses, and stays cheap to draw', () => {
    expect(blocks.length).toBeGreaterThan(100)
    expect(blocks.length).toBeLessThan(400)
    expect(trees.length).toBeLessThanOrEqual(620)
    // Twelve triangles a block and eighty a tree.
    expect(blocks.length * 12 + trees.length * 80).toBeLessThan(60_000)
  })
})
