import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { FOLDS, FORWARD, LIDS, LOOKED_AT, createFigure, unpack, type Figure, type Tables } from '@/components/three/menFigure'
import { HELD, createLife, type Life } from '@/components/three/menLife'
import { MOVE } from '@/components/three/menMove'
import { POSES } from '@/lib/lips'
import { MIEN, SMILES } from '@/lib/mien'
import { CHOICES, type Face } from '@/lib/men'

/** The person of /men, out of the real files, looking about: where the eyes point, and what the lashes do meanwhile. */

/** What the conversation is doing: none, until a test begins one. */
const talk = vi.hoisted(() => ({ state: 'off', said: null as object | null }))
vi.mock('@/lib/voice', async (actual) => ({ ...(await actual<object>()), voiceNow: () => talk, saidNow: () => talk.said }))

let figure: Figure
let life: Life
let folded: number[]

beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(resolve(process.cwd(), `.${url}`))))
  // Nothing here looks at the pictures.
  vi.stubGlobal('createImageBitmap', async () => ({ close() {} }))
  // Every chance falls in the middle: no glances aside, and a blink when one is due.
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  figure = await createFigure('low', 1)
  folded = FOLDS.folded.value.toArray()
  life = await createLife(figure)
})
afterAll(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('has no fold in its skin until there is a picture of them: one of nothing made it dark brown for as long as that took', () => {
  expect(folded).toEqual([0, 0, 0, 0])
})

/** Somebody stands there for two seconds, and until a blink is over. */
const lookAt = (x: number, y: number, z: number) => {
  const at = new THREE.Vector3(x, y, z)
  const shift = figure.head.geometry.attributes.shift!.array
  const blinking = () => shift.some((v, i) => i % 4 === 1 && v < -0.35)
  for (let i = 0; i < 60 || (blinking() && i < 600); i++) life.live(1 / 30, { at, face: 'calm' })
  return at
}
const aside = (turn: number, up = 0) => [Math.sin(turn) * Math.cos(up) * 58, 4 + Math.sin(up) * 58, 1 + Math.cos(turn) * Math.cos(up) * 58] as const

/** Every lash as it is and as it grew: how far its root has gone, in centimetres, and how far it has turned, in degrees. */
const lashes = () => {
  const { points, mesh } = figure.tufts.lashes
  const now = (mesh.geometry.attributes.root as THREE.InterleavedBufferAttribute).data.array
  const read = (from: ArrayLike<number>, i: number) => new THREE.Vector3(from[i]!, from[i + 1]!, from[i + 2]!).multiplyScalar(figure.file.span / 65535)
  return Array.from({ length: points.length / 9 }, (_, hair) => {
    const [root, tip, wasRoot, wasTip] = [read(now, hair * 9), read(now, hair * 9 + 6), read(points, hair * 9), read(points, hair * 9 + 6)]
    return { gone: root.distanceTo(wasRoot), turned: THREE.MathUtils.radToDeg(tip.sub(root).angleTo(wasTip.sub(wasRoot))) }
  })
}

it.each([-0.7, -0.5, -0.25, 0.25, 0.5, 0.7])('keeps its lashes lying as they grew when it looks %s to the side', (turn) => {
  lookAt(...aside(turn))
  const all = lashes()
  // The lids give way to the eye, by more than a millimetre, and the lashes go out with them.
  expect(Math.max(...all.map(({ gone }) => gone))).toBeGreaterThan(Math.abs(turn) > 0.4 ? 0.05 : 0)
  expect(Math.max(...all.map(({ gone }) => gone))).toBeLessThan(0.25)
  // Once they stood on end over the iris, turned by 70 degrees with the corner of skin they grow in.
  expect(Math.max(...all.map(({ turned }) => turned))).toBeLessThan(12)
})

/** How far to the side something points, and how far up, in degrees. */
const way = (v: THREE.Vector3) => [Math.atan2(v.x, v.z), Math.atan2(v.y, Math.hypot(v.x, v.z))].map(THREE.MathUtils.radToDeg) as [number, number]

/** Both eyes are on a place as they were on the lens. */
const meets = (at: THREE.Vector3) => {
  const back = MOVE.nod.value.clone().invert()
  figure.eyes.forEach(({ ball }, k) => {
    const { center, gaze } = figure.file.eyes[k]!
    const eye = new THREE.Vector3(...center)
    // By how much the iris is beside the line to what is looked at: then, and now, in the head as it is turned.
    const [thenYaw, thenPitch] = way(new THREE.Vector3(...gaze)).map((v, i) => v - way(LOOKED_AT.clone().sub(eye))[i]!)
    const [yaw, pitch] = way(FORWARD.clone().applyQuaternion(ball.quaternion)).map((v, i) => v - way(at.clone().applyMatrix4(back).sub(eye))[i]!)
    // As the photographs have it: were the lens taken to have been anywhere else, both would be wrong alike.
    expect(thenPitch).toBeCloseTo(-5.7, 0)
    expect(Math.abs(yaw! - thenYaw!)).toBeLessThan(1)
    expect(Math.abs(pitch! - thenPitch!)).toBeLessThan(1)
  })
}

it.each([
  ['in front', [0, 4, 59]],
  ['to the left', aside(-0.4)],
  ['to the right and higher', aside(0.4, 0.2)],
  ['lower, where all of the person is seen from', [0, -53, 300]],
  ['ten metres off', [0, -4, 1000]],
] as const)('looks at whoever stands %s as it looked at who photographed it', (_, [x, y, z]) => {
  meets(lookAt(x, y, z))
})

it.each([
  ['down to the waist', [0, -20, 151]],
  ['all of it', [0, -53, 300]],
] as const)('looks at whoever sees %s with nothing moving, too', (_, at) => {
  MOVE.nod.value.identity()
  life.pose('calm', new THREE.Vector3(...at))
  meets(new THREE.Vector3(...at))
})

it('does not cross its eyes over what is close to them', () => {
  lookAt(0, 4, 18)
  const [one, other] = figure.eyes.map(({ ball }, k) => way(FORWARD.clone().applyQuaternion(ball.quaternion))[0] - way(new THREE.Vector3(...figure.file.eyes[k]!.gaze))[0])
  expect(Math.abs(one! - other!)).toBeLessThan(2)
})

/** Goes on until the lids are shut as far as they go. */
const blinks = (face: Face) => {
  for (let i = 0; i < 60; i++) life.live(1 / 30, { at: LOOKED_AT, face })
  for (let i = 0; i < 900; i++) {
    life.live(1 / 60, { at: LOOKED_AT, face })
    if (LIDS.shut.value > HELD[face].shut - 0.001) return
  }
  throw new Error('it never blinked')
}

/** The two edges of the lids of an eye as they stand: how far apart, straight up, at every point of the lower one that is not in a corner. */
const apart = (k: number) => {
  const { center, upper, lower } = figure.file.eyes[k]!
  const [now, rest] = [figure.surfaces()[0]!, figure.rest()]
  const at = (from: ArrayLike<number>, i: number) => [0, 1, 2].map((c) => from[i * 3 + c]!) as [number, number, number]
  const edge = (points: typeof upper) =>
    points.map((point) => {
      let [best, near] = [0, Infinity]
      for (let i = 0; i < rest.length / 3; i++) {
        const [x, y, z] = at(rest, i)
        const far = Math.hypot(x - point[0], y - point[1], z - point[2])
        if (far < near) [best, near] = [i, far]
      }
      return at(now, best)
    })
  const over = edge(upper).sort((a, b) => a[0] - b[0])
  return edge(lower)
    .filter(([x]) => Math.abs(x - center[0]) < 0.9)
    .map(([x, y]) => {
      const next = Math.max(1, over.findIndex((p) => p[0] >= x))
      const [a, b] = [over[next - 1]!, over[next]!]
      return a[1] + ((x - a[0]) / (b[0] - a[0] || 1)) * (b[1] - a[1]) - y
    })
}

it.each(CHOICES.face)('shuts its eyes: %s', (face) => {
  blinks(face)
  // Less than a millimetre between them, where the lashes are; a cheek that is pushed up takes the lower one behind the upper.
  const gaps = [...apart(0), ...apart(1)]
  expect(Math.max(...gaps)).toBeLessThan(0.1)
  expect(Math.min(...gaps)).toBeGreaterThan(-0.2)
})

it('lets its lashes hang when its eyes are shut, with more of them than one can tell apart when they are open', () => {
  const more = figure.root.children.at(-1) as THREE.Mesh
  life.pose('calm', LOOKED_AT)
  const awake = lashes()
  expect(more.visible).toBe(false)
  expect(LIDS.shut.value).toBe(0)
  expect(Math.max(...awake.map(({ gone }) => gone))).toBeLessThan(0.01)
  expect(Math.max(...awake.map(({ turned }) => turned))).toBeLessThan(1)

  blinks('calm')
  expect(more.visible).toBe(true)
  const { points, mesh } = figure.tufts.lashes
  const now = (mesh.geometry.attributes.root as THREE.InterleavedBufferAttribute).data.array
  // Those of the upper lids have come down with them; every one of these points down and forward.
  const fell = lashes().flatMap(({ gone }, hair) => (gone > 0.35 ? [hair * 9] : []))
  expect(fell.length).toBeGreaterThan(points.length / 9 / 3)
  for (const i of fell) {
    expect(now[i + 7]!).toBeLessThan(now[i + 1]!)
    expect(now[i + 8]!).toBeGreaterThan(now[i + 2]!)
  }
})

it.each(['open', 'laugh', 'tongue'] as const)('keeps its neck in the collar, and its chin going down over it: %s', (face) => {
  life.pose(face, LOOKED_AT)
  const [now, rest] = [figure.surfaces()[0]!, figure.rest()]
  const gone = (where: (x: number, y: number, z: number) => boolean) => {
    let most = 0
    for (let i = 0; i < rest.length; i += 3) if (where(rest[i]!, rest[i + 1]!, rest[i + 2]!)) most = Math.max(most, Math.hypot(now[i]! - rest[i]!, now[i + 1]! - rest[i + 1]!, now[i + 2]! - rest[i + 2]!))
    return most
  }
  // The highest collar ends on a line from under the chin to the nape.
  expect(gone((_, y, z) => y < -12.2 - 0.59 * (z - 4.5))).toBeLessThan(0.02)
  expect(gone((x, y, z) => Math.abs(x) < 2 && y < -7 && z > 9)).toBeGreaterThan(1)
  life.pose('calm', LOOKED_AT)
})

it('has a mouth to talk with: its own corners, a jaw that takes the lower teeth along, and lips that shut', async () => {
  const read = (name: string) => unpack<Tables<string>>(Promise.resolve(new Blob([readFileSync(resolve(process.cwd(), `src/assets/men/${name}.bin.gz`))])))
  const [faces, speech] = await Promise.all([read('faces'), read('speech')])
  const shapes = Object.fromEntries(POSES.map((pose) => [pose, [new Int16Array(speech.part(pose).buffer), new Int16Array(speech.part(`in_${pose}`).buffer)]] as const))
  for (const pose of POSES) {
    expect(shapes[pose]![0].length, pose).toBe(faces.part('smile').length)
    expect(shapes[pose]![1].length, pose).toBe(faces.part('in_smile').length)
  }
  const inside = faces.part('mouth')
  const teeth = [...faces.part('mouthTone')].flatMap((kind, i) => (i % 4 === 3 && kind === 1 ? [(i - 3) / 4] : []))
  const down = teeth.map((i) => ({ y: (inside[i * 3 + 1]! / 32767) * 40 - 20, by: shapes.jaw![1][i * 4 + 1]! * 0.002 }))
  const [lower, upper] = [down.filter(({ y }) => y < -4), down.filter(({ y }) => y > -3.2)]
  expect(Math.max(...lower.map(({ by }) => by))).toBeLessThan(-0.8)
  expect(Math.min(...upper.map(({ by }) => by))).toBeGreaterThan(-0.4)
  // Nobody sees in between lips that are pressed together.
  expect(Math.max(...teeth.map((i) => shapes.press![1][i * 4 + 3]!)) / 250).toBeLessThan(0.3)
  // With the jaw down they meet as they do at rest, and it is dark behind them.
  const lips = [...faces.part('mouthTone')].flatMap((kind, i) => (i % 4 === 3 && kind === 0 ? [(i - 3) / 4] : []))
  const apart = lips.map((i) => Math.abs(shapes.jaw![1][i * 4 + 1]! + shapes.seal![1][i * 4 + 1]!) * 0.002)
  expect(Math.min(...apart)).toBeLessThan(0.05)
  expect(Math.max(...teeth.map((i) => shapes.jaw![1][i * 4 + 3]! + shapes.seal![1][i * 4 + 3]!)) / 250).toBeLessThan(0.3)
  // The tip of the tongue is a tongue's, and goes up.
  const tongue = [...faces.part('mouthTone')].flatMap((kind, i) => (i % 4 === 3 && kind === 2 ? [(i - 3) / 4] : []))
  expect(Math.max(...tongue.map((i) => shapes.tip![1][i * 4 + 1]!)) * 0.002).toBeGreaterThan(0.7)
  expect(shapes.tip![0].every((v) => v === 0)).toBe(true)
})

it('has a face to talk with: brows that go up by themselves, and nothing but a smile that moves the lips', async () => {
  const file = await unpack<Tables<string>>(Promise.resolve(new Blob([readFileSync(resolve(process.cwd(), 'src/assets/men/speech.bin.gz'))])))
  const rest = figure.rest()
  const gone = Object.fromEntries(
    MIEN.map((name) => {
      const by = new Int16Array(file.part(name).buffer)
      return [name, (where: (x: number, y: number, z: number) => boolean) => Math.max(0, ...Array.from({ length: by.length / 4 }, (_, i) => (where(rest[i * 3]!, rest[i * 3 + 1]!, rest[i * 3 + 2]!) ? Math.hypot(by[i * 4]!, by[i * 4 + 1]!, by[i * 4 + 2]!) * 0.002 : 0)))]
    }),
  )
  const [left, right] = [(x: number, y: number) => x > 2 && y > 5, (x: number, y: number) => x < -2 && y > 5]
  const lips = (x: number, y: number, z: number) => Math.abs(x) < 1.5 && Math.abs(y + 3.6) < 0.3 && z > 9
  expect(gone.browL!(left)).toBeGreaterThan(0.5)
  expect(gone.browL!(right)).toBeLessThan(0.05)
  expect(gone.browR!(right)).toBeGreaterThan(0.5)
  for (const name of MIEN) {
    if ((SMILES as readonly string[]).includes(name)) expect(gone[name]!(lips), name).toBeGreaterThan(0.1)
    else expect(gone[name]!(lips), name).toBeLessThan(0.02)
  }
})

/** Something is held out at it, so far to the side of the middle of its left eye and so far under it. */
const poke = (aside: number, under: number, seconds: number, from: readonly [number, number, number] = [0, 4, 59]) => {
  const at = new THREE.Vector3(...from)
  const [eye] = figure.file.eyes.filter(({ center }) => center[0] > 0)
  const to = new THREE.Vector3(eye!.center[0] + aside, eye!.center[1] - under, eye!.center[2] + 1.5)
  const poke = new THREE.Ray(at, to.applyMatrix4(MOVE.nod.value).sub(at).normalize())
  for (let i = 0; i < seconds * 60; i++) life.live(1 / 60, { at, face: 'calm', poke })
  return LIDS.shut.value
}

it('shuts its eyes before something gets into them, and opens them when it has gone', () => {
  // Let any blink pass, and then hold no breath: none is due for two seconds after one.
  const settled = () => {
    lookAt(0, 4, 59)
    return LIDS.shut.value
  }
  expect(settled()).toBeLessThan(0.05)
  expect(poke(0, 0.3, 0.15)).toBeGreaterThan(0.95)
  // For as long as it is there.
  expect(poke(0, 0.3, 4)).toBeGreaterThan(0.99)
  // A little off is still too near to look.
  expect(poke(1.5, 2, 0.5)).toBeGreaterThan(0.9)
  poke(0, 12, 1)
  expect(settled()).toBeLessThan(0.05)
})

it('narrows them at what is near, and does not mind what is at its chin or behind it', () => {
  lookAt(0, 4, 59)
  poke(0, 9, 0.1)
  expect(LIDS.shut.value).toBeLessThan(0.05)
  // Led there slowly: whatever comes fast is not waited for.
  for (let under = 9; under > 3.6; under -= 0.1) poke(0, under, 1 / 60)
  const wary = poke(0, 3.6, 0.3)
  expect(wary).toBeGreaterThan(0.08)
  expect(wary).toBeLessThan(0.4)
  poke(0, 12, 1)
  lookAt(0, 4, 59)
  expect(poke(0, 0, 0.3, [0, 4, -60])).toBeLessThan(0.05)
})

it('talks with its mouth even if the conversation was begun before it had come to life', async () => {
  const mouth = Object.fromEntries(POSES.map((pose) => [pose, pose === 'jaw' ? 1 : 0]))
  Object.assign(talk, { state: 'speaking', said: { mouth, loud: 1, mood: 'warm', asks: false, laugh: 0, high: 0, rest: 0 } })
  const quick = await createLife(figure)
  const shift = figure.head.geometry.attributes.shift!.array
  const step = () => quick.live(1 / 30, { at: new THREE.Vector3(0, 4, 59), face: 'calm' })
  const chin = () => Math.min(...Array.from(shift).filter((_, i) => i % 4 === 1))
  // Down by a centimetre: no blink is that much, which goes 8 mm.
  await vi.waitFor(() => {
    step()
    expect(chin()).toBeLessThan(-1)
  }, 5000)
  Object.assign(talk, { state: 'off', said: null })
})
