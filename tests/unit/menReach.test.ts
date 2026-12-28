import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Arm, type Limb } from '@/components/three/menArms'
import { readHead, readTables, type Tables } from '@/components/three/menFigure'
import { bonesOf, thumbBones, type Grip } from '@/components/three/menHands'
import type { Vec } from '@/components/three/menMath'
import { REACHES, type HandOrder } from '@/components/three/menReach'
import { MIDDLE, PAIRED, SHAPES } from '@/lib/acts'

/**
 * Whether a hand of /men that is put to its nose is at its nose: the bones of the hand as they are then, against the
 * skin that is there. Where the legs bend under it (knee, foot) there is no skin to be had here: those were looked at.
 */

const unzip = (name: string) => {
  const it = gunzipSync(readFileSync(`src/assets/men/${name}`))
  return it.buffer.slice(it.byteOffset, it.byteOffset + it.byteLength) as ArrayBuffer
}
const head = readHead(unzip('head.bin.gz'))
const { joints } = readTables<Tables<never> & { joints: [Vec[][], Vec[][]] }>(unzip('wear/hands.bin.gz'))
type Three = [number, number, number]

/** Its skin, and how thick what it has on is over that. */
const skinOf = (part: 'head' | 'body', thick: number) => {
  const [places, faces] = [head.part(`${part}Position`), head.part(`${part}Index`)]
  const at = Array.from({ length: places.length / 3 }, (_, i) => new THREE.Vector3(...([0, 1, 2].map((c) => head.low[c]! + (places[3 * i + c]! / 65535) * head.span) as Three)))
  const out = at.map(() => new THREE.Vector3())
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = [faces[i]!, faces[i + 1]!, faces[i + 2]!]
    const normal = at[b]!.clone().sub(at[a]!).cross(at[c]!.clone().sub(at[a]!))
    for (const corner of [a, b, c]) out[corner]!.add(normal)
  }
  return at.map((place, i) => ({ place, out: out[i]!.normalize(), thick }))
}
const SKIN = [...skinOf('head', 0), ...skinOf('body', 1.1).filter(({ place }) => place.y < -15)]

/** The bones of a left hand that is held like that, each from here to there and so thick. */
const arm = new Arm(0) as unknown as { act: (limb: Limb) => void; joints: () => THREE.Vector3[]; at: THREE.Vector3[]; hinge: THREE.Vector3; hand: THREE.Quaternion; twist: THREE.Quaternion; pose: { bend: number; arm: THREE.Quaternion } }
function bones(limb: Limb, grip: Grip) {
  arm.act(limb)
  const elbow = arm.joints()[1]!
  const [, , elbowAtRest, wristAtRest] = arm.at as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
  const bend = new THREE.Quaternion().setFromAxisAngle(arm.hinge, arm.pose.bend)
  const goes = (it: THREE.Vector3) => it.clone().sub(wristAtRest).applyQuaternion(arm.hand).add(wristAtRest).sub(elbowAtRest).applyQuaternion(arm.twist).applyQuaternion(bend).applyQuaternion(arm.pose.arm).add(elbow)
  const turns = bonesOf(joints[0], 0, grip)
  const fingers = joints[0].map((finger) => finger.map((joint) => new THREE.Vector3(...joint)))
  const palm = new THREE.Vector3(0.6, 0, 0.8).normalize().multiplyScalar(-0.45)
  const along = new THREE.Vector3(0.075, -0.98, 0.165).normalize()
  return [
    ...fingers.slice(0, 4).flatMap((finger, k) => [
      [goes(finger[0]!.clone().addScaledVector(along, -5.6).add(palm)), goes(finger[0]!.clone().addScaledVector(along, -0.9).add(palm)), 1.4] as const,
      ...[0, 1, 2].map((i) => [goes(finger[i]!.clone().applyMatrix4(turns[1 + k * 3 + i]!)), goes(finger[i + 1]!.clone().applyMatrix4(turns[1 + k * 3 + i]!)), [0.9, 0.86, 0.76][i]!] as const),
    ]),
    ...thumbBones(fingers[4]!, turns.slice(13)).map(([a, b, thick]) => [goes(a), goes(b), thick] as const),
  ]
}

const WHERE: Partial<Record<(typeof MIDDLE)[number] | (typeof PAIRED)[number], Three>> = {
  nose: [0, 0, 13.1], mouth: [0, -5, 12.3], chin: [0, -9.5, 9.8], forehead: [0, 9, 10], crown: [0, 14.5, 1], nape: [0, -8, -7], throat: [0, -15, 6], chest: [0, -32, 12], belly: [0, -50, 12], back: [0, -57, -11],
  eye: [3.35, 4, 9.5], ear: [9.3, 2, 0], cheek: [6, -3, 8], shoulder: [15, -17, 2], hip: [15, -58, 2],
}

describe('a hand is put', () => {
  const all = [...MIDDLE.map((it) => [`lefthand_${it}`, it, 1] as const), ...PAIRED.flatMap((it) => [[`lefthand_left${it}`, it, 1] as const, [`lefthand_right${it}`, it, -1] as const])]
  it.each(all.filter(([, it]) => WHERE[it]))('%s', (order, it, side) => {
    const [x, y, z] = WHERE[it]!
    const place = new THREE.Vector3(side * x, y, z)
    const { arms, grips } = REACHES[order as HandOrder].pose(0)
    const hand = bones(arms![0]!, grips![0]!)
    const skin = SKIN.filter(({ place: at }) => at.distanceTo(place) < 24)
    let [far, gap] = [Infinity, Infinity]
    for (const [from, to, thick] of hand)
      for (const share of [0, 0.5, 1]) {
        const at = from.clone().lerp(to, share)
        far = Math.min(far, at.distanceTo(place))
        const near = skin.reduce((best, one) => (one.place.distanceToSquared(at) < best.place.distanceToSquared(at) ? one : best))
        const off = at.clone().sub(near.place)
        gap = Math.min(gap, Math.sign(off.dot(near.out)) * off.length() - thick - near.thick)
      }
    expect(far, 'so far from it').toBeLessThan(it === 'hip' ? 10 : 8)
    // What there is below the ribs belongs to the clothes.
    if (y < -30) return
    expect(gap, 'in the skin').toBeGreaterThan(-1.3)
    expect(gap, 'in the air').toBeLessThan(1.5)
  })

  it('and the right one does all of it in the mirror', () => {
    for (const it of [...MIDDLE, ...SHAPES, ...PAIRED.flatMap((it) => [`left${it}` as const, `right${it}` as const])]) {
      const across = it.replace(/^left|^right/, (side) => (side === 'left' ? 'right' : 'left'))
      const [left, right] = [REACHES[`lefthand_${it}`], REACHES[`righthand_${across}` as HandOrder]]
      expect(right.pose(0).arms![1], it).toBe(left.pose(0).arms![0])
      expect(right.pose(0).grips![1], it).toBe(left.pose(0).grips![0])
      expect(right.keeps!.map((part) => part.replace('right', 'left'))).toEqual(left.keeps)
    }
  })
})
