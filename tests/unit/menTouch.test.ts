// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { OrbitControls } from 'three-stdlib'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ARMS, Arm, armOf, slopeOf } from '@/components/three/menArms'
import { Barber } from '@/components/three/menBarber'
import { Comb, FEEL } from '@/components/three/menComb'
import { readHead, readTables, tufts, type Tables } from '@/components/three/menFigure'
import { glasses } from '@/components/three/menGlasses'
import type { Cut } from '@/components/three/menHair'
import { hat } from '@/components/three/menHats'
import { holding, type Orbit } from '@/components/three/menHold'
import { Fall, Hat, LIMITS, Specs, leans } from '@/components/three/menLoose'
import { MIDDLE, Shoulders, type Vec } from '@/components/three/menMath'
import { Skull } from '@/components/three/menShape'
import { HAIR_DYE, Strands } from '@/components/three/menStrands'
import type { WearFile } from '@/components/three/menWear'
import { CHOICES } from '@/lib/men'

/** Hands on the person of /men: what they take hold of, and what that does and cannot do. */

const unzip = (name: string) => {
  const bytes = gunzipSync(readFileSync(resolve(process.cwd(), 'src/assets/men', name)))
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}
const file = readHead(unzip('head.bin.gz'))
const cm = (table: Uint16Array) => Float32Array.from(table, (v, i) => file.low[i % 3]! + (v / 65535) * file.span)
const rest = cm(file.part('headPosition'))
const own = cm(tufts(file, 'hair'))
const skull = new Skull(rest, own.filter((_, i) => i % 9 < 3))
const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

beforeAll(() => {
  const pen: unknown = new Proxy({}, { get: () => () => pen, set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => pen) as never
})

describe('who has the pointer', () => {
  /** As on the page: the scene is drawn on a canvas, and the controls listen on the element round it. What is to the right of 150 can be held. */
  const make = () => {
    const box = document.createElement('div')
    const canvas = box.appendChild(document.createElement('canvas'))
    document.body.replaceChildren(box)
    const captured = vi.fn()
    Object.assign(canvas, { setPointerCapture: captured })
    Object.defineProperties(box, { clientHeight: { value: 664 }, clientWidth: { value: 390 }, releasePointerCapture: { value: () => {} }, setPointerCapture: { value: () => {} } })
    const camera = new THREE.PerspectiveCamera(38, 390 / 664, 5, 2400)
    camera.position.set(0, 4, 92)
    const orbit = new OrbitControls(camera, box)
    // As MenScene.tsx has it.
    Object.assign(orbit, { enablePan: false, enableDamping: false, rotateSpeed: 0.55, zoomSpeed: 1.4, minDistance: 38, maxDistance: 1000, touches: { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE } })
    orbit.target.set(0, 0, 1)
    orbit.update()
    const said: string[] = []
    const held = {
      drag: (x: number, y: number) => said.push(`drag ${x},${y}`),
      drop: (vx: number, vy: number) => said.push(`drop ${vx.toFixed(0)},${vy.toFixed(0)}`),
      leave: () => said.push('leave'),
      undo: () => said.push('undo'),
    }
    const hand = holding(canvas, orbit as unknown as Orbit, (x) => (x > 150 ? () => (said.push('taken'), held as never) : null), { held: () => {}, changed: () => {} })
    let now = 1000
    const down = new Set<number>()
    const send = (type: string, pointerId: number, x: number, y: number, more: object = {}) => {
      const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerId, pointerType: 'touch', button: 0, buttons: 1, clientX: x, clientY: y, pageX: x, pageY: y, deltaY: 0, ...more })
      Object.defineProperty(event, 'timeStamp', { value: now })
      canvas.dispatchEvent(event)
    }
    return {
      orbit, hand, said, captured, send,
      wait: (ms: number) => void (now += ms),
      down: (id: number, x: number, y: number, more?: object) => {
        const isPrimary = !down.size
        down.add(id)
        send('pointerdown', id, x, y, { isPrimary, ...more })
      },
      move: (id: number, x: number, y: number, more?: object) => send('pointermove', id, x, y, more),
      up: (id: number, x: number, y: number) => {
        down.delete(id)
        send('pointerup', id, x, y, { buttons: 0 })
      },
      /** Its lifting is told to nobody. */
      forget: (id: number) => down.delete(id),
      round: () => THREE.MathUtils.radToDeg(orbit.getAzimuthalAngle()),
      off: () => camera.position.distanceTo(orbit.target),
    }
  }
  let t: ReturnType<typeof make>
  beforeEach(() => {
    t = make()
    return () => t.hand.stop()
  })

  it('is the camera where there is nothing to hold', () => {
    t.down(1, 100, 300)
    t.move(1, 160, 300)
    expect(t.round()).toBeCloseTo(-17.9, 0)
    expect(t.said).toEqual([])
  })

  it('is what can be held, and the camera again when it is let go', () => {
    t.down(1, 200, 100)
    for (let i = 1; i <= 10; i++) {
      t.wait(16)
      t.move(1, 200 + i * 6, 100)
      t.hand.drag()
    }
    t.wait(4)
    t.up(1, 260, 100)
    expect(t.round()).toBeCloseTo(0, 5)
    expect(t.off()).toBeCloseTo(91.09, 1)
    expect(t.captured).toHaveBeenCalledWith(1)
    // As fast as the hand was at the end.
    expect(t.said.at(-1)).toBe('drop 375,0')
    t.down(2, 100, 300)
    t.move(2, 160, 300)
    expect(t.round()).toBeCloseTo(-17.9, 0)
  })

  it('does not throw what rests before it is let go, nor take a tap for a stroke', () => {
    t.down(1, 200, 100)
    t.wait(16)
    t.move(1, 240, 100)
    t.wait(200)
    t.up(1, 240, 100)
    expect(t.said.at(-1)).toBe('drop 0,0')
    t.down(1, 200, 100)
    t.wait(30)
    t.move(1, 204, 103)
    t.wait(30)
    t.up(1, 204, 103)
    expect(t.said.at(-1)).toBe('undo')
  })

  it('leaves everything as it was for a pinch that begins on something, and zooms without a jump', () => {
    t.down(1, 200, 100)
    t.wait(60)
    t.move(1, 210, 100)
    t.wait(60)
    t.down(2, 210, 300)
    expect(t.said.at(-1)).toBe('undo')
    const was = t.off()
    t.move(2, 210, 301)
    expect(Math.abs(t.off() - was)).toBeLessThan(1)
    for (let i = 1; i <= 10; i++) t.move(2, 210, 301 + i * 10)
    expect(Math.abs(t.off() - was * (201 / 301) ** 1.4)).toBeLessThan(1)
  })

  it('keeps what a long stroke did when a second finger comes', () => {
    t.down(1, 160, 100)
    for (let i = 1; i <= 20; i++) {
      t.wait(16)
      t.move(1, 160 + i * 10, 100)
    }
    t.down(2, 360, 300)
    expect(t.said.at(-1)).toBe('leave')
    const was = t.off()
    t.move(2, 360, 301)
    expect(Math.abs(t.off() - was)).toBeLessThan(1)
  })

  it.each([
    ['the browser takes the finger', () => t.send('pointercancel', 1, 0, 0)],
    ['the canvas loses it', () => t.send('lostpointercapture', 1, 260, 100)],
    ['the window is left', () => window.dispatchEvent(new Event('blur'))],
  ])('puts things back when %s', (_, lose) => {
    t.down(1, 200, 100)
    t.move(1, 260, 100)
    lose()
    expect(t.said.at(-1)).toBe('leave')
    expect(t.hand.holds).toBe(false)
    expect(t.orbit.enableRotate).toBe(true)
  })

  it('knows that a mouse was let go of outside the window, and that its other button holds nothing', () => {
    const mouse = { pointerType: 'mouse' }
    t.down(1, 200, 100, { ...mouse, button: 2, buttons: 2 })
    expect(t.said).toEqual([])
    t.forget(1)
    t.down(1, 200, 100, mouse)
    t.wait(16)
    t.move(1, 260, 100, mouse)
    t.wait(500)
    t.move(1, 300, 100, { ...mouse, buttons: 0 })
    expect(t.said.at(-1)).toBe('drop 0,0')
  })

  it('goes on to the next finger when the lifting of one was lost', () => {
    t.down(1, 200, 100)
    t.move(1, 260, 100)
    t.forget(1)
    t.down(7, 200, 100)
    expect(t.said.at(-1)).toBe('leave')
    t.forget(7)
    t.down(8, 200, 100)
    expect(t.said.at(-1)).toBe('taken')
  })
})

describe('a hand in the hair', () => {
  const barber = new Barber({ rest, index: file.part('headIndex'), own })
  const combed = (name: Cut & keyof typeof FEEL, shoulders: Shoulders | null = null) => {
    const { groom } = barber.hair(name, 0.12)
    const cut = groom.at.slice()
    const comb = new Comb(groom, barber.locks(cut.slice(), groom.knots, name), FEEL[name], skull, shoulders)
    /** From the person's left over the crown to their right. */
    const sweep = () => {
      comb.take([7, 11, 6])
      for (let i = 1; i <= 24; i++) comb.stroke([7 - i * 0.6, 11 + 4.4 * Math.sin((i / 24) * Math.PI), 6 - i * 0.1])
    }
    const settled = () => {
      for (let i = 0; i < 400 && comb.settle(1 / 60, () => {}); i++);
    }
    /** How long each piece of each strand is. */
    const pieces = (line: Float32Array) => Array.from({ length: line.length / 3 }, (_, p) => (p % groom.knots ? Math.hypot(line[p * 3]! - line[p * 3 - 3]!, line[p * 3 + 1]! - line[p * 3 - 2]!, line[p * 3 + 2]! - line[p * 3 - 1]!) : 0))
    const apart = (a: Float32Array, b: Float32Array) => Array.from({ length: a.length / 3 }, (_, p) => Math.hypot(a[p * 3]! - b[p * 3]!, a[p * 3 + 1]! - b[p * 3 + 1]!, a[p * 3 + 2]! - b[p * 3 + 2]!))
    return { comb, cut, sweep, settled, pieces, apart, knots: groom.knots }
  }
  const high = (line: Float32Array, p: number) => skull.high(at(line[p * 3]!, line[p * 3 + 1]!, line[p * 3 + 2]!))

  it.each(['own', 'side', 'quiff', 'long', 'curly', 'dreads'] as const)('lays it the way it goes, no longer nor shorter, and not in the head: %s', (name) => {
    const { comb, cut, sweep, settled, pieces, apart, knots } = combed(name)
    sweep()
    comb.leave()
    settled()
    const now = comb.seen
    expect(now.every(Number.isFinite)).toBe(true)
    const gone = apart(now, cut)
    // It was moved, and grows where it grew.
    expect(gone.filter((far) => far > 0.5).length / gone.length).toBeGreaterThan(name === 'curly' ? 0.01 : 0.05)
    expect(Math.max(...gone.filter((_, p) => p % knots === 0))).toBe(0)
    const [was, is] = [pieces(cut), pieces(now)]
    expect(Math.max(...is.map((long, p) => Math.abs(long - was[p]!)))).toBeLessThan(0.02 * Math.max(...was) + 0.02)
    let under = 0
    for (let p = 0; p < now.length / 3; p++) if (now[p * 3 + 1]! > 2 && high(now, p) < Math.min(-0.15, high(cut, p) - 0.15)) under++
    expect(under / (now.length / 3)).toBeLessThan(0.003)
  })

  it.each(['own', 'crop', 'side', 'quiff'] as const)('goes along while the hand still moves, all of it that is under it: %s', (name) => {
    const [now, much] = [combed(name), combed(name)]
    /** 48 frames of a stroke across, and what is seen in the last. */
    const drawn = ({ comb }: typeof now, room: number) => {
      comb.take([7, 11, 6])
      for (let i = 1; i <= 48; i++) {
        comb.stroke([7 - i * 0.3, 11 + 4.4 * Math.sin((i / 48) * Math.PI), 6 - i * 0.05])
        comb.settle(1 / 60, () => {}, room)
      }
      return comb.seen
    }
    const [some, all] = [drawn(now, 40), drawn(much, Infinity)]
    let [should, still] = [0, 0]
    for (let tip = (now.knots - 1) * 3; tip < all.length; tip += now.knots * 3) {
      const far = (line: Float32Array) => Math.hypot(line[tip]! - now.cut[tip]!, line[tip + 1]! - now.cut[tip + 1]!, line[tip + 2]! - now.cut[tip + 2]!)
      if (far(all) < 1) continue
      should++
      if (far(some) < 0.1) still++
    }
    expect(should).toBeGreaterThan(100)
    expect(still / should).toBeLessThan(0.05)
  })

  it.each(['dreads', 'half', 'long'] as const)('lies on the shoulders along them, and not in creases: %s', (name) => {
    const cloth: number[] = []
    for (let x = -28; x < 28; x += 0.5) for (let z = -16; z < 16; z += 0.5) cloth.push(x, -13 - 0.3 * Math.abs(x), z)
    const { comb, settled, knots } = combed(name, new Shoulders(Float32Array.from(cloth)))
    for (const [from, to] of [[[0, -9, -13], [13, -9, -10]], [[8, -2, -11], [-8, -2, -11]], [[9, -5, 2], [15, -8, -4]]] as [Vec, Vec][]) {
      comb.take(from)
      for (let i = 1; i <= 20; i++) comb.stroke([0, 1, 2].map((c) => from[c]! + ((to[c]! - from[c]!) * i) / 20) as Vec)
      comb.leave()
      settled()
    }
    const line = comb.seen
    let [all, sharp] = [0, 0]
    for (let p = 0; p < line.length; p += 3) {
      const k = (p / 3) % knots
      if (k === 0 || k === knots - 1 || line[p + 1]! > -4) continue
      all++
      // It turns by more than a right angle there.
      if ([0, 1, 2].reduce((sum, c) => sum + (line[p + c]! - line[p + c - 3]!) * (line[p + c + 3]! - line[p + c]!), 0) < 0) sharp++
    }
    expect(all).toBeGreaterThan(500)
    expect(sharp / all).toBeLessThan(0.02)
  })

  it('is messed up to and fro, and not by a hand that trembles', () => {
    /** Across, and before that and after every step so far back and on again. */
    const after = (slip: number) => {
      const { comb, settled } = combed('own')
      const on = (i: number): Vec => [7 - i * 0.6, 11 + 4.4 * Math.sin((i / 24) * Math.PI), 6 - i * 0.1]
      comb.take(on(0))
      ;[-slip, 0, -slip, 0].forEach((j) => comb.stroke(on(j)))
      for (let i = 1; i <= 24; i++) [i, i - slip, i].forEach((j) => comb.stroke(on(j)))
      comb.leave()
      settled()
      return comb.seen
    }
    const clean = after(0)
    const off = (line: Float32Array) => line.reduce((sum, v, i) => sum + Math.abs(v - clean[i]!), 0) / line.length
    // By a pixel, and by as much as two centimetres.
    expect(off(after(0.06))).toBeLessThan(0.25 * off(after(3)))
  })

  it('goes back to the last hair, by the comb and when nobody meant to touch it', () => {
    const { comb, cut, sweep, settled, apart } = combed('side')
    sweep()
    comb.leave(true)
    settled()
    expect(comb.seen).toEqual(cut)
    sweep()
    comb.leave()
    settled()
    expect(Math.max(...apart(comb.seen, cut))).toBeGreaterThan(1)
    comb.reset()
    settled()
    expect(comb.seen).toEqual(cut)
  })

  it.each(['own', 'quiff', 'long', 'curly', 'dreads'] as const)('is kept, and lies so again on whoever has fewer hairs: %s', (name) => {
    const { comb, sweep, settled, cut, knots } = combed(name)
    expect(comb.kept()).toBe(null)
    sweep()
    comb.leave()
    settled()
    const kept = comb.kept()!
    expect(kept.length).toBeLessThan(200_000)
    const again = barber.hair(name, 0.12, kept)
    expect(again.groom.from!.cut).toEqual(cut)
    /** How far each hair's tip was moved, and how far from there it is now. */
    const tips = Array.from({ length: cut.length / knots / 3 }, (_, i) => (i + 1) * knots * 3 - 3)
    const off = (a: Float32Array, b: Float32Array) => tips.map((t) => Math.hypot(a[t]! - b[t]!, a[t + 1]! - b[t + 1]!, a[t + 2]! - b[t + 2]!))
    const mean = (all: number[]) => all.reduce((sum, one) => sum + one, 0) / all.length
    expect(mean(off(again.groom.at, comb.seen))).toBeLessThan(0.2 * mean(off(comb.seen, cut)))
    const fewer = barber.hair(name, 0.05, kept).groom
    expect(fewer.from).toBeDefined()
    expect(fewer.at.every(Number.isFinite)).toBe(true)
    // What is no hair at all is nothing.
    expect(barber.hair(name, 0.05, Uint8Array.of(1, 2, 3)).groom.from).toBeUndefined()
  })

  it('goes back to how its owner has it, and by the comb to how it was cut', () => {
    const { comb, sweep, settled, cut } = combed('side')
    sweep()
    comb.leave()
    settled()
    const theirs = comb.seen.slice()
    comb.stays()
    expect(comb.reset(true)).toBe(true)
    settled()
    expect(comb.seen).toEqual(theirs)
    expect(comb.reset()).toBe(false)
    settled()
    expect(comb.seen).toEqual(cut)
    expect(comb.reset(true)).toBe(true)
    settled()
    expect(comb.seen).toEqual(theirs)
  })

  it('is at the same place in the end however slowly it is drawn', () => {
    const [often, seldom] = [combed('long'), combed('long')].map(({ comb, sweep }, i) => {
      sweep()
      comb.leave()
      // With reduced motion there is one frame, and all of it lies where it falls.
      if (i) expect(comb.settle(9, () => {}, Infinity)).toBe(false)
      else for (let n = 0; n < 400 && comb.settle(1 / 60, () => {}); n++);
      return comb.seen
    }) as [Float32Array, Float32Array]
    let most = 0
    often.forEach((v, i) => (most = Math.max(most, Math.abs(v - seldom[i]!))))
    expect(most).toBeLessThan(0.01)
  })
})

describe.each(CHOICES.headwear.slice(1) as Exclude<(typeof CHOICES.headwear)[number], 'none'>[])('a hand on what is on the head: %s', (name) => {
  const make = () => new Hat(hat(name, skull, { share: 1, grow: ({ groom, ribbons }, dye = HAIR_DYE) => new Strands(groom, { children: 1, bends: 2, width: 0.1, spread: 0.1, shine: 0, dye, ...ribbons }) }).root, skull, LIMITS[name])
  /** What a visitor sees who stands before the person, and holds it by the front. */
  const eye = at(0, 4, 58.9)
  const held = (thing: Hat) => {
    const front = Array.from({ length: thing.corners.length / 3 }, (_, i) => at(...(thing.corners.subarray(i * 3, i * 3 + 3) as unknown as Vec))).reduce((a, b) => (b.z - 0.5 * Math.abs(b.x) > a.z - 0.5 * Math.abs(a.x) ? b : a))
    thing.grab(front)
    return (x: number, y: number) => thing.pull(new THREE.Ray(eye, front.clone().add(at(x, y, 0)).sub(eye).normalize()), 0.05)
  }
  const nearest = (thing: Hat) => {
    let least = Infinity
    for (let i = 0; i < thing.corners.length; i += 3) least = Math.min(least, skull.high(at(...(thing.corners.subarray(i, i + 3) as unknown as Vec)).applyMatrix4(thing.object.matrix)))
    return least
  }

  it('moves it as far as it goes, and not into the head', () => {
    const [back, forward, aside] = LIMITS[name]
    const sits = make()
    sits.put()
    // But for the edge of a beanie, which is turned in and lies on the skin: what is seen of it is outside.
    const least = Math.min(nearest(sits), 0.45) - 0.55
    for (const [x, y] of [[0, 1.5], [0, -4], [3, 0], [-3, 0], [2.5, -2.5], [-2.5, 1]] as const) {
      const thing = make()
      const pull = held(thing)
      for (let i = 1; i <= 10; i++) pull((x * i) / 10, (y * i) / 10)
      const { pitch, roll } = leans(thing.turn)
      expect(pitch).toBeGreaterThan(-back - 4.1)
      expect(pitch).toBeLessThan(forward + 4.1)
      expect(Math.abs(roll)).toBeLessThan(aside + 4.1)
      expect(nearest(thing)).toBeGreaterThan(least)
      // Farther than that it is on its way back to the head, and the hair is not told of it (`crowned` in menTouch.ts).
      expect(thing.at.distanceTo(thing.home)).toBeLessThan(5)
      // Let go, it comes back to where it may stay.
      thing.let()
      for (let i = 0; i < 200 && thing.live(1 / 60); i++);
      const stays = leans(thing.turn)
      expect(stays.pitch).toBeGreaterThan(-back - 0.1)
      expect(stays.pitch).toBeLessThan(forward + 0.1)
      expect(Math.abs(stays.roll)).toBeLessThan(aside + 0.1)
    }
  })

  it('comes off when it is lifted, and not when it is pushed about', () => {
    expect(held(make())(0, 1)).toBe(false)
    expect(held(make())(2, -1)).toBe(false)
    const thing = make()
    const pull = held(thing)
    let off = false
    for (let y = 0.5; y < 14 && !off; y += 0.5) off = pull(0, y)
    expect(off).toBe(true)
  })

  it('has buttons that turn it, and the last of them puts it straight', () => {
    const thing = make()
    const ways = [0, 1, 2, 3].map(() => {
      thing.next()
      for (let i = 0; i < 200 && thing.live(1 / 60); i++);
      return leans(thing.turn)
    })
    // As far as it is seen to be, and as it can.
    const [back, forward, aside] = LIMITS[name]
    expect(ways[0]!.pitch).toBeGreaterThan(0.75 * forward)
    expect(ways[1]!.pitch).toBeLessThan(-0.75 * back)
    expect(ways[2]!.roll).toBeGreaterThan(0.8 * aside)
    expect(ways[3]!.pitch).toBeCloseTo(0, 3)
  })

  it('falls to the floor and stays there, however slowly it is drawn', () => {
    const floor = -162
    const [often, seldom] = [1 / 60, 1 / 4].map((step) => {
      const thing = make()
      const fall = new Fall(thing, at(-190, 170, 120), at(6, 2, 0))
      let time = 0
      for (; time < 8 && fall.live(step, floor); time += step) expect(Number.isFinite(thing.at.lengthSq() + thing.turn.lengthSq())).toBe(true)
      expect(fall.lies).toBe(true)
      expect(time).toBeLessThan(5)
      let low = Infinity
      for (let i = 0; i < thing.corners.length; i += 3) low = Math.min(low, at(...(thing.corners.subarray(i, i + 3) as unknown as Vec)).applyMatrix4(thing.object.matrix).y)
      expect(low).toBeGreaterThan(floor - 0.8)
      expect(low).toBeLessThan(floor + 2)
      return thing.at.clone()
    }) as [THREE.Vector3, THREE.Vector3]
    expect(often.distanceTo(seldom)).toBeLessThan(6)
    // Beside the person, and not in them.
    expect(Math.hypot(often.x / 20, often.z / 12)).toBeGreaterThan(1)
  })
})

it('slides glasses down the nose, not up it, and takes them off when they are drawn away', () => {
  const eye = at(0, 4, 58.9)
  const thing = new Specs(glasses('clear'))
  const point = at(0, 4.2, 9.5)
  thing.grab(point)
  const pull = (x: number, y: number) => thing.pull(new THREE.Ray(eye, point.clone().add(at(x, y, 0)).sub(eye).normalize()))
  const was = thing.at.y
  expect(pull(0, 1)).toBe(false)
  expect(thing.at.y).toBeCloseTo(was, 2)
  expect(pull(0, -1)).toBe(false)
  expect(thing.at.y).toBeLessThan(was - 0.4)
  expect(pull(0, -5) || pull(4, 0)).toBe(true)
})

describe.each([[0, 1], [1, -1]] as const)('arm %i', (side, k) => {
  const FRONT = 24
  const hanging = new Arm(side).joints()
  const angle = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => THREE.MathUtils.radToDeg(a.clone().sub(b).angleTo(c.clone().sub(b)))

  it('stays as it hangs when it is asked for where it hangs', () => {
    const { arm, bend } = new Arm(side).solve(hanging[2], FRONT)
    expect(arm.angleTo(new THREE.Quaternion())).toBeLessThan(0.06)
    expect(Math.abs(bend)).toBeLessThan(0.1)
  })

  it.each([[34, -20, 14], [27, -30, 20], [40, -45, 10], [6, -36, 26]])('brings its wrist to %i, %i, %i', (x, y, z) => {
    const arm = new Arm(side)
    expect(arm.joints(arm.solve(at(k * x, y, z), FRONT))[2].distanceTo(at(k * x, y, z))).toBeLessThan(1)
  })

  it('goes nowhere it should not, wherever it is asked to', () => {
    const arm = new Arm(side)
    for (let x = -60; x <= 80; x += 10) {
      for (let y = -120; y <= 60; y += 10) {
        for (const z of [-30, 0, 20, 60]) {
          const pose = arm.solve(at(k * x, y, z), FRONT)
          const [shoulder, elbow, wrist, , tip] = arm.joints(pose)
          const where = `asked for ${x}, ${y}, ${z}`
          expect([shoulder, elbow, wrist, tip].every((p) => Number.isFinite(p.lengthSq())), where).toBe(true)
          // An arm that is raised is bent: held out straight it would be a salute.
          const raised = angle(shoulder.clone().setY(shoulder.y - 1), shoulder, wrist)
          if (raised > 60) expect(angle(shoulder, elbow, wrist), where).toBeLessThan(125)
          if (raised > 80) expect(angle(shoulder, elbow, wrist), where).toBeLessThan(100)
          // Before the body a hand stays over the belt and under the chin; and it is not in the body, nor the elbow.
          if (k * wrist.x < 10) {
            expect(wrist.y, where).toBeGreaterThan(-54)
            expect(wrist.y, where).toBeLessThan(-28)
            expect(wrist.z, where).toBeGreaterThan(18)
          }
          expect(k * elbow.x, where).toBeGreaterThan(19)
          expect(Math.hypot(wrist.x / 15, (wrist.z + 1) / 11), where).toBeGreaterThan(1)
        }
      }
    }
  })

  it('goes where it is drawn without a jump, and hangs again to the last bit when it is let go', () => {
    const eye = at(0, -20, 200)
    for (const [from, to] of [[[24, -72], [40, -10]], [[60, -10], [-10, -40]], [[30, -60], [2, -34]], [[50, 25], [20, -80]]] as const) {
      const arm = new Arm(side)
      const taken = arm.joints()[1].lerp(arm.joints()[2], 0.5)
      const hold = { at: taken, wrist: arm.joints()[2].sub(taken) }
      for (let i = -40, last = arm.joints(); i <= 100; i++) {
        const much = Math.max(0, i) / 100
        const ray = new THREE.Ray(eye, at(k * THREE.MathUtils.lerp(from[0], to[0], much), THREE.MathUtils.lerp(from[1], to[1], much), 0).sub(eye).normalize())
        arm.live(1 / 60, arm.asked(ray, hold), FRONT)
        const now = arm.joints()
        if (i > 0) expect(Math.max(...now.map((p, j) => p.distanceTo(last[j]!)))).toBeLessThan(9)
        last = now
      }
      let frames = 0
      while (arm.live(1 / 60, null, FRONT) && frames < 600) frames++
      expect(frames).toBeLessThan(420)
      expect(arm.joints()).toEqual(hanging)
      arm.write()
      expect(ARMS.armGone.value[side]!.length()).toBeLessThan(1e-9)
    }
  })
})

it.each([[0, 150, 0, 60], [0, 105, 30, 55], [1, -105, -30, 55], [1, 150, 30, 55]] as const)('an arm does not leap where its elbow goes round to the other side: %i from %i degrees round', (side, round, dx, dy) => {
  const way = THREE.MathUtils.degToRad(round)
  const eye = at(Math.sin(way) * 175, -38, Math.cos(way) * 175)
  const arm = new Arm(side)
  const taken = arm.joints()[1].lerp(arm.joints()[2], 0.45)
  const hold = { at: taken, wrist: arm.joints()[2].sub(taken) }
  for (let i = 1, last = arm.joints(); i <= 45; i++) {
    const to = taken.clone().add(at(Math.cos(way) * dx, dy, -Math.sin(way) * dx).multiplyScalar(i / 45))
    arm.live(1 / 60, arm.asked(new THREE.Ray(eye, to.sub(eye).normalize()), hold), 24)
    const now = arm.joints()
    expect(Math.max(...now.map((p, j) => p.distanceTo(last[j]!)))).toBeLessThan(9)
    last = now
  }
})

describe.each([...CHOICES.clothes, 'arms'] as const)('with an arm goes: %s', (name) => {
  const worn = readTables<WearFile & Tables<never>>(unzip(`wear/${name}.bin.gz`))

  it('a hand whole, and nothing of the middle or the legs', () => {
    worn.parts.forEach((piece, i) => {
      const place = worn.part(`${i}Position`)
      const arm = worn.part(`${i}Arm`)
      expect(armOf(worn.part(`${i}Open`), piece.name === 'wool' || name === 'arms' ? 2 : 1, worn.part(`${i}Away`), arm).length / 2).toBe(place.length / 3)
      expect(slopeOf(place, worn.part(`${i}Index`), arm, worn.span).every(Number.isFinite)).toBe(true)
      for (let c = 0; c < arm.length; c++) {
        const [x, y] = [worn.low[0]! + (place[c * 3]! / 65535) * worn.span, worn.low[1]! + (place[c * 3 + 1]! / 65535) * worn.span]
        if (y < -82 && name === 'arms') expect(arm[c]! / 21845).toBeGreaterThan(2.9)
        if (Math.abs(x) < 3 || y < -100) expect(arm[c]).toBe(0)
      }
    })
  })
})

it('has the middle of the head where everything is measured from', () => expect(skull.high(at(...MIDDLE))).toBeLessThan(-6))
