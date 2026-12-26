import * as THREE from 'three'
import type { Turn } from '@/lib/look'
import type { MenChoice } from '@/lib/men'
import { places, type Skull } from './menShape'

/**
 * What can be taken off the head of `/men`: how it sits there when somebody
 * moves it, how it comes off, and how it flies, falls and comes to lie.
 */

const { clamp, degToRad, lerp, radToDeg } = THREE.MathUtils
const vector = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = vector(0, 1, 0)

export type Off = 'headwear' | 'glasses' | 'mask'

/** So near to each other are the corners of a thing that are kept: a hand does not need more. */
const APART = 0.4

/** Something that is worn. On the head all of this is in the head's own space, which nods; off it, in the world's. */
export abstract class Thing {
  /** Where its middle is, and how it has turned since it sat as it should. */
  readonly at = vector()
  readonly turn = new THREE.Quaternion()
  /** Where its middle is as it should sit, and its corners then: three numbers to each. */
  readonly home = vector()
  readonly corners: Float32Array
  /** How it is to be turned on the head, and how far it is still from where it sits then. */
  protected readonly aim = new THREE.Quaternion()
  protected readonly gap = vector()
  protected held = false
  /** How it is turned when it is let be: as it was made to sit, or as the owner of the portrait has it. */
  private readonly rest = new THREE.Quaternion()
  /** Where somebody took hold of it, and what `aim` was then. */
  protected readonly point = vector()
  private readonly was = new THREE.Quaternion()
  private presses = 0

  constructor(
    readonly object: THREE.Object3D,
    /** What the button for it does, one after another: how it is turned. */
    private readonly poses: readonly THREE.Quaternion[] = [],
  ) {
    const kept = new Set<number>()
    const corners: number[] = []
    const box = new THREE.Box3()
    places(object, (p) => {
      const cell = ((Math.round(p.x / APART) + 500) * 1024 + Math.round(p.y / APART) + 500) * 1024 + Math.round(p.z / APART) + 500
      if (kept.has(cell)) return
      kept.add(cell)
      corners.push(p.x, p.y, p.z)
      box.expandByPoint(p)
    })
    this.corners = Float32Array.from(corners)
    box.getCenter(this.home)
    this.at.copy(this.home)
    object.matrixAutoUpdate = false
  }

  /** Where its middle is when it sits there turned as it is. */
  protected abstract seat(into: THREE.Vector3): THREE.Vector3
  /** The hand is on that line: it goes along as far as it can. Says whether it has come off. `pixel`: how much of the world one is there. */
  abstract pull(ray: THREE.Ray, pixel: number): boolean

  /** Has it seen where it is. */
  put() {
    const { object, at, turn, home } = this
    // One number that is none, and nothing is drawn.
    if (!Number.isFinite(at.x + at.y + at.z + turn.x + turn.y + turn.z + turn.w)) return
    object.matrix.makeRotationFromQuaternion(turn).setPosition(vector().copy(home).applyQuaternion(turn).negate().add(at))
    object.matrixWorldNeedsUpdate = true
  }

  protected sit() {
    this.seat(this.at).add(this.gap)
    this.put()
  }

  /** Taken hold of there. */
  grab(point: THREE.Vector3) {
    this.held = true
    this.point.copy(point)
    this.was.copy(this.aim)
  }

  /** Let go on the head. */
  let() {
    this.held = false
  }

  /** It never was taken hold of. */
  undo() {
    this.held = false
    this.aim.copy(this.was)
  }

  /** From wherever it is, on to the head. */
  on() {
    this.held = false
    this.straight()
    this.gap.copy(this.at).sub(this.seat(vector()))
  }

  /** The next way to wear it. */
  next() {
    if (this.poses.length) this.aim.copy(this.poses[this.presses++ % this.poses.length]!)
  }

  /** As it sits when it is let be. */
  straight() {
    this.presses = 0
    this.aim.copy(this.rest)
  }

  get rests() {
    return this.aim.angleTo(this.rest) < 0.01
  }

  /** How it is turned from how it was made to sit; nothing, if it is not. */
  get sits(): Turn | undefined {
    const { x, y, z, w } = this.aim
    return Math.abs(w) > 0.99999 ? undefined : [x, y, z, w]
  }

  /** The owner has it like that: from now on, or since before anybody saw it. */
  stays(as?: Turn) {
    if (as) {
      this.turn.copy(this.aim.fromArray(as).normalize())
      this.sit()
    }
    this.rest.copy(this.aim)
  }

  /** One frame on the head. Says whether it moves. */
  live(time: number): boolean {
    const { turn, aim, gap } = this
    if (this.held || (turn.equals(aim) && gap.lengthSq() === 0)) return false
    const much = 1 - Math.exp(-13 * time)
    turn.slerp(aim, much)
    if (turn.angleTo(aim) < 0.003) turn.copy(aim)
    gap.multiplyScalar(1 - much)
    if (gap.lengthSq() < 1e-4) gap.setScalar(0)
    this.sit()
    return true
  }

  /** All of it moved on by that: what the head did to it, when it no longer goes along; or the reverse. */
  carried(by: THREE.Matrix4) {
    this.at.applyMatrix4(by)
    this.turn.premultiply(new THREE.Quaternion().setFromRotationMatrix(by)).normalize()
  }

  /** How far along a line it is met, if that passes so near to it; or Infinity. */
  met(ray: THREE.Ray, wide: number): number {
    const { corners, at, turn, home } = this
    const back = turn.clone().invert()
    const from = ray.origin.clone().sub(at).applyQuaternion(back).add(home)
    const way = ray.direction.clone().applyQuaternion(back)
    let best = Infinity
    for (let i = 0; i < corners.length; i += 3) {
      const [x, y, z] = [corners[i]! - from.x, corners[i + 1]! - from.y, corners[i + 2]! - from.z]
      const t = x * way.x + y * way.y + z * way.z
      if (t < best && x * x + y * y + z * z - t * t < wide * wide) best = t
    }
    return best
  }
}

/** How far the hand is ahead of what it holds, square to the line of sight. */
const ahead = (ray: THREE.Ray, held: THREE.Vector3) => ray.closestPointToPoint(held, vector()).sub(held)

/** The ball a hat turns on: fitted to the skull above the edges of them all. */
const BALL = vector(-0.08, 5.46, 1.19)
/** So near to the skin a hat may come, unless it is nearer as it sits. */
const CLEAR = 0.45
/** How far back, forward and aside one goes: degrees. */
export type Limits = readonly [back: number, forward: number, aside: number]
const [LOW, SOFT, BRIM]: Limits[] = [[24, 14, 16], [22, 24, 12], [20, 16, 14]]
export const LIMITS: Record<Exclude<MenChoice['headwear'], 'none'>, Limits> = {
  doppi: LOW!,
  gold: LOW!,
  iroqi: LOW!,
  karakul: LOW!,
  telpak: [18, 10, 12],
  chugurma: [18, 12, 12],
  ushanka: [18, 14, 10],
  beanie: SOFT!,
  bobble: SOFT!,
  santa: [16, 16, 12],
  cap: [22, 16, 16],
  capback: [22, 16, 16],
  flat: [20, 14, 14],
  beret: [18, 14, 18],
  bucket: [20, 18, 14],
  hat: BRIM!,
  panama: BRIM!,
  bowler: BRIM!,
  cowboy: BRIM!,
  headband: [12, 16, 10],
  headphones: [26, 22, 4],
  helmet: [16, 14, 12],
  toque: [16, 12, 12],
}

/** Past the limit it gives less and less, and never more than four degrees. */
const give = (v: number, least: number, most: number) => {
  const over = v < least ? v - least : v > most ? v - most : 0
  return clamp(v, least, most) + (4 * over) / (8 + Math.abs(over))
}
/** Leaning so far forward, and so far to the person's right: degrees. */
export function lean(pitch: number, roll: number): THREE.Quaternion {
  const [a, b] = [degToRad(pitch), degToRad(roll)]
  return new THREE.Quaternion().setFromUnitVectors(UP, vector(-Math.sin(b), Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a)))
}
/** How far it leans: a turn is one about the hat's own upright, which is free, and then this. */
export function leans(turn: THREE.Quaternion): { pitch: number; roll: number } {
  const up = UP.clone().applyQuaternion(turn)
  return { pitch: radToDeg(Math.atan2(up.z, up.y)), roll: radToDeg(Math.asin(clamp(-up.x, -1, 1))) }
}
function within(turn: THREE.Quaternion, [back, forward, aside]: Limits, firm: boolean): THREE.Quaternion {
  const { pitch, roll } = leans(turn)
  const hold = firm ? clamp : give
  return lean(hold(pitch, -back, forward), hold(roll, -aside, aside)).multiply(lean(pitch, roll).invert().multiply(turn))
}

export class Hat extends Thing {
  private readonly few: THREE.Vector3[] = []
  private readonly clear: number
  private readonly arm = vector()
  private readonly from = new THREE.Quaternion()

  constructor(
    object: THREE.Object3D,
    private readonly skull: Skull,
    private readonly limits: Limits,
  ) {
    const [back, forward, aside] = limits
    super(object, [lean(0.8 * forward, 0), lean(-0.8 * back, 0), lean(-0.2 * back, 0.85 * aside), new THREE.Quaternion()])
    for (let i = 0; i < this.corners.length; i += 3) {
      const p = vector().fromArray(this.corners, i)
      if (skull.high(p) < 3.2) this.few.push(p)
    }
    this.clear = this.few.reduce((least, p) => Math.min(least, skull.high(p)), CLEAR)
  }

  /** On the ball, and as high up as keeps it off the skin. */
  protected seat(into: THREE.Vector3) {
    const { turn, few, skull, home, clear } = this
    let least = clear
    const p = vector()
    for (const corner of few) least = Math.min(least, skull.high(p.copy(corner).sub(BALL).applyQuaternion(turn).add(BALL)))
    into.copy(home).sub(BALL).applyQuaternion(turn).add(BALL)
    into.y += clear - least
    return into
  }

  override grab(point: THREE.Vector3) {
    super.grab(point)
    this.arm.copy(point).sub(BALL)
    this.from.copy(this.turn)
    // It says that somebody has it.
    this.gap.set(0, 0.3, 0)
    this.sit()
  }

  pull(ray: THREE.Ray, pixel: number) {
    const { arm, from, turn, limits } = this
    const origin = ray.origin.clone().sub(BALL)
    const along = origin.dot(ray.direction)
    const under = along * along - origin.lengthSq() + arm.lengthSq()
    // Where the line meets the ball on which the held place goes round, or passes nearest to it.
    const to = ray.direction.clone().multiplyScalar(-along - Math.sqrt(Math.max(0, under))).add(origin).normalize()
    turn.copy(within(new THREE.Quaternion().setFromUnitVectors(arm.clone().normalize(), to).multiply(from), limits, false)).normalize()
    this.sit()
    const off = ahead(ray, arm.clone().applyQuaternion(from.clone().invert().premultiply(turn)).add(BALL))
    const far = off.length()
    // Lifted it is off sooner than drawn aside, and than pulled down over the face.
    const up = off.y / (far || 1)
    return far > Math.max(up > 0 ? lerp(4, 2, up) : lerp(4, 7, -up), 18 * pixel)
  }

  override let() {
    super.let()
    this.aim.copy(within(this.turn, this.limits, true)).normalize()
  }
}

/** Where glasses hang on the ears, and how far down the nose they go: degrees about that. */
const EARS = vector(0, 4.15, -0.7)
const DOWN = 8
/** So much farther forward for each of them the nose has the glasses. */
const FORWARD = 0.2
const nosed = (degrees: number) => new THREE.Quaternion(Math.sin(degToRad(degrees) / 2), 0, 0, Math.cos(degToRad(degrees) / 2))

export class Specs extends Thing {
  private from = 0

  constructor(object: THREE.Object3D) {
    super(object, [nosed(DOWN), new THREE.Quaternion()])
  }

  private get down() {
    return radToDeg(2 * Math.atan2(this.turn.x, this.turn.w))
  }

  protected seat(into: THREE.Vector3) {
    into.copy(this.home).sub(EARS).applyQuaternion(this.turn).add(EARS)
    into.z += FORWARD * this.down
    return into
  }

  override grab(point: THREE.Vector3) {
    super.grab(point)
    this.from = this.down
  }

  pull(ray: THREE.Ray) {
    const { point, from } = this
    const off = ahead(ray, point)
    const down = clamp(from - radToDeg(off.y / Math.max(6, point.z - EARS.z)), 0, DOWN)
    this.turn.copy(nosed(down))
    this.aim.copy(this.turn)
    this.sit()
    off.y += degToRad(down - from) * Math.max(6, point.z - EARS.z)
    return off.length() > 2.5
  }
}

export class Cloth extends Thing {
  protected seat(into: THREE.Vector3) {
    return into.copy(this.home)
  }

  pull(ray: THREE.Ray) {
    const off = ahead(ray, this.point)
    // The loops round the ears give a little.
    this.gap.copy(off).multiplyScalar(0.3).clampLength(0, 1)
    this.gap.z += 0.3 * this.gap.length()
    this.sit()
    return off.length() > 3
  }
}

const GRAVITY = 981
/** What the air takes of it: of felt or cloth as light as this. */
const AIR = 0.0016
const FAST = 900

/** Something in the air, and then on the floor. */
export class Fall {
  lies = false
  private readonly speed = vector()
  private readonly spin = vector()
  /** From its middle to its farthest corners each way: what it can stand on. */
  private readonly feet: THREE.Vector3[] = []
  private readonly wide: number
  private bounces = 0
  private resting = 0

  /** `arm`: from its middle to where it was held. */
  constructor(
    readonly thing: Thing,
    speed: THREE.Vector3,
    arm = vector(),
  ) {
    this.speed.copy(speed).clampLength(0, FAST)
    if (arm.lengthSq() > 1) this.spin.crossVectors(this.speed, arm).multiplyScalar(0.5 / arm.lengthSq()).clampLength(0, 12)
    const { corners, home } = thing
    const p = vector()
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          const way = vector(x, y, z)
          const best = vector()
          for (let i = 0; i < corners.length; i += 3) if (p.fromArray(corners, i).sub(home).dot(way) > best.dot(way)) best.copy(p)
          this.feet.push(best)
        }
      }
    }
    this.wide = Math.max(...this.feet.map((p) => Math.hypot(p.x, p.z)))
  }

  /** So much later. Says whether it moves. */
  live(time: number, floor: number): boolean {
    if (this.lies) return false
    const { thing, speed, spin, feet } = this
    const { at, turn } = thing
    const by = new THREE.Quaternion()
    const p = vector()
    for (let left = time; left > 1e-6 && !this.lies; ) {
      const step = Math.min(left, 1 / 120)
      left -= step
      speed.multiplyScalar(1 / (1 + AIR * speed.length() * step))
      speed.y -= GRAVITY * step
      at.addScaledVector(speed, step)
      this.besides()
      const turns = spin.length()
      if (turns > 1e-4) turn.premultiply(by.setFromAxisAngle(p.copy(spin).divideScalar(turns), turns * step)).normalize()
      spin.multiplyScalar(Math.exp(-0.7 * step))
      if (this.bounces >= 2) {
        // It has nothing left: over on to whichever side of it is nearer, brim down or crown down.
        const up = UP.clone().applyQuaternion(turn)
        turn.premultiply(by.identity().slerp(new THREE.Quaternion().setFromUnitVectors(up, vector(0, up.y >= 0 ? 1 : -1, 0)), 1 - Math.exp(-9 * step)))
        this.resting += step
      }
      let low = Infinity
      for (const foot of feet) low = Math.min(low, p.copy(foot).applyQuaternion(turn).y)
      const under = floor - at.y - low
      if (under > 0) {
        at.y += under
        if (speed.y < -60 && this.bounces < 2) {
          speed.multiply(vector(0.55, -0.28, 0.55))
          spin.multiplyScalar(0.5)
          this.bounces++
        } else {
          speed.multiplyScalar(Math.exp(-9 * step)).setY(0)
          spin.multiplyScalar(Math.exp(-14 * step))
          this.bounces = 2
        }
      }
      this.lies = this.resting > 0.7
    }
    thing.put()
    return true
  }

  /** The person is in the way of what falls past them: a ball for the head, and from the shoulders down an oval. */
  private besides() {
    const { speed } = this
    const { at } = this.thing
    const r = 0.62 * this.wide
    const push = (way: THREE.Vector3, deep: number) => {
      at.addScaledVector(way, deep)
      const into = speed.dot(way)
      if (into < 0) speed.addScaledVector(way, -1.25 * into)
    }
    if (at.y > -14) {
      const way = vector(at.x, at.y - 3, at.z)
      const far = way.length()
      if (far < 10.5 + r) push(far ? way.divideScalar(far) : vector(0, 0, 1), 10.5 + r - far)
      return
    }
    const [a, b] = [27 + r, 14 + r]
    const share = Math.hypot(at.x / a, at.z / b)
    // A little at a time: it is seen to slide off, and not to jump.
    if (share < 1) push(vector(at.x / a / a, 0, (at.z || 0.01) / b / b).normalize(), Math.min(1.2, (1 - share) * b))
  }
}
