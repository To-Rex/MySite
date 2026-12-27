import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { readTables, type Tables } from '@/components/three/menFigure'
import { apart, bonesOf, thumbBones, type Grip } from '@/components/three/menHands'
import type { Vec } from '@/components/three/menMath'
import { GRIPS } from '@/components/three/menPoses'

/** How the hands of /men are held: that no thumb is ever in the hand it is of, in any of the ways there are nor on the way from one to another. */

const { buffer, byteOffset, byteLength } = gunzipSync(readFileSync(resolve(process.cwd(), 'src/assets/men/wear/hands.bin.gz')))
const { joints } = readTables<Tables<never> & { joints: [Vec[][], Vec[][]] }>(buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer)

/** How far the thumb's skin is from that of the nearest finger, in centimetres. */
function room(side: 0 | 1, grip: Grip): number {
  const bones = bonesOf(joints[side], side, grip)
  const at = joints[side].map((finger) => finger.map((it) => new THREE.Vector3(...it)))
  const thumb = thumbBones(at[4]!, bones.slice(13))
  const thick = [0.9, 0.86, 0.76]
  return Math.min(
    ...at.slice(0, 4).flatMap((finger, f) =>
      [0, 1, 2].flatMap((i) => {
        const turn = bones[1 + f * 3 + i]!
        const bone = [finger[i]!.clone().applyMatrix4(turn), finger[i + 1]!.clone().applyMatrix4(turn), thick[i]!] as const
        // Where the first finger and the thumb grow out of the same hand they touch anyway.
        return thumb.map((one, k) => (k === 0 && f === 0 && i === 0 ? 1 : apart(one, bone)))
      }),
    ),
  )
}
const between = (a: Grip, b: Grip, u: number): Grip => {
  const mix = (x: readonly number[], y: readonly number[]) => x.map((v, i) => v + (y[i]! - v) * u)
  return { fingers: a.fingers.map((finger, f) => mix(finger, b.fingers[f]!)), thumb: mix(a.thumb, b.thumb) } as unknown as Grip
}
const NAMES = Object.keys(GRIPS) as (keyof typeof GRIPS)[]

describe.each([['left', 0], ['right', 1]] as const)('the %s hand', (_, side) => {
  it.each(NAMES)('has its thumb outside itself: %s', (name) => expect(room(side, GRIPS[name])).toBeGreaterThan(-0.3))

  it('has it there all the way from any of them to any other', () => {
    for (const from of NAMES) for (const to of NAMES) for (const u of [0.2, 0.4, 0.6, 0.8]) expect(room(side, between(GRIPS[from], GRIPS[to], u)), `${from} to ${to} at ${u}`).toBeGreaterThan(-0.45)
  })

  it('has its thumb on what it holds', () => {
    for (const name of ['fist', 'finger', 'point', 'pinch', 'snap', 'one'] as const) expect(room(side, GRIPS[name]), name).toBeLessThan(0.5)
  })
})
