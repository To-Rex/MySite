// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Barber } from '@/components/three/menBarber'
import { keepAdorned } from '@/components/three/menAdorn'
import { readHead, readTables, tufts, type Figure, type Tables } from '@/components/three/menFigure'
import { Follower } from '@/components/three/menFollow'
import { glasses } from '@/components/three/menGlasses'
import { hat } from '@/components/three/menHats'
import { Mask } from '@/components/three/menMask'
import { MIDDLE, type Vec } from '@/components/three/menMath'
import { Skull } from '@/components/three/menShape'
import { HAIR_DYE, Strands, TURNS } from '@/components/three/menStrands'
import { CHOICES, chooseMen, type Face } from '@/lib/men'

/** What the person of /men can have on their head is worked out from the head's own file: here it is held against that file. */

const unzip = (name: string) => {
  const bytes = gunzipSync(readFileSync(resolve(process.cwd(), 'src/assets/men', name)))
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}
const file = readHead(unzip('head.bin.gz'))
const cm = (table: Uint16Array) => Float32Array.from(table, (v, i) => file.low[i % 3]! + (v / 65535) * file.span)
const rest = cm(file.part('headPosition'))
const own = cm(tufts(file, 'hair'))
const place = (table: ArrayLike<number>, i: number) => [table[i]!, table[i + 1]!, table[i + 2]!] as Vec
const skin = Array.from({ length: rest.length / 3 }, (_, i) => place(rest, i * 3))
const skull = new Skull(rest, own.filter((_, i) => i % 9 < 3))
const barber = new Barber({ rest, index: file.part('headIndex'), own })
/** Part of the strands of the page, for they are laid the same way however few they are. */
const SOME = 0.2

/** How high over the skull a place is. */
const over = (p: Vec) => {
  const [x, y, z] = p.map((v, c) => v - MIDDLE[c]!) as Vec
  const far = Math.hypot(x, y, z)
  return far - skull.reach(Math.atan2(x, z), Math.asin(y / far))
}
/** The value so far up a list: the odd hair may lie as it likes. */
const at = (share: number, values: number[]) => values.sort((a, b) => a - b)[Math.floor(share * (values.length - 1))]!
const corners = (mesh: THREE.Object3D) => {
  const table = (mesh as THREE.Mesh).geometry.attributes.position!
  return Array.from({ length: table.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(table, i).toArray() as Vec)
}

beforeAll(() => {
  // jsdom draws nothing, and nothing here looks at the pictures.
  const pen: unknown = new Proxy({}, { get: () => () => pen, set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => pen) as never
})

it('knows how far out the skull is, every way', () => {
  for (let i = 0; i < own.length; i += 9) expect(Math.abs(over(place(own, i)))).toBeLessThan(0.8)
  // And the barber, who works elsewhere, knows the same.
  expect(barber.looks().far).toEqual(skull.far)
})

describe.each(CHOICES.hair)('hair cut %s', (name) => {
  const { groom, scalp } = barber.hair(name, SOME)
  const { knots, at: line, deep } = groom
  const strands = Array.from({ length: line.length / 3 / knots }, (_, i) => Array.from({ length: knots }, (_, k) => place(line, (i * knots + k) * 3)))

  it('is told in whole numbers, from the skin where the person has hair', () => {
    expect(strands.length).toBeGreaterThan(name === 'dreads' ? 90 : name === 'braids' ? 40 : 700)
    expect(line.every(Number.isFinite)).toBe(true)
    expect(deep.length).toBe(line.length / 3)
    expect(deep.every((v) => v >= 0 && v <= 1)).toBe(true)
    expect(scalp.length).toBe(rest.length / 3)
    for (const [root] of strands) {
      expect(Math.abs(over(root!))).toBeLessThan(1.2)
      expect(root![1] < 5 && root![2] > 6).toBe(false)
    }
  })

  it('lies on the head and not in it, and leaves the face to be seen', () => {
    const points = strands.flatMap((strand) => strand.slice(1)).filter((p) => p[1] > -2)
    expect(at(0.02, points.map(over))).toBeGreaterThan(-0.15)
    const before = points.filter(([x, y, z]) => Math.abs(x) < 4.5 && y < 6 && z > 6)
    expect(before.length / points.length).toBeLessThan(0.004)
    // No higher than the tallest hat, for which there is room under the page's header.
    expect(at(0.999, points.map((p) => p[1]))).toBeLessThan(19.9)
  })

  it('is as long as its name says', () => {
    const middle = at(0.6, strands.map((strand) => strand.slice(1).reduce((sum, p, k) => sum + Math.hypot(p[0] - strand[k]![0], p[1] - strand[k]![1], p[2] - strand[k]![2]), 0)))
    const lowest = at(0.02, strands.map((strand) => strand.at(-1)![1]))
    const [least, most] = LENGTHS[name] ?? [1, 7]
    expect(middle).toBeGreaterThan(least)
    expect(middle).toBeLessThan(most)
    if (name === 'long') expect(lowest).toBeLessThan(-24)
    if (least < 2 && name !== 'mullet' && name !== 'braids') expect(lowest).toBeGreaterThan(-6.5)
  })
})
/** Centimetres of the middling strand, where it is not somewhere between one and seven. */
const LENGTHS: Partial<Record<(typeof CHOICES.hair)[number], [number, number]>> = { bald: [0, 0.1], buzz: [0.1, 1], mohawk: [0.05, 5], hightop: [0.1, 9], long: [28, 50], wavy: [22, 48], flow: [9, 26], mullet: [2, 20], bowl: [5, 20], curtains: [5, 18], slick: [1, 10], quiff: [1, 9], side: [1, 9], half: [14, 45], bun: [12, 45], tail: [16, 60], dreads: [15, 45], braids: [15, 45], afro: [3, 12] }

it('leaves no bald place between locs, and none of them on another', () => {
  const { at: line, knots } = barber.hair('dreads', SOME).groom
  const { scalp } = barber.hair('own', SOME)
  const roots = Array.from({ length: line.length / 3 / knots }, (_, i) => place(line, i * knots * 3))
  const near = (p: Vec, but = -1) => Math.min(...roots.map((r, i) => (i === but ? Infinity : Math.hypot(r[0] - p[0], r[1] - p[1], r[2] - p[2]))))
  expect(Math.min(...roots.map(near))).toBeGreaterThan(1.69)
  expect(at(0.99, skin.filter((_, i) => scalp[i]! > 220).map((p) => near(p)))).toBeLessThan(1.8)
})

it('plaits three ropes to a braid, each over the next, in rows that keep apart over the head', () => {
  const { at: line, knots } = barber.hair('braids', SOME).groom
  const rope = (i: number) => Array.from({ length: knots }, (_, k) => place(line, (i * knots + k) * 3))
  const middle = (row: number) => {
    const three = [0, 1, 2].map((i) => rope(row * 3 + i))
    return three[0]!.map((_, k) => [0, 1, 2].map((c) => (three[0]![k]![c]! + three[1]![k]![c]! + three[2]![k]![c]!) / 3) as Vec)
  }
  const rows = Array.from({ length: line.length / 9 / knots }, (_, row) => middle(row))
  for (let row = 0; row < rows.length; row++) {
    // Which of them is outermost on its left changes all along it.
    const first = rope(row * 3).map((p, k) => Math.sign(p[0] - rows[row]![k]![0]))
    expect(first.filter((side, k) => k > 0 && side !== first[k - 1]).length).toBeGreaterThan(6)
    if (!row) continue
    const top = rows[row]!.filter((p) => p[1] > 11)
    for (const p of top) expect(Math.min(...rows[row - 1]!.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])))).toBeGreaterThan(1.1)
  }
})

it('lays long hair on the shoulders, and over what is worn there', () => {
  // A board across the shoulders, where a thick collar would be.
  const board = Array.from({ length: 41 * 21 }, (_, i) => [(i % 41) - 20, -9, Math.floor(i / 41) - 10]).flat()
  barber.cover(new Float32Array(board))
  const { at: line } = barber.hair('long', 0.05).groom
  let under = 0
  for (let i = 0; i < line.length; i += 3) if (Math.abs(line[i]!) < 17 && line[i + 2]! > -7 && line[i + 2]! < 7 && line[i + 1]! < -9.3) under++
  expect(under / (line.length / 3)).toBeLessThan(0.02)
})

it('shades the scalp under cut hair, and neither the face nor the ears', () => {
  const grown = barber.hair('own', SOME).scalp
  const mean = (where: (p: Vec) => boolean) => {
    const some = skin.flatMap((p, i) => (where(p) ? [grown[i]!] : []))
    return some.reduce((sum, v) => sum + v, 0) / some.length
  }
  expect(mean(([, y]) => y > 12)).toBeGreaterThan(200)
  expect(mean(([, y, z]) => z > 9 && y < 8)).toBe(0)
  expect(mean(([x, y]) => Math.abs(x) > 8.4 && y < 2)).toBe(0)
})

describe.each(CHOICES.beard.slice(1) as Exclude<(typeof CHOICES.beard)[number], 'none'>[])('beard %s', (name) => {
  const { groom, scalp, on } = barber.beard(name, SOME, false, 'own')
  const { knots, at: line, deep } = groom
  const count = line.length / 3 / knots

  it('grows on the lower half of the face, and hangs out of the mouth', () => {
    expect(count).toBeGreaterThan(name === 'pencil' ? 10 : 30)
    expect(line.every(Number.isFinite)).toBe(true)
    expect(deep.every((v) => v >= 0 && v <= 1)).toBe(true)
    expect(scalp.some((v) => v > 40)).toBe(true)
    let inside = 0
    for (let i = 0; i < line.length; i += 3) {
      const [x, y, z] = place(line, i)
      if ((i / 3) % knots === 0) {
        expect(y).toBeLessThan(5)
        expect(Math.hypot(x, z - 2)).toBeGreaterThan(3)
        // Not on the lips.
        if (z > 9 && Math.abs(x) < 2) expect(y < -4.3 || y > -3.5).toBe(true)
      }
      if (z > 9 && Math.abs(x) < 2.4 && y < -3.3 && y > -4.2) inside++
    }
    // Only one of them is worn over the lip.
    if (name !== 'walrus') expect(inside / (line.length / 3)).toBeLessThan(0.02)
  })

  it('goes with the face, and is where it was when the face is', () => {
    const follower = new Follower(rest, on, line, knots)
    follower.follow(rest)
    for (let i = 0; i < count * 8; i++) expect(follower.carry[i]).toBeCloseTo(i % 8 === 7 ? 1 : 0, 4)
    const life = readTables<Tables<string> & { step: number }>(unzip('faces.bin.gz'))
    const by = new Int16Array(life.part('open').buffer)
    follower.follow(rest.map((v, i) => v + by[Math.floor(i / 3) * 4 + (i % 3)]! * life.step))
    for (let i = 0; i < count; i++) {
      const [x, y, z] = place(line, i * knots * 3)
      const q = Array.from(follower.carry.subarray(i * 8 + 4, i * 8 + 8)) as [number, number, number, number]
      expect(Math.hypot(...q)).toBeCloseTo(1, 4)
      // The chin goes down with the jaw, and the lip over the mouth does not.
      if (y < -7 && Math.abs(x) < 2 && z > 9) expect(follower.carry[i * 8 + 1]).toBeLessThan(-1)
      if (y > -2 && z > 11) expect(Math.abs(follower.carry[i * 8 + 1]!)).toBeLessThan(1)
    }
  })
})

it('presses a beard flat under a mask, and grows one no higher than the hair is cut', () => {
  const mask = new Mask('medical', rest, [rest])
  mask.follow([rest])
  const cloth = corners(mask.root.children[0]!)
  const { groom } = barber.beard('garibaldi', SOME, true, 'own')
  const through = []
  for (let i = 0; i < groom.at.length; i += 3 * 7) {
    const [x, y, z] = place(groom.at, i)
    if (z < 6 || y < -8.5 || y > 1 || Math.abs(x) > 5) continue
    const near = cloth.reduce((best, p) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(best[0] - x, best[1] - y) ? p : best))
    through.push(z - near[2])
  }
  expect(at(0.95, through)).toBeLessThan(0.05)
  const before = (cut: 'own' | 'bald') => {
    const { at: line, knots } = barber.beard('full', SOME, false, cut).groom
    return Array.from({ length: line.length / 3 / knots }, (_, i) => line[i * knots * 3 + 1]!).filter((y) => y > 2.5).length
  }
  expect(before('own')).toBeGreaterThan(10)
  expect(before('bald')).toBe(0)
})

describe.each(CHOICES.headwear.slice(1) as Exclude<(typeof CHOICES.headwear)[number], 'none'>[])('on the head: %s', (name) => {
  it('goes over the head, and over the hair, which lies flat over a level edge', () => {
    const { root, edge } = hat(name, skull)
    // The card is told of the edge as a plane (menStrands.ts).
    for (const z of [-9, -2, 4, 11]) expect(edge(z)).toBeCloseTo(edge(0) + z * (edge(1) - edge(0)), 6)
    // From a little over its edge up, where a cuff or a brim is not turned under, there is room for that.
    for (const mesh of root.children) for (const p of corners(mesh)) if (p[1] > edge(p[2]) + 0.8) expect(over(p)).toBeGreaterThan(0.42)
  })
})

it('hides under a hat what hair is tied with, and none of the hair', async () => {
  const [few, root] = [0.02, new THREE.Group()]
  const grow = ({ groom }: { groom: Strands['groom'] }) => new Strands(groom, { children: 1, bends: 2, width: 0.1, spread: 0.1, shine: 0, dye: HAIR_DYE })
  const now = grow(barber.hair('own', few))
  root.add(now.mesh)
  const head = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('grown', new THREE.BufferAttribute(new Uint8Array((rest.length / 3) * 4), 4)))
  const brows = { points: new Uint16Array(), mesh: new THREE.Mesh(undefined, new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color() } } })) }
  const figure = { root, head, tufts: { brows }, skull: () => skull, hair: { now, grow, share: few, barber: { hair: async (...given: Parameters<Barber['hair']>) => barber.hair(...given) } } } as unknown as Figure
  chooseMen({ hair: 'bun', headwear: 'cap' })
  const { stop } = keepAdorned(figure, () => Promise.resolve(), () => {})
  await expect.poll(() => root.children.length).toBe(2)
  const hidden: string[] = []
  figure.hair.now.mesh.traverse((it) => !it.visible && hidden.push(it.name))
  expect(hidden).toEqual(['tie'])
  stop()
  chooseMen({ hair: 'own', headwear: 'none' })
})

it('lights hair that was moved in so many turns, and writes no more than what that changes', () => {
  const { groom } = barber.hair('long', 0.02)
  const hair = new Strands(groom, { children: 1, bends: 2, width: 0.1, spread: 0.1, shine: 0, dye: HAIR_DYE })
  const [deep, shut] = [groom.deep.slice(), groom.shut!.slice()]
  for (let i = 0; i < hair.count; i += 5) deep.fill(0.5, i * groom.knots, (i + 1) * groom.knots)
  const write = vi.spyOn(hair, 'write')
  for (let turn = 0; turn < TURNS; turn++) hair.shade(deep, shut, turn)
  expect(Math.max(...groom.deep.map((v, p) => Math.abs(v - deep[p]!)))).toBeLessThan(0.002)
  expect(write.mock.calls.length).toBeGreaterThan(0)
  expect(write.mock.calls.filter(([i]) => i % 5)).toEqual([])
})

describe.each(CHOICES.glasses.slice(1) as Exclude<(typeof CHOICES.glasses)[number], 'none'>[])('on the nose: %s', (name) => {
  const parts = glasses(name).children.map(corners)

  it('is before the eyes, each in the middle of its glass, and not in the skin', () => {
    const all = parts.flat()
    expect(all.flat().every(Number.isFinite)).toBe(true)
    for (const { center } of file.eyes) {
      const before = all.filter((p) => Math.abs(p[0] - center[0]) < 1.4 && Math.abs(p[1] - center[1]) < 1.4 && p[2] > 5)
      expect(before.length).toBeGreaterThan(20)
      for (const p of before) expect(p[2] - center[2]).toBeGreaterThan(1.9)
    }
    const depth = (p: Vec) => skin.reduce((most, q) => (Math.abs(q[0] - p[0]) < 0.2 && Math.abs(q[1] - p[1]) < 0.2 ? Math.max(most, q[2]) : most), -Infinity)
    expect(at(0.02, all.filter((p, i) => i % 7 === 0 && p[2] > 6).map((p) => p[2] - depth(p)))).toBeGreaterThan(0)
  })

  it('goes back over both ears', () => {
    for (const side of [-1, 1]) expect(parts.flat().some(([x, y, z]) => x * side > 7.5 && z < -2 && y < 1)).toBe(true)
  })
})

describe('the mask', () => {
  const life = readTables<Tables<string> & { step: number }>(unzip('faces.bin.gz'))
  const wearing = (face: Face) => {
    const now = rest.slice()
    if (face !== 'calm') {
      const by = new Int16Array(life.part(face).buffer)
      for (let i = 0; i < now.length; i++) now[i]! += by[Math.floor(i / 3) * 4 + (i % 3)]! * life.step
    }
    const mask = new Mask('medical', rest, [rest])
    mask.follow([now])
    return { now, cloth: corners(mask.root.children[0]!) }
  }

  it.each(CHOICES.face)('lies on the skin and not in it: %s', (face) => {
    const { now, cloth } = wearing(face)
    const gaps = cloth.flatMap((p, i) => {
      if (i % 5) return []
      let most = -Infinity
      for (let k = 0; k < now.length; k += 3) if (Math.abs(now[k]! - p[0]) < 0.14 && Math.abs(now[k + 1]! - p[1]) < 0.14) most = Math.max(most, now[k + 2]!)
      return most > 0 ? [p[2] - most] : []
    })
    expect(gaps.length).toBeGreaterThan(200)
    expect(at(0.02, gaps)).toBeGreaterThan(-0.05)
    expect(at(0.5, gaps)).toBeLessThan(1.3)
  })

  it('goes down with the jaw', () => {
    const lowest = (face: Face) => Math.min(...wearing(face).cloth.map((p) => p[1]))
    expect(lowest('open')).toBeLessThan(lowest('calm') - 1.5)
  })
})
