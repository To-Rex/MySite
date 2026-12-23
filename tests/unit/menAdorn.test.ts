// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { readHead, readTables, tufts, type Tables, type Vec } from '@/components/three/menFigure'
import { glasses } from '@/components/three/menGlasses'
import { cut, pressed, raised, shade, type Cut } from '@/components/three/menHair'
import { hat } from '@/components/three/menHats'
import { Mask } from '@/components/three/menMask'
import { MIDDLE, Skull } from '@/components/three/menShape'
import { CHOICES, type Face } from '@/lib/men'

/** What the person of /men can have on their head is worked out from the head's own file: here it is held against that file. */

const unzip = (name: string) => {
  const bytes = gunzipSync(readFileSync(resolve(process.cwd(), 'src/assets/men', name)))
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}
const file = readHead(unzip('head.bin.gz'))
const skull = new Skull(file)
const own = tufts(file, 'hair')
const place = (table: ArrayLike<number>, i: number, low: Vec = file.low) => [0, 1, 2].map((c) => low[c]! + (table[i + c]! / 65535) * file.span) as Vec
const skin = Array.from({ length: file.part('headPosition').length / 3 }, (_, i) => place(file.part('headPosition'), i * 3))
const rest = new Float32Array(skin.flat())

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
})

describe.each(CHOICES.hair.slice(1) as Exclude<Cut, 'own'>[])('hair cut %s', (name) => {
  const rows = cut(name, own, file.low, file.span, skull)
  const low = raised(file.low)
  const hairs = Array.from({ length: rows.length / 9 }, (_, i) => [0, 3, 6].map((k) => place(rows, i * 9 + k, low)) as [Vec, Vec, Vec])

  it('grows where the person has hair, and none of it is cut off by the numbers it is told in', () => {
    expect(rows.length).toBe(own.length)
    hairs.forEach(([root], i) => {
      const was = place(own, i * 9)
      expect(Math.hypot(...root.map((v, c) => v - was[c]!))).toBeLessThan(0.01)
    })
    expect(rows.every((v) => v > 0 && v < 65535)).toBe(true)
  })

  it('lies on the head and out of the face', () => {
    expect(at(0.01, hairs.map(([, , tip]) => over(tip)))).toBeGreaterThan(0)
    expect(hairs.filter(([, , tip]) => tip[1] < 6.5 && tip[2] > 6)).toEqual([])
  })

  it('is as long as its name says', () => {
    const middle = at(0.5, hairs.map(([root, , tip]) => Math.hypot(...tip.map((v, c) => v - root[c]!))))
    expect(middle).toBeGreaterThan(name === 'long' ? 9 : 0.3)
    expect(middle).toBeLessThan(name === 'long' ? 15 : name === 'buzz' ? 0.5 : 1.6)
  })
})

it('shades the scalp under cut hair, and neither the face nor the ears', () => {
  const grown = shade(own, rest, file.low, file.span, skull)
  const mean = (where: (p: Vec) => boolean) => {
    const some = skin.flatMap((p, i) => (where(p) ? [grown[i]!] : []))
    return some.reduce((sum, v) => sum + v, 0) / some.length
  }
  expect(mean(([, y]) => y > 12)).toBeGreaterThan(200)
  expect(mean(([, y, z]) => z > 9 && y < 8)).toBe(0)
  expect(mean(([x, y]) => Math.abs(x) > 8.4 && y < 2)).toBe(0)
})

describe.each(CHOICES.headwear.slice(1) as Exclude<(typeof CHOICES.headwear)[number], 'none'>[])('on the head: %s', (name) => {
  it('goes over the head and over all the hair under it', () => {
    const { root, edge } = hat(name, skull)
    const [long, low] = [cut('curly', own, file.low, file.span, skull), raised(file.low)]
    const flat = pressed(long, low, file.span, skull, edge)
    let under = 0
    for (let i = 0; i < flat.length; i += 3) {
      const p = place(flat, i, low)
      if (p[1] > edge(p[2])) under = Math.max(under, over(p))
    }
    expect(under).toBeLessThan(0.42)
    // From a little over its edge up, where a cuff or a brim is not turned under.
    for (const mesh of root.children) for (const p of corners(mesh)) if (p[1] > edge(p[2]) + 0.8) expect(over(p)).toBeGreaterThan(0.42)
  })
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
