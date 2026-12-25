import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { FORWARD, LOOKED_AT, createFigure, type Figure } from '@/components/three/menFigure'
import { createLife, type Life } from '@/components/three/menLife'
import { MOVE } from '@/components/three/menMove'

/** The person of /men, out of the real files, looking about: where the eyes point, and what the lashes do meanwhile. */

let figure: Figure
let life: Life

beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(resolve(process.cwd(), `.${url}`))))
  // Nothing here looks at the pictures.
  vi.stubGlobal('createImageBitmap', async () => ({ close() {} }))
  // Every chance falls in the middle: no glances aside, and a blink when one is due.
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  figure = await createFigure('low', 1)
  life = await createLife(figure)
})
afterAll(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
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
