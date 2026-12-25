// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { tileOf, type WeaveName } from '@/components/three/menCloth'
import { extra, Under } from '@/components/three/menExtras'
import { readHead, readTables } from '@/components/three/menFigure'
import { neckOf, type WearFile } from '@/components/three/menWear'
import { CHOICES, chooseMen, menChoice } from '@/lib/men'

/** What the person of /men has at the neck and in the ears is laid on what is worn there: here it is held against the clothes' own files. */

const unzip = (name: string) => {
  const bytes = gunzipSync(readFileSync(resolve(process.cwd(), 'src/assets/men', name)))
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}
const file = readHead(unzip('head.bin.gz'))
const rest = Float32Array.from(file.part('headPosition'), (v, i) => file.low[i % 3]! + (v / 65535) * file.span)
const wearing = (name: (typeof CHOICES.clothes)[number]) => readTables<WearFile>(unzip(`wear/${name}.bin.gz`))

// The stuffs are drawn, and there is nothing here to draw with.
const pen: unknown = new Proxy({}, { get: () => () => pen, set: () => true })
vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => pen) as never)

const corners = (root: THREE.Object3D) => {
  root.updateMatrixWorld(true)
  const all: THREE.Vector3[] = []
  root.traverse((it) => {
    if (!(it instanceof THREE.Mesh)) return
    const at = (it.geometry as THREE.BufferGeometry).attributes.position!
    // Not every place of a buffer need be one that is drawn.
    for (const i of new Set((it.geometry as THREE.BufferGeometry).index!.array)) all.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(it.matrixWorld))
  })
  return all
}
const least = (all: THREE.Vector3[], of: (p: THREE.Vector3) => number) => all.reduce((low, p) => Math.min(low, of(p)), Infinity)
const share = (all: THREE.Vector3[], is: (p: THREE.Vector3) => boolean) => all.filter(is).length / all.length

describe.each(CHOICES.clothes)('with the clothes: %s', (name) => {
  const neck = neckOf(name, wearing(name))

  it('has a scarf that is wound on them, and under the chin', () => {
    const all = corners(extra('scarf', rest, neck))
    expect(all.every((p) => Number.isFinite(p.lengthSq()))).toBe(true)
    // All of it is in a hood, and out of anything else it hangs to the chest.
    const low = least(all, (p) => p.y)
    if (name === 'hoodie') expect(low).toBeGreaterThan(-32)
    else expect(low).toBeLessThan(-40)
    expect(low).toBeGreaterThan(-50)
    expect(-least(all.filter((p) => p.z > 6), (p) => -p.y)).toBeLessThan(-8.5)
    // Nothing that is worn beneath looks out of it: little of it is in that.
    const under = new Under(rest, neck.scarf)
    expect(share(all, (p) => under.off(p) < -0.5)).toBeLessThan(0.06)
  })

  it('has a chain that lies on them, or on the skin where they are open', () => {
    const all = corners(extra('chain', rest, neck))
    expect(all.length).toBeGreaterThan(2000)
    const under = new Under(rest, neck.chain)
    expect(share(all, (p) => under.off(p) < -0.2)).toBeLessThan(0.05)
    expect(share(all, (p) => under.off(p) < 1)).toBeGreaterThan(0.8)
    expect(Math.abs(least(all, (p) => p.y) - (neck.open ? -18.5 : -24))).toBeLessThan(1.6)
  })

  it('has headphones round the neck that the jaw does not meet', () => {
    const all = corners(extra('necked', rest, neck))
    const under = new Under(rest, neck.cloth)
    expect(share(all, (p) => p.y > under.below(p.x, p.z))).toBeLessThan(0.05)
    expect(share(all, (p) => under.off(p) < -0.5)).toBeLessThan(0.03)
    // The band is behind the neck, however high the collar.
    expect(least(all, (p) => p.z)).toBeLessThan(-8.5)
    expect(all.some((p) => Math.abs(p.x) < 3 && p.z > 0)).toBe(false)
  })
})

it('has a phone in each ear, one like the other', () => {
  const all = corners(extra('buds', rest, neckOf('jumper', wearing('jumper'))))
  const [left, right] = [all.filter((p) => p.x > 0), all.filter((p) => p.x < 0)]
  expect(left.length).toBe(right.length)
  for (const p of all) {
    expect(Math.abs(p.x)).toBeGreaterThan(5)
    expect(Math.abs(p.x)).toBeLessThan(11)
  }
})

it('has nobody wear two pairs of headphones', () => {
  chooseMen({ headwear: 'headphones' })
  chooseMen({ extra: 'scarf' })
  expect(menChoice().headwear).toBe('headphones')
  chooseMen({ extra: 'buds' })
  expect(menChoice().headwear).toBe('none')
  chooseMen({ headwear: 'headphones' })
  expect(menChoice().extra).toBe('none')
  chooseMen({ headwear: 'none', extra: 'necked' })
  chooseMen({ headwear: 'cap' })
  expect([menChoice().headwear, menChoice().extra]).toEqual(['cap', 'necked'])
  chooseMen({ headwear: 'none', extra: 'none' })
})

describe('the cloth', () => {
  it('is of a colour that can be another in every outfit, and other clothes come in their own', () => {
    for (const name of CHOICES.clothes) expect(wearing(name).parts.some((piece) => piece.dye || piece.name === 'wool'), name).toBe(true)
    chooseMen({ cloth: 'red' })
    chooseMen({ clothes: 'polo' })
    expect(menChoice().cloth).toBe('own')
    chooseMen({ cloth: 'navy' })
    chooseMen({ clothes: 'polo' })
    expect(menChoice().cloth).toBe('navy')
    chooseMen({ clothes: 'jumper' })
  })

  it('is drawn by the metre, and goes on past the edge of its tile', () => {
    const weaves = new Set(CHOICES.clothes.flatMap((name) => wearing(name).parts.flatMap(({ weave }) => weave ?? [])))
    expect(weaves.size).toBeGreaterThan(12)
    for (const weave of weaves as Set<WeaveName>) {
      const { data, width } = tileOf(weave).image as { data: Uint8Array; width: number }
      const shade = (x: number, y: number) => data[(y * width + x) * 4 + 2]!
      const step = (from: number, to: number) => Array.from({ length: width }, (_, y) => Math.abs(shade(from, y) - shade(to, y))).reduce((sum, v) => sum + v, 0) / width
      const inside = Array.from({ length: width - 1 }, (_, x) => step(x, x + 1))
      expect(step(width - 1, 0), weave).toBeLessThanOrEqual(Math.max(...inside) * 1.5 + 1)
    }
  })
})
