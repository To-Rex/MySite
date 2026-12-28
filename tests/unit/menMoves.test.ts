import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { STEPS, danceToo, momentOf } from '@/components/three/menDances'
import { LEGS, WAIST_AT } from '@/components/three/menLegs'
import { bareArms, handsSeen } from '@/components/three/menHands'
import { ORDERED } from '@/components/three/menOrders'
import { GRIPS, LIMBS } from '@/components/three/menPoses'
import { createActs } from '@/components/three/menActs'
import { createBearing } from '@/components/three/menPosture'
import { STAND } from '@/components/three/menRoom'
import { Stance, walks, type Pose } from '@/components/three/menStance'
import { beatAt, beatsOf, firstOf, timeOf } from '@/features/sound/drummer'
import { ENDS, tuneOf } from '@/features/sound/today'
import { DANCES, POSTURES, doingNow, gestureOf, isAct, onAsked, type Act, type Posture } from '@/lib/acts'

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

/** What a pose would do to somebody: that it is one at all, and how high each foot is. */
function stands(pose: Pose, what: string): [number, number] {
  const numbers = JSON.stringify(pose, (_, it: unknown) => (it instanceof THREE.Vector3 ? it.toArray() : it))
  expect(numbers, what).not.toMatch(/null,null,null|\[null,\d/)
  if (hold(pose).still) return [0, 0]
  expect(STAND.matrix.elements.every(Number.isFinite), what).toBe(true)
  const heights = [gone(0, 2).y - ANKLES[0]!.y, gone(1, 2).y - ANKLES[1]!.y] as [number, number]
  expect(Math.min(...heights), `through the floor: ${what}`).toBeGreaterThan(-1.5)
  return heights
}

describe.each(DANCES)('the dance %s', (dance) => {
  beforeAll(async () => {
    vi.stubGlobal('fetch', async (url: string) => new Response(readFileSync(resolve(process.cwd(), `.${url.split('?')[0]}`))))
    await danceToo(dance)
    vi.unstubAllGlobals()
  })
  const long = beatsOf(dance)
  const beats = Array.from({ length: long * 8 }, (_, i) => i / 8)

  it('has a pose for every moment of its tune, on at least one foot but for a hop', () => {
    const hops = beats.filter((beat) => Math.min(...stands(STEPS[dance].pose(beat), `at ${beat}`)) > 6)
    expect(hops.length).toBeLessThan(beats.length / 4)
  })

  it('goes from one moment to the next as a body can', () => {
    // On the way from pose to pose it is carried by the springs in menStance.ts: here nothing may leave the reach of an arm (54 cm, and a lifted shoulder goes up to 8 along) or a leg.
    for (const beat of beats) {
      const { arms = [], at = [0, 0, 0] } = STEPS[dance].pose(beat)
      for (const arm of arms) if (arm) expect(arm.at.distanceTo(new THREE.Vector3(18.5, -21, 0)), `at ${beat}`).toBeLessThan(62)
      expect(Math.hypot(at[0], at[2]), `at ${beat}`).toBeLessThan(70)
    }
  })

  it('knows its beats by the clock and the clock by its beats', () => {
    let before = -1
    for (const beat of beats) {
      expect(beatAt(dance, timeOf(dance, beat))).toBeCloseTo(beat, 5)
      expect(timeOf(dance, beat)).toBeGreaterThan(before)
      before = timeOf(dance, beat)
    }
  })
})

it('is played for the modern one: loud enough, never too loud, and as long as it is danced', () => {
  const tune = tuneOf()
  expect(tune.length / 24_000).toBeGreaterThan(timeOf('modern', ENDS))
  let [peak, power] = [0, 0]
  for (const x of tune) {
    peak = Math.max(peak, Math.abs(x))
    power += x * x
  }
  expect(peak).toBeLessThanOrEqual(1)
  expect(Math.sqrt(power / tune.length)).toBeGreaterThan(0.04)
})

it('hears where a recording begins, whatever silence a decoder has put before it', () => {
  const stroke = Array.from({ length: 2000 }, (_, i) => Math.sin(i / 5) * Math.exp(-i / 500))
  for (const silence of [0, 576, 1105, 2257]) expect(Math.abs(firstOf(new Float32Array([...new Array<number>(silence).fill(0.001), ...stroke])) - silence)).toBeLessThan(4)
})

it.each(DANCES)('dances the %s as somebody has danced it, on a line without corners', (dance) => {
  const [a, b, c] = [momentOf(dance, 7.999)!, momentOf(dance, 8)!, momentOf(dance, 8.001)!]
  expect(b.length).toBe(44)
  b.forEach((x, i) => expect(Math.abs(c[i]! - 2 * x + a[i]!)).toBeLessThan(0.05))
  expect(momentOf(dance, 0)!.every(Number.isFinite)).toBe(true)
  // And once it is over there are thanks, or a pose.
  expect(momentOf(dance, 1e6)).toBeNull()
  expect(STEPS[dance].pose(1e6).arms).toHaveLength(2)
})

describe('what it is told to do', () => {
  it.each(Object.entries(ORDERED))('%s', (order, { long, pose, lids, look }) => {
    for (let t = 0; t <= Math.min(long, 9); t += 0.05) {
      const heights = stands(pose(t), `${order} at ${t}`)
      if (order !== 'jump') expect(Math.min(...heights), `${order} at ${t}`).toBeLessThan(order === 'run' || order === 'tiptoe' ? 8 : 3)
      for (const arm of pose(t).arms ?? []) if (arm) expect(arm.at.distanceTo(new THREE.Vector3(18.5, -21, 0)), `${order} at ${t}`).toBeLessThan(/_(left|right)(knee|foot)/.test(order) ? 64 : 58) // across, down there, at its full length
      for (const shut of lids?.(t) ?? []) expect(shut >= 0 && shut <= 1).toBe(true)
      expect(look?.(t)?.every(Number.isFinite) ?? true).toBe(true)
    }
  })

  it('comes down again from a jump', () => {
    const highest = Math.max(...Array.from({ length: 240 }, (_, i) => ORDERED.jump.pose(i / 100).at![1]))
    expect(highest).toBeGreaterThan(12)
    expect(Math.abs(ORDERED.jump.pose(2.4).at![1])).toBeLessThan(0.5)
  })
})

describe('how it stands, sits and lies', () => {
  const step = 1 / 60
  /** Lets it go on until it is there, looking at every moment on the way. */
  const until = (bearing: ReturnType<typeof createBearing>, stance: Stance, look = () => {}) => {
    for (let t = 0; t < 15; t += step) {
      const { pose, feet, soon, busy, place } = bearing.live(step)
      stance.aim({ ...pose, feet: feet ?? pose.feet })
      stance.step(step, soon)
      stance.apply()
      if (!stance.still) look()
      if (!busy && t > 1.2) return place
    }
    throw new Error('never gets there')
  }
  /** How far everything of it is over the floor, which is 162 under its eyes. */
  const lowest = () => Math.min(...([0, 1] as const).flatMap((side) => ([0, 1, 2] as const).map((joint) => gone(side, joint).y)), ...[[0, 0, 0], [18, -21, 0], [-18, -21, 0], [0, -56, -2]].map((at) => new THREE.Vector3(...(at as [number, number, number])).applyMatrix4(STAND.matrix).y))
  const all: [Posture, Posture, boolean][] = POSTURES.flatMap((from) => POSTURES.filter((to) => to !== from).flatMap((to) => [false, true].map((long): [Posture, Posture, boolean] => [from, to, long])))

  it.each(all)('from %s to %s (in a long coat: %s), and nothing of it goes through the floor', (from, to, long) => {
    const [bearing, stance] = [createBearing(), new Stance()]
    bearing.go(from, long)
    until(bearing, stance)
    bearing.go(to, long)
    until(bearing, stance, () => expect(lowest()).toBeGreaterThan(-159))
  })

  it('turns by quarters, on the spot, and comes back to the front by the shorter way', () => {
    const [bearing, stance] = [createBearing(), new Stance()]
    for (const [quarters, faces] of [[1, 1], [1, 2], [-1, 1], [2, 3], [undefined, 0]] as const) {
      bearing.turn(quarters)
      const place = until(bearing, stance)
      expect(bearing.faces()).toBe(faces)
      expect([Math.cos(place.yaw - (faces * Math.PI) / 2), place.x, place.z].map((x) => Math.round(x * 100) / 100 + 0)).toEqual([1, 0, 0])
    }
  })
})

describe('what it goes on with', () => {
  const does = (each: number) => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('addEventListener', () => {})
    vi.stubGlobal('removeEventListener', () => {})
    const acts = createActs(new THREE.Scene(), new THREE.Group())
    onAsked((next) => acts.ask(next))
    const go = (seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 30) acts.live(1 / 30)
    }
    return { go, tell: (...next: Act[]) => (acts.ask(next), go(each), [doingNow().stands, doingNow().faces, [...new Set(Object.values(doingNow().holds))].sort().join(' ')]) }
  }
  afterEach(() => {
    onAsked(null)
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('holds one thing with one part of it and another with another', () => {
    const { tell, go } = does(3)
    expect(tell('right', 'leftward')).toEqual(['stand', 'front', 'leftward right'])
    expect(tell('leftside')).toEqual(['stand', 'front', 'leftside leftward right'])
    expect(tell('lowerright')[2]).toBe('leftside leftward')
    expect(tell('hide')[2]).toBe('hide')
    expect(tell('cross')[2]).toBe('cross')
    // Half of that is nothing.
    expect(tell('left')[2]).toBe('left')
    go(30)
    expect(doingNow().holds).toEqual({})
  })

  it('is turned whichever way it is told to, and gets up for what is not done on the floor', () => {
    const { tell } = does(6)
    expect(tell('faceleft')).toEqual(['stand', 'left', ''])
    expect(tell('faceback')).toEqual(['stand', 'back', ''])
    expect(tell('faceright')).toEqual(['stand', 'left', ''])
    expect(tell('front')).toEqual(['stand', 'front', ''])
    expect(tell('lie', 'eyes')).toEqual(['lie', 'front', 'eyes'])
    expect(tell('open', 'floor', 'hands')).toEqual(['floor', 'front', 'hands'])
    expect(tell('squat')).toEqual(['stand', 'front', 'hands'])
    expect(tell('lie')[0]).toBe('lie')
    // Stopped, it lets go of all it holds; and stopped once more it stands as it did.
    tell()
    expect(tell()).toEqual(['stand', 'front', ''])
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
