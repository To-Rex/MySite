// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { OrbitControls } from 'three-stdlib'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Adorned, Taken } from '@/components/three/menAdorn'
import { ARMS } from '@/components/three/menArms'
import { Barber } from '@/components/three/menBarber'
import { VISITOR, readHead, tufts, type Figure } from '@/components/three/menFigure'
import type { Cut } from '@/components/three/menHair'
import { hat } from '@/components/three/menHats'
import type { Orbit } from '@/components/three/menHold'
import { Skull } from '@/components/three/menShape'
import { touching } from '@/components/three/menTouch'
import { chooseMen, doMen, menChoice, resetMen, touchedMen } from '@/lib/men'

/** All of what hands do on /men, with a camera that may stand anywhere round the person: a mouse goes in, and what has moved is looked at. */

const bytes = gunzipSync(readFileSync(resolve(process.cwd(), 'src/assets/men/head.bin.gz')))
const file = readHead(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
const cm = (table: Uint16Array) => Float32Array.from(table, (v, i) => file.low[i % 3]! + (v / 65535) * file.span)
const rest = cm(file.part('headPosition'))
const own = cm(tufts(file, 'hair'))
const skull = new Skull(rest, own.filter((_, i) => i % 9 < 3))
const barber = new Barber({ rest, index: file.part('headIndex'), own })
const [WIDE, HIGH] = [1440, 810]
const FRAME = 1 / 60

beforeAll(() => {
  const pen: unknown = new Proxy({}, { get: () => () => pen, set: () => true })
  HTMLCanvasElement.prototype.getContext = (() => pen) as never
})

const open: (() => void)[] = []
afterEach(() => {
  open.splice(0).forEach((close) => close())
  chooseMen({ headwear: 'none', hair: 'own' })
})

function stage({ posed = false, round = 0, distance = 175, level = -38, cut = 'bald' as 'bald' | Cut, cap = false, lit = (): Promise<null> => Promise.resolve(null), share = 0.12 } = {}) {
  const box = document.createElement('div')
  const canvas = box.appendChild(document.createElement('canvas'))
  document.body.append(box)
  Object.assign(canvas, { setPointerCapture: () => {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: WIDE, height: HIGH }) })
  Object.defineProperty(canvas, 'clientHeight', { value: HIGH })
  Object.defineProperties(box, { clientHeight: { value: HIGH }, clientWidth: { value: WIDE }, releasePointerCapture: { value: () => {} }, setPointerCapture: { value: () => {} } })
  const camera = new THREE.PerspectiveCamera(38, WIDE / HIGH, 5, 2400)
  camera.position.copy(VISITOR).sub(new THREE.Vector3(0, 0, 1)).setLength(distance)
  const orbit = new OrbitControls(camera, box)
  Object.assign(orbit, { enablePan: false, enableDamping: false, minPolarAngle: Math.PI * 0.32, maxDistance: 1000 })
  orbit.target.set(0, level, 1)
  camera.position.add(orbit.target)
  orbit.update()
  orbit.setAzimuthalAngle(THREE.MathUtils.degToRad(round))
  orbit.update()
  camera.updateMatrixWorld()
  const grown = (name: 'bald' | Cut) => ({ cut: name, strands: { groom: name === 'bald' ? { at: new Float32Array(9), knots: 3 } : barber.hair(name, share).groom, lies: () => {}, write: () => {}, sent: () => {}, shade: () => {} } })
  let hair = grown(cut)
  const on: Partial<Record<string, Taken>> = {}
  /** Somebody has chosen it, and it is there. */
  const wears = (name: 'cap' | 'beanie') => {
    on.headwear = { as: name, it: { object: hat(name, skull, { share: 1, grow: () => { throw new Error('no wool on that') } }).root } } as unknown as Taken
    on.headwear.it.object.userData = { worn: { value: 1 }, crown: new THREE.Vector4(0, 1, 0, 9) }
    chooseMen({ headwear: name })
  }
  if (cap) wears('cap')
  let lying: (place: 'headwear', as: string) => Taken | null = () => null
  const figure = { skull: () => skull, root: new THREE.Group(), hair: { share, barber: { locks: (at: Float32Array, knots: number, name: Cut) => Promise.resolve(barber.locks(at, knots, name)), lit } } } as unknown as Figure
  const adorned = {
    hair: () => hair,
    worn: (place: string) => on[place] ?? null,
    release: (place: string) => {
      const it = on[place] ?? null
      delete on[place]
      return it
    },
    adopt: (place: string, it: Taken) => void (on[place] = it),
    drop: () => {},
    lying: (find: typeof lying) => void (lying = find),
    settle: () => {},
  } as unknown as Adorned
  const hands = touching({ figure, adorned, stage: canvas, camera, orbit: orbit as unknown as Orbit, onHold: () => {}, changed: () => {} })
  open.push(() => {
    doMen('tidy')
    hands.stop()
    orbit.dispose()
    box.remove()
  })
  let now = 1000
  const send = (type: string, x: number, y: number) => {
    const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y, pageX: x, pageY: y })
    Object.defineProperty(event, 'timeStamp', { value: now })
    canvas.dispatchEvent(event)
  }
  return {
    hands,
    send,
    /** So many frames; says in how many of them something moved that has a shadow. */
    live: (frames: number) => {
      let moved = 0
      for (let i = 0; i < frames; i++) {
        now += 1000 * FRAME
        if (hands.live(FRAME, posed)) moved++
      }
      return moved
    },
    /** Where a place in the world is in the window. */
    seen: (x: number, y: number, z: number) => {
      const p = new THREE.Vector3(x, y, z).project(camera)
      return [((p.x + 1) / 2) * WIDE, ((1 - p.y) / 2) * HIGH] as const
    },
    holds: () => canvas.style.cursor === 'grabbing',
    line: () => hair.strands.groom.at,
    recut: (name: Cut) => void (hair = grown(name)),
    wears,
    on,
    /** What was chosen again and lies there still: whoever dresses the person asks for it. */
    again: (as: string) => lying('headwear', as),
  }
}
/** How far elbow, wrist and knuckles of the right arm are from where they hang. */
const gone = () => ARMS.armGone.value[1]!.clone()

describe('an arm that is held', () => {
  it.each([0, 45, 90, 135, 180, -45, -90, -135])('comes to rest when the hand does, looked at from %i degrees round', (round) => {
    for (const [dx, dy] of [[0, -270], [-96, -200], [120, -160], [-180, -90], [135, -250], [-135, -250]] as const) {
      const { send, live, seen, holds, hands } = stage({ round })
      live(1)
      const [x, y] = seen(-23.6, -58, 1)
      send('pointerdown', x, y)
      if (!holds()) continue
      let most = 0
      for (let i = 1, last = gone(); i <= 40; i++) {
        send('pointermove', x + (dx * i) / 40, y + (dy * i) / 40)
        live(1)
        most = Math.max(most, last.distanceTo(gone()))
        last = gone()
      }
      live(80)
      const there = gone()
      expect(live(30), `${dx}, ${dy}`).toBe(0)
      expect(gone().distanceTo(there), `${dx}, ${dy}`).toBeLessThan(0.05)
      // Nor does it leap on its way, wherever the elbow goes round.
      expect(most, `${dx}, ${dy}`).toBeLessThan(9)
      hands.stop()
    }
  })

  it('stays where it is while the hand does, hanging or raised', () => {
    const places: [boolean, [number, number, number]][] = [[false, [-22, -44, -3]], [false, [-23.6, -58, 1]], [false, [-23, -82, 7]], [true, [-32, -18, 16]]]
    for (const [up, place] of places) {
      const { send, live, seen, holds } = stage()
      if (up) doMen('raise')
      live(120)
      const was = gone()
      send('pointerdown', ...seen(...place))
      expect(holds()).toBe(true)
      live(60)
      expect(gone().distanceTo(was), String(place)).toBeLessThan(0.6)
      open.pop()!()
    }
  })

  it('has its shadow drawn while it moves, and not for as long as it is up', () => {
    const { live } = stage()
    doMen('raise')
    expect(live(120)).toBeGreaterThan(20)
    expect(live(60)).toBe(0)
    expect(gone().y).toBeGreaterThan(40)
    doMen('wave')
    expect(live(100)).toBeGreaterThan(80)
  })

  it('is up in one frame where nothing moves by itself, waving too, until it is lowered', () => {
    const { live } = stage({ posed: true })
    for (const deed of ['raise', 'wave'] as const) {
      doMen(deed)
      live(1)
      expect(gone().y).toBeGreaterThan(40)
      expect(live(3)).toBe(0)
      doMen('lower')
      live(1)
      expect(gone().y).toBe(0)
    }
  })
})

describe('hair under a hand', () => {
  /** Whoever has it learned by the locks: that is asked of the barber, and comes by itself. */
  const learned = async (at: ReturnType<typeof stage>) => {
    at.live(1)
    at.send('pointermove', 5, 5)
    await Promise.resolve()
    await Promise.resolve()
    at.live(1)
  }
  const apart = (a: Float32Array, b: Float32Array, p: number) => Math.hypot(a[p]! - b[p]!, a[p + 1]! - b[p + 1]!, a[p + 2]! - b[p + 2]!)

  it.each([['flow', 180, 0, -6, -12], ['mullet', 180, 0, -6, -12], ['flow', 0, 8.6, 1, 0], ['long', 0, 8.6, -3, 0]] as const)('goes with it where it hangs far off the skin: %s from %i degrees round, at %f, %f, %f', async (cut, round, X, Y, Z) => {
    const t = stage({ round, distance: 58, level: 0, cut })
    await learned(t)
    const was = t.line().slice()
    const [x, y] = t.seen(X, Y, Z)
    t.send('pointerdown', x, y)
    expect(t.holds()).toBe(true)
    // Outward, for it goes neither into the head nor into the neck.
    for (let i = 1; i <= 20; i++) {
      t.send('pointermove', x + i * 6, y - i * 2)
      t.live(1)
    }
    t.live(40)
    // What was seen under it, and not what is beneath that.
    const near = round ? -1 : 1
    const under = Array.from({ length: was.length / 3 }, (_, i) => i * 3).filter((p) => Math.abs(was[p]! - X) < 1.5 && Math.abs(was[p + 1]! - Y) < 1.5).sort((a, b) => near * (was[b + 2]! - was[a + 2]!)).slice(0, 40)
    const moved = under.reduce((sum, p) => sum + apart(t.line(), was, p), 0) / under.length
    expect(moved).toBeGreaterThan(1)
  })

  it.each([1, 0.75, 0.5, 0.22])('is found wherever it is seen, though no more than %f of it is drawn', async (share) => {
    const t = stage({ distance: 58, level: 0, cut: 'own', share })
    await learned(t)
    const missed: string[] = []
    for (let x = -5; x <= 5; x++) {
      for (let y = 9.5; y <= 11.5; y += 0.25) {
        t.send('pointerdown', ...t.seen(x, y, 6))
        if (!t.holds()) missed.push(`${x}, ${y}`)
        t.send('pointerup', ...t.seen(x, y, 6))
      }
    }
    expect(missed).toEqual([])
  })

  it.each([false, true])('has the light on it worked out anew before it is let go of, once at a time (or then, where nothing moves by itself: %s)', async (posed) => {
    const answers: ((lit: null) => void)[] = []
    const lit = vi.fn(() => new Promise<null>((answer) => answers.push(answer)))
    const t = stage({ round: 180, distance: 58, level: 0, cut: 'flow', posed, lit })
    await learned(t)
    const [x, y] = t.seen(0, -6, -12)
    t.send('pointerdown', x, y)
    const draw = (from: number, to: number) => {
      for (let i = from; i !== to; i += Math.sign(to - from)) {
        t.send('pointermove', x + i * 6, y - i * 2)
        t.live(1)
      }
    }
    draw(1, 20)
    expect(lit).toHaveBeenCalledTimes(posed ? 0 : 1)
    answers.shift()?.(null)
    await new Promise((done) => setTimeout(done))
    draw(20, 1)
    t.live(30)
    expect(lit).toHaveBeenCalledTimes(posed ? 0 : 2)
    answers.shift()?.(null)
    await new Promise((done) => setTimeout(done))
    // Held still: nothing has changed since.
    t.live(1)
    const asked = lit.mock.calls.length
    t.live(60)
    expect(lit).toHaveBeenCalledTimes(asked)
    t.send('pointerup', x, y)
    t.live(1)
    expect(lit.mock.calls.length).toBeGreaterThan(posed ? 0 : 1)
  })
})

describe('a cap in the hand', () => {
  const taken = () => {
    const t = stage({ cap: true, distance: 58, level: 0 })
    t.live(1)
    const [x, y] = t.seen(0, 11.5, 9.5)
    t.send('pointerdown', x, y)
    expect(t.holds()).toBe(true)
    return { ...t, x, y }
  }
  const drawn = ({ send, live, x, y }: ReturnType<typeof taken>, dy: number) => {
    for (let i = 1; i <= 20; i++) {
      send('pointermove', x, y + (dy * i) / 20)
      live(1)
    }
  }

  it('is taken off, and what is chosen then is none', () => {
    const t = taken()
    drawn(t, -330)
    expect(t.on.headwear).toBeUndefined()
    expect(menChoice().headwear).toBe('none')
  })

  it('leaves the one alone that was chosen meanwhile, and comes in the middle of it', () => {
    const t = taken()
    drawn(t, -20)
    t.wears('beanie')
    drawn(t, -330)
    t.send('pointerup', t.x, t.y - 330)
    t.live(5)
    expect(t.on.headwear?.as).toBe('beanie')
    expect(menChoice().headwear).toBe('beanie')
    expect(touchedMen()).toBe(false)
  })

  it('makes way for one that is chosen and still being made', () => {
    const t = taken()
    chooseMen({ headwear: 'beanie' })
    drawn(t, -330)
    expect(t.on.headwear).toBeUndefined()
    expect(menChoice().headwear).toBe('beanie')
  })

  it('that was chosen again out of the hand is on the head, and nothing else that lies there is lost', () => {
    const t = taken()
    drawn(t, -330)
    const cap = t.again('cap')!
    t.on.headwear = cap
    chooseMen({ headwear: 'cap' })
    expect(touchedMen()).toBe(false)
    drawn(t, -330)
    t.send('pointerup', t.x, t.y)
    t.live(60)
    expect(t.on.headwear).toBe(cap)
    expect(touchedMen()).toBe(false)
  })

  it('is not wanted any more by whoever takes it off before it is there', () => {
    const { live } = stage()
    live(1)
    chooseMen({ headwear: 'cap' })
    expect(doMen('tilt', 'headwear')).toBe(false)
    expect(doMen('toss', 'headwear')).toBe(true)
    expect(menChoice().headwear).toBe('none')
  })
})

describe('whether they are as they are', () => {
  it('is yes for whatever has been kept, and undoing goes back to that', async () => {
    const { hands, live, on } = stage({ cap: true })
    const turned = () => new THREE.Quaternion().setFromRotationMatrix(on.headwear!.it.object.matrix)
    live(1)
    const level = turned()
    doMen('tilt')
    doMen('raise')
    live(200)
    const [tilted, up] = [turned(), gone()]
    expect(tilted.angleTo(level)).toBeGreaterThan(0.05)
    expect(touchedMen()).toBe(true)
    const { hands: done, hair } = await hands.keep()
    expect(hair).toBe(null)
    expect(done.raised).toBe(true)
    expect(new THREE.Quaternion(...done.headwear!).angleTo(new THREE.Quaternion())).toBeGreaterThan(0.05)
    doMen('wave')
    live(60)
    // That is over by itself.
    expect((await hands.keep()).hands.raised).toBe(false)
    doMen('raise')
    hands.stays()
    doMen('tilt')
    live(200)
    expect(touchedMen()).toBe(true)
    resetMen()
    live(200)
    expect(turned().angleTo(tilted)).toBeLessThan(0.01)
    expect(gone().distanceTo(up)).toBeGreaterThan(1)
  })

  it('is no for a cap on the floor and a hand that is up, and yes when all of it is undone', () => {
    const { live } = stage({ cap: true })
    live(1)
    expect(touchedMen()).toBe(false)
    doMen('toss', 'headwear')
    expect(menChoice().headwear).toBe('none')
    expect(touchedMen()).toBe(true)
    live(200)
    resetMen()
    expect(touchedMen()).toBe(false)
    doMen('raise')
    expect(touchedMen()).toBe(true)
    doMen('lower')
    expect(touchedMen()).toBe(false)
    doMen('wave')
    live(60)
    expect(touchedMen()).toBe(true)
    // It is over by itself.
    live(200)
    expect(touchedMen()).toBe(false)
  })

  it('is yes again for hair that is cut anew', async () => {
    const t = stage({ distance: 58, level: 0, cut: 'side' })
    t.live(1)
    t.send('pointermove', 5, 5)
    await Promise.resolve()
    await Promise.resolve()
    doMen('aside')
    t.live(90)
    expect(touchedMen()).toBe(true)
    t.recut('crew')
    t.live(1)
    expect(touchedMen()).toBe(false)
  })
})
