import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { STEPS } from '@/components/three/menDances'
import { LEGS, WAIST_AT } from '@/components/three/menLegs'
import { bareArms, handsSeen } from '@/components/three/menHands'
import { GRIPS, LIMBS } from '@/components/three/menPoses'
import { STAND } from '@/components/three/menRoom'
import { Stance, walks, type Pose } from '@/components/three/menStance'
import { TUNES, tuneOf } from '@/features/sound/doira'
import { DANCES, gestureOf, isAct } from '@/lib/acts'

/** What the person of /men does with arms and legs: that it is never torn, never sinks into the floor, and stands afterwards as before. */

const done = new Stance()
const hold = (pose: Pose, stance = done) => {
  stance.aim(pose)
  stance.step(0, 0)
  stance.apply()
  return stance
}
afterEach(() => void hold({}))

/** Where a point of the left (0) or right leg has gone in the room, bent as LEGS_GLSL does it. */
const gone = (side: 0 | 1, joint: 0 | 1 | 2) => {
  const [hip, knee, ankle] = LEGS.legAt.value.slice(side * 3) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]
  const at = [hip, knee, ankle][joint]!.clone()
  const about = (pivot: THREE.Vector3, turn: THREE.Quaternion) => at.sub(pivot).applyQuaternion(turn).add(pivot)
  if (joint > 1) about(knee, LEGS.legTurn.value[side * 3 + 1]!)
  if (joint > 0) about(hip, LEGS.legTurn.value[side * 3]!)
  return about(WAIST_AT, LEGS.hipsTurn.value).applyMatrix4(STAND.matrix)
}
const ANKLES = [0, 1].map((side) => LEGS.legAt.value[side * 3 + 2]!.clone())

describe('standing', () => {
  it.each<[string, Pose]>([
    ['with bent knees', { at: [0, -12, 0] }],
    ['aside and turned', { at: [6, -6, -3], hips: [0.1, 0.5, 0.08], chest: [0, -0.2, 0] }],
    ['on a stool', { at: [0, -36, -27], feet: [[3, 0, 13, 0.18], [-3, 0, 13, -0.18]] }],
  ])('%s, its feet stay where they are put', (_, pose) => {
    hold(pose)
    for (const side of [0, 1] as const) {
      const [x, y, z] = pose.feet?.[side] ?? [0, 0, 0]
      const ankle = gone(side, 2)
      const wanted = ANKLES[side]!.clone().add(new THREE.Vector3(x, y, z))
      // A foot that points elsewhere is turned about its ball or heel, and takes its ankle along.
      expect(ankle.distanceTo(wanted), `${side}`).toBeLessThan(pose.feet ? 3 : 0.3)
      expect(gone(side, 1).z, 'the knee goes ahead').toBeGreaterThan(gone(side, 0).z - 1)
    }
  })

  it('goes back to nothing at all, whatever it was in the middle of', () => {
    const stance = hold({ at: [0, -20, 0], hips: [0, Math.PI * 2, 0], arms: [LIMBS.wave, LIMBS.heart], grips: [GRIPS.fist, null], feet: [[0, 9, 4, 6.4], [0, 0, 0, 6.2]] }, new Stance())
    expect([stance.still, STAND.still]).toEqual([false, false])
    stance.aim({})
    // By the shorter way: it has turned right round, and does not turn back.
    stance.step(1 / 60, 0.3)
    stance.apply()
    expect(Math.abs(new THREE.Euler().setFromQuaternion(LEGS.hipsTurn.value, 'YXZ').y)).toBeLessThan(0.01)
    for (let i = 0; i < 400; i++) stance.step(i % 50 ? 1 / 60 : 0.25, 0.3)
    stance.apply()
    expect([stance.still, STAND.still, LEGS.legsOut.value]).toEqual([true, true, 0])
    expect(STAND.matrix.equals(new THREE.Matrix4())).toBe(true)
  })

  it('survives a number that is none', () => {
    const stance = new Stance()
    stance.aim({ at: [NaN, 0, 0], arms: [{ ...LIMBS.wave, swing: NaN }, null] })
    for (let i = 0; i < 20; i++) stance.step(1 / 60, 0.2)
    stance.aim({})
    stance.step(1 / 60, 0.2)
    stance.apply()
    expect(STAND.matrix.elements.every(Number.isFinite)).toBe(true)
  })

  it('walks round without sliding, one foot at a time', () => {
    const path = (t: number) => ({ x: 0, z: 0, yaw: t })
    for (let t = 0; t < 6; t += 0.01) {
      const [now, next] = [walks(t, 0.8, path), walks(t + 0.01, 0.8, path)]
      const goes = now.map(([x, , z], side) => Math.hypot(next[side]![0] - x, next[side]![2] - z) > 1e-6)
      expect(goes[0] && goes[1], `at ${t}`).toBe(false)
      now.forEach(([, y], side) => goes[side] || expect(y).toBeLessThan(0.2))
    }
  })
})

describe.each(DANCES)('the dance %s', (dance) => {
  const beats = Array.from({ length: 38 * 8 }, (_, i) => i / 8)

  it('has a pose for every moment of its tune, on at least one foot but for a hop', () => {
    let hops = 0
    for (const beat of beats) {
      const pose = STEPS[dance](beat)
      const numbers = JSON.stringify(pose, (_, it: unknown) => (it instanceof THREE.Vector3 ? it.toArray() : it))
      expect(numbers, `at ${beat}`).not.toContain('null,null,null')
      hold(pose)
      expect(STAND.matrix.elements.every(Number.isFinite), `at ${beat}`).toBe(true)
      const heights = [gone(0, 2).y - ANKLES[0]!.y, gone(1, 2).y - ANKLES[1]!.y]
      expect(Math.min(...heights), `through the floor at ${beat}`).toBeGreaterThan(-1.5)
      if (Math.min(...heights) > 6) hops++
    }
    expect(hops).toBeLessThan(beats.length / 4)
  })

  it('is played: loud enough, never too loud, and as long as it is danced', () => {
    const tune = tuneOf(dance)
    expect(tune.length / 24_000).toBeGreaterThan(36 * TUNES[dance].beat)
    let [peak, power] = [0, 0]
    for (const x of tune) {
      peak = Math.max(peak, Math.abs(x))
      power += x * x
    }
    expect(peak).toBeLessThanOrEqual(1)
    expect(Math.sqrt(power / tune.length)).toBeGreaterThan(0.04)
  })
})

describe('what goes with the words', () => {
  it.each([
    ['Assalomu alaykum! Men Dilshodjonman.', 'heart'],
    ['Va alaykum assalom, og’ayni!', 'heart'],
    ['Xayr, o‘zingizni ehtiyot qiling.', 'wave'],
    ['E, qo‘ysangchi, bo‘lmagan gap!', 'away'],
    ['Qoyil, zo‘rsan-ku!', 'thumb'],
    ['Vallohi bilmayman, og‘ayni.', 'shrug'],
  ])('%s: %s', (said, act) => expect(gestureOf(said, 'warm', false, 0)).toBe(act))

  it('is not in every word that looks like one, nor every time', () => {
    for (const said of ['Bozorda olma sotiladi.', 'Men Qo‘qonda yashayman.', 'Hayron qoldim.', 'Salomatlik boylik.']) expect(gestureOf(said, 'warm', false, 0)).toBeNull()
    expect(gestureOf('Qoyil, zo‘r!', 'warm', false, 0.99)).toBeNull()
    expect([gestureOf('Ha-ha!', 'cheerful', true, 0.1), gestureOf('Ha-ha!', 'cheerful', true, 0.9)]).toEqual(['clap', null])
  })

  it('never has it show a finger by itself: that is asked for by the server alone', () => {
    for (let chance = 0; chance < 1; chance += 0.05) expect(gestureOf('Ahmoq o‘zing, yo‘qol!', 'irritated', false, chance)).not.toBe('finger')
    expect(isAct('finger')).toBe(true)
    expect([isAct('kukish'), isAct(null), isAct('constructor')]).toEqual([false, false, false])
  })
})

describe('its hands', () => {
  // One put in after that is one three may never send to the card (bareArms).
  it('have the attribute their fingers move from before they are first drawn', () => {
    const packed = new Uint16Array([0, 65535, 13107, 0, 6553, 0, 65535, 0])
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(packed, 4, true))
    bareArms({ root: new THREE.Group(), geometry, low: [0, 0, 0], span: 1 })
    bareArms(null)
    const { array, itemSize } = geometry.attributes.position!
    expect(itemSize).toBe(3)
    expect(array).toBeInstanceOf(Float32Array)
    expect([...array].map((x) => Math.round(x * 10) / 10)).toEqual([0, 1, 0.2, 0.1, 0, 1])
  })

  it('are not lifted before they are there', () => {
    const root = new THREE.Group()
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Uint16Array(4), 4, true))
    expect(handsSeen()).toBe(false)
    bareArms({ root, geometry, low: [0, 0, 0], span: 1 })
    expect(handsSeen()).toBe(false)
    new THREE.Group().add(root)
    expect(handsSeen()).toBe(true)
    bareArms(null)
  })
})
