// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { Barber } from '@/components/three/menBarber'
import { keepAdorned } from '@/components/three/menAdorn'
import { readHead, readTables, tufts, type Figure, type Tables } from '@/components/three/menFigure'
import { Follower } from '@/components/three/menFollow'
import { glasses } from '@/components/three/menGlasses'
import { hat } from '@/components/three/menHats'
import { mask } from '@/components/three/menMask'
import { beyond, COVERS, MIDDLE, type Vec } from '@/components/three/menMath'
import { cutOut, Made, Skull } from '@/components/three/menShape'
import { HAIR_DYE, Strands, TURNS } from '@/components/three/menStrands'
import { CHOICES, chooseMen, menChoice, menFace, type Face } from '@/lib/men'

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

/** The head as it is now, with so much of a beard pressed flat on it, for a mask to be put on. */
const bearing = (now = rest, under = 0) => ({ rest: () => rest, surfaces: () => [now], index: file.part('headIndex'), under: () => under })
const life = readTables<Tables<string> & { step: number }>(unzip('faces.bin.gz'))
const making = (face: Face) => {
  if (face === 'calm') return rest
  const by = new Int16Array(life.part(face).buffer)
  return rest.map((v, i) => v + by[Math.floor(i / 3) * 4 + (i % 3)]! * life.step)
}

/** How far off the skin a place is, or in it: from the nearest corner, square to the skin there. */
const offSkin = (now = rest) => {
  const head = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(now, 3)).setIndex(new THREE.BufferAttribute(file.part('headIndex'), 1))
  head.computeVertexNormals()
  const normal = head.attributes.normal!.array
  return ([x, y, z]: Vec) => {
    let [near, i] = [Infinity, 0]
    for (let k = 0; k < now.length; k += 3) {
      const away = (now[k]! - x) ** 2 + (now[k + 1]! - y) ** 2 + (now[k + 2]! - z) ** 2
      if (away < near) [near, i] = [away, k]
    }
    return (x - now[i]!) * normal[i]! + (y - now[i + 1]!) * normal[i + 1]! + (z - now[i + 2]!) * normal[i + 2]!
  }
}

/** Hair for what is worn, as menFigure.ts makes it. */
const grow: Figure['hair']['grow'] = ({ groom, ribbons }, dye = HAIR_DYE) => new Strands(groom, { children: 1, bends: 2, width: 0.1, spread: 0.1, shine: 0, dye, ...ribbons })

// jsdom draws nothing, and nothing here looks at the pictures.
const pen: unknown = new Proxy({}, { get: (_, key) => (key === 'canvas' ? { width: 1024, height: 768 } : () => pen), set: () => true })
HTMLCanvasElement.prototype.getContext = (() => pen) as never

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

it('lets long hair fall behind a back that goes far out, and not fly off it', () => {
  const back = Array.from({ length: 41 * 31 }, (_, i) => [(i % 41) - 20, -9, Math.floor(i / 41) - 20]).flat()
  barber.cover(new Float32Array(back))
  const { at: line } = barber.hair('long', 0.05).groom
  expect(line.reduce((least, v, i) => (i % 3 === 2 ? Math.min(least, v) : least), 0)).toBeGreaterThan(-24)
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
  const { groom, scalp, on } = barber.beard(name, SOME, null, 'own')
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
    follower.follow(making('open'))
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

it.each([['medical', 'pleated'], ['ffp2', 'folded'], ['adras', 'sewn']] as const)('presses a beard flat under a mask, and lets it hang free below: %s', (name, kind) => {
  const cloth = corners(mask(name, bearing(rest, 0.28)).root.children[0]!)
  const { groom } = barber.beard('garibaldi', SOME, COVERS[kind], 'own')
  const through = []
  const free = []
  for (let i = 0; i < groom.at.length; i += 3 * 7) {
    const [x, y, z] = place(groom.at, i)
    if (z > 0 && beyond(COVERS[kind], x, y) > 3) free.push(Math.hypot(x, z - 2))
    if (z < 6 || beyond(COVERS[kind], x, y) > 0) continue
    const near = cloth.reduce((best, p) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(best[0] - x, best[1] - y) ? p : best))
    through.push(z - near[2])
  }
  expect(through.length).toBeGreaterThan(200)
  expect(at(0.95, through)).toBeLessThan(0.05)
  expect(Math.max(...free)).toBeGreaterThan(8)
})

it('grows a beard no higher than the hair is cut', () => {
  const before = (cut: 'own' | 'bald') => {
    const { at: line, knots } = barber.beard('full', SOME, null, cut).groom
    return Array.from({ length: line.length / 3 / knots }, (_, i) => line[i * knots * 3 + 1]!).filter((y) => y > 2.5).length
  }
  expect(before('own')).toBeGreaterThan(10)
  expect(before('bald')).toBe(0)
})

describe.each(CHOICES.headwear.slice(1) as Exclude<(typeof CHOICES.headwear)[number], 'none'>[])('on the head: %s', (name) => {
  it('goes over the head, and over the hair, which lies flat over a level edge', () => {
    const { root, edge, across } = hat(name, skull, { grow, share: 1 })
    // The card is told of the edge as a plane (menStrands.ts).
    for (const z of [-9, -2, 4, 11]) expect(edge(z)).toBeCloseTo(edge(0) + z * (edge(1) - edge(0)), 6)
    // From a little over its edge up, where a cuff or a brim is not turned under, there is room for that; and under a
    // band from ear to ear, where it is on the hair. Wool begins inside the skin it is on, and does not count.
    root.traverse((it) => {
      if (!it.userData.strands) for (const p of it instanceof THREE.Mesh ? corners(it) : []) if (p[1] > (across ? 9 : edge(p[2]) + 0.8)) expect(over(p)).toBeGreaterThan(0.42)
    })
  })
})

describe('what is chosen', () => {
  /** As much of the person as hair and a hat need, and not enough for a mask. */
  const bust = () => {
    const [few, root] = [0.02, new THREE.Group()]
    const now = grow(barber.hair('own', few))
    root.add(now.mesh)
    const head = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('grown', new THREE.BufferAttribute(new Uint8Array((rest.length / 3) * 4), 4)))
    const brows = { points: new Uint16Array(), mesh: new THREE.Mesh(undefined, new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color() } } })) }
    return { root, head, tufts: { brows }, skull: () => skull, hair: { now, grow, share: few, barber: { hair: async (...given: Parameters<Barber['hair']>) => barber.hair(...given) } } } as unknown as Figure
  }

  it('hides under a hat what hair is tied with, and none of the hair', async () => {
    const figure = bust()
    chooseMen({ hair: 'bun', headwear: 'cap' })
    const { stop } = keepAdorned(figure, () => Promise.resolve(), () => {})
    await expect.poll(() => figure.root.children.length).toBe(2)
    const hidden = () => {
      const names: string[] = []
      figure.hair.now.mesh.traverse((it) => !it.visible && names.push(it.name))
      return names
    }
    expect(hidden()).toEqual(['tie'])
    // What only goes round the head leaves a bun standing, and so what holds it.
    chooseMen({ headwear: 'headband' })
    await expect.poll(hidden).toEqual([])
    stop()
    chooseMen({ hair: 'own', headwear: 'none' })
  })

  it('is put on though something else cannot be made, and that is off again', async () => {
    const [figure, warned] = [bust(), vi.spyOn(console, 'warn').mockImplementation(() => {})]
    chooseMen({ mask: 'medical', headwear: 'cap' })
    const { stop, worn } = keepAdorned(figure, () => Promise.resolve(), () => {})
    await expect.poll(() => worn('headwear')?.as).toBe('cap')
    expect(menChoice().mask).toBe('none')
    expect(warned).toHaveBeenCalledOnce()
    chooseMen({ headwear: 'beanie' })
    await expect.poll(() => worn('headwear')?.as).toBe('beanie')
    stop()
    warned.mockRestore()
    chooseMen({ headwear: 'none' })
  })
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
    // Its pads are pressed on to the nose, and give.
    const off = all.filter((p, i) => i % 41 === 0 && p[2] > 6).map(offSkin())
    expect(at(0.02, off)).toBeGreaterThan(-0.25)
    expect(at(0.1, off)).toBeGreaterThan(0)
  })

  it('goes back over both ears', () => {
    for (const side of [-1, 1]) expect(parts.flat().some(([x, y, z]) => x * side > 7.5 && z < -2 && y < 1)).toBe(true)
  })
})

describe.each(['medical', 'ffp2', 'adras'] as const)('the mask of cloth: %s', (name) => {
  const wearing = (face: Face) => {
    // It is put on a face at rest, which then makes another.
    let now = rest
    const it = mask(name, { ...bearing(), surfaces: () => [now] })
    now = making(face)
    it.follow()
    const [cloth, ...bands] = it.root.children.map(corners)
    return { now, cloth: cloth!, bands }
  }

  it.each(CHOICES.face)('lies on the skin and not in it, and its bands with it: %s', (face) => {
    const { now, cloth, bands } = wearing(face)
    // Before the ears, where a cheek that is raised once went over them.
    for (const band of bands) {
      const before = band.filter(([x, y, z], i) => i % 5 === 0 && z > 3 && z < 7 && Math.abs(x) > 5 && y < 3)
      expect(before.length).toBeGreaterThan(20)
      expect(at(0.05, before.map(offSkin(now)))).toBeGreaterThan(-0.08)
    }
    const gaps = cloth.flatMap((p, i) => {
      if (i % 5) return []
      let most = -Infinity
      for (let k = 0; k < now.length; k += 3) if (Math.abs(now[k]! - p[0]) < 0.14 && Math.abs(now[k + 1]! - p[1]) < 0.14) most = Math.max(most, now[k + 2]!)
      return most > 0 ? [p[2] - most] : []
    })
    expect(gaps.length).toBeGreaterThan(200)
    expect(at(0.02, gaps)).toBeGreaterThan(-0.05)
    expect(at(0.5, gaps)).toBeLessThan(name === 'medical' ? 1.3 : 2.6)
  })

  it('is tied anew when a beard comes under it', () => {
    let under = 0
    const it = mask(name, { ...bearing(), under: () => under })
    const gap = () => {
      const [cloth, , band] = it.root.children.map(corners)
      return Math.min(...band!.slice(0, 13).flatMap((p) => cloth!.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]))))
    }
    const before = gap()
    under = 0.28
    it.follow()
    expect(Math.abs(gap() - before)).toBeLessThan(0.1)
    // As one is that was put on over the beard.
    const fresh = mask(name, { ...bearing(), under: () => under }).root.children.map(corners)
    it.root.children.map(corners).forEach((band, n) => n && band.forEach((p, i) => expect(Math.hypot(...p.map((v, c) => v - fresh[n]![i]![c]!))).toBeLessThan(0.01)))
  })

  it('goes down with the jaw', () => {
    const lowest = (face: Face) => Math.min(...wearing(face).cloth.map((p) => p[1]))
    expect(lowest('open')).toBeLessThan(lowest('calm') - 1.5)
  })
})

describe.each(['respirator', 'carnival', 'half', 'plague', 'shield', 'clown'] as const)('the mask that keeps its shape: %s', (name) => {
  let now = rest
  const worn = mask(name, { ...bearing(), surfaces: () => [now] })
  const on = (face: Face) => {
    now = making(face)
    worn.follow()
    worn.root.updateMatrixWorld(true)
    const places = (mesh: THREE.Object3D) => corners(mesh).map((p) => new THREE.Vector3(...p).applyMatrix4(mesh.matrixWorld).toArray() as Vec)
    // What goes round the head ends behind it.
    const [stiff, straps] = [[], []] as [Vec[][], Vec[][]]
    for (const mesh of worn.root.children) (name !== 'shield' && corners(mesh).some((p) => p[2] < -6) ? straps : stiff).push(places(mesh))
    return { stiff: stiff.flat(), straps }
  }

  it('is whole, and before the face', () => {
    const { stiff } = on('calm')
    expect(stiff.flat().every(Number.isFinite)).toBe(true)
    const before = stiff.filter((p, i) => i % 97 === 0 && p[2] > 6)
    expect(before.length).toBeGreaterThan(30)
    // The nose of a clown has his own in it, and the lip of a respirator is pressed on.
    if (name !== 'clown') expect(at(0.02, before.map(offSkin()))).toBeGreaterThan(name === 'respirator' ? -0.3 : -0.03)
  })

  it('gives way to cheeks that are raised, and no farther than it has to', () => {
    const front = (face: Face) => on(face).stiff.reduce((most, p) => Math.max(most, p[2]), 0)
    const calm = front('calm')
    for (const face of CHOICES.face) {
      expect(front(face) - calm).toBeGreaterThanOrEqual(0)
      expect(front(face) - calm).toBeLessThan(1.51)
    }
    if (name !== 'shield' && name !== 'clown') expect(front('broad') - calm).toBeGreaterThan(0.2)
    // And back again.
    expect(front('calm')).toBe(calm)
  })

  it('is held by straps that go round the head, on it and not in it', () => {
    for (const face of ['calm', 'broad', 'open'] as const) {
      const { straps } = on(face)
      expect(straps.length).toBe({ respirator: 2, plague: 2, carnival: 1 }[name as string] ?? 0)
      for (const strap of straps) {
        // Where the ears are not beside it.
        const some = strap.filter((p, i) => i % 23 === 0 && (p[2] > 3 || p[2] < -4))
        expect(at(0.03, some.map(offSkin(now)))).toBeGreaterThan(-0.12)
      }
    }
  })
})

it('cuts something stiff out with no gap in it, as thick as it is asked for', () => {
  const round = (r: number) => Array.from({ length: 40 }, (_, i) => [r * Math.cos((i / 20) * Math.PI), r * Math.sin((i / 20) * Math.PI)] as [number, number])
  for (const step of [undefined, 0.3]) {
    const plate = corners(new THREE.Mesh(cutOut(round(3), [round(1)], 0.4, (x) => x * 0.2, { round: 0.1, step })))
    expect(plate.flat().every(Number.isFinite)).toBe(true)
    const off = plate.map(([x, , z]) => z - x * 0.2)
    expect(Math.max(...off)).toBeCloseTo(0.2, 1)
    expect(Math.min(...off)).toBeCloseTo(-0.2, 1)
    for (const [x, y] of plate) {
      expect(Math.hypot(x, y)).toBeLessThan(3.02)
      expect(Math.hypot(x, y)).toBeGreaterThan(0.97)
    }
  }
})

it('draws all that is of one stuff as one', () => {
  const [glass, steel] = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()]
  const it = new Made()
  it.add(glass, new THREE.BoxGeometry()).add(steel, new THREE.BoxGeometry()).add(glass, new THREE.SphereGeometry())
  const root = it.done()
  expect(root.children.map((mesh) => (mesh as THREE.Mesh).material)).toEqual([glass, steel])
  expect(corners(root.children[0]!).length).toBe(24 + new THREE.SphereGeometry().attributes.position!.count)
})

it('wears no glasses with a mask that is over the eyes, and keeps the tongue in behind a stiff one', () => {
  chooseMen({ glasses: 'round' })
  chooseMen({ mask: 'medical', face: 'tongue' })
  expect([menChoice().glasses, menFace()]).toEqual(['round', 'tongue'])
  chooseMen({ mask: 'plague' })
  expect([menChoice().glasses, menFace()]).toEqual(['none', 'open'])
  chooseMen({ glasses: 'sport' })
  expect([menChoice().mask, menFace()]).toEqual(['none', 'tongue'])
  chooseMen({ glasses: 'none', face: 'calm' })
})
