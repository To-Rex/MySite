import * as THREE from 'three'
import { finite } from '@/lib/scroll'

/**
 * The arms of `/men`, which can be taken hold of and moved, and swing back when
 * they are let go. Here is where the joints are and how they turn; what goes
 * with them, the sleeves and the hands, asks `reached` in menMove.ts.
 */

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** While the arms hang (tools/portrait/wear/pose.py, and moved with the body by tools/portrait/arms/stance.py): collar bone, shoulder, elbow, wrist, knuckle and tip of the middle finger. */
const HANGING = [
  [v(2.296, -17.57, -0.987), v(18.547, -21.107, 0.113), v(22.815, -49.003, -1.38), v(24.597, -74.458, 5.239), v(24.372, -85.695, 7.037), v(20.854, -94.552, 8.314)],
  [v(-2.296, -17.57, -0.987), v(-18.547, -21.107, 0.113), v(-22.821, -49.036, -0.627), v(-24.574, -74.088, 7.389), v(-24.349, -85.325, 9.187), v(-20.831, -94.181, 10.464)],
] as const

/** What the shaders ask: the left arm first, then the right one. */
export const ARMS = {
  armsOut: { value: 0 },
  armStale: { value: 0 },
  armAt: { value: HANGING.flatMap((joints) => joints.slice(0, 4)) },
  armTurn: { value: Array.from({ length: 8 }, () => new THREE.Quaternion()) },
  armSpin: { value: Array.from({ length: 8 }, () => v()) },
  armRoll: { value: [new THREE.Quaternion(), new THREE.Quaternion()] },
  armTwist: { value: [new THREE.Quaternion(), new THREE.Quaternion()] },
  armGone: { value: [v(), v()] },
}

/** For whatever lies on the shoulders. */
export const SHRUG_GLSL = /* glsl */ `
  // Off, nothing below is reckoned, and what is at rest stays to the last bit where it was.
  uniform float armsOut;
  // The left arm's, then the right one's: collar bone, shoulder, elbow, wrist at rest; and how each has turned.
  uniform vec3 armAt[8];
  uniform vec4 armTurn[8];
  vec4 some(vec4 q, float w) { return normalize(vec4(q.xyz * w, 1.0 - w + q.w * w)); }
  vec3 spun(vec4 q, vec3 v) { vec3 t = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
  // How much a place goes with the collar bone (tools/portrait/wear/arms.py has the same).
  float girdle(vec3 p) {
    float x = abs(p.x);
    float clear = mix(1.0, smoothstep(7.5, 13.0, length(vec2(p.x, p.z + 2.5))), smoothstep(-20.0, -12.0, p.y));
    return (1.0 - smoothstep(5.0, 20.0, distance(vec3(x, p.y, p.z), armAt[1]))) * smoothstep(-40.0, -24.0, p.y) * smoothstep(0.0, 7.0, x) * clear;
  }
  // Where the collar bone has taken a place that goes with no arm: hair on the shoulder, the skin in an open collar.
  vec3 shrugged(vec3 p) {
    int k = p.x < 0.0 ? 4 : 0;
    return armAt[k] + spun(some(armTurn[k], girdle(p)), p - armAt[k]);
  }
`

/** For sleeves and hands (menMove.ts). */
export const ARMS_GLSL = /* glsl */ `
  ${SHRUG_GLSL}
  // How far along the arm a corner is, over 3, and how much of the room it sees with both arms away; how the first changes along the cloth.
  attribute vec2 arm;
  attribute vec3 slope;
  // The turns again, as an axis times its angle.
  uniform vec3 armSpin[8];
  // How the upper arm and the forearm are rolled about themselves, and how far elbow, wrist and knuckles are from where they hang.
  uniform vec4 armRoll[2], armTwist[2];
  uniform vec3 armGone[2];
  // How far the arm has gone, about, since the oldest of its shadows was drawn.
  uniform float armStale;
  // A share w of a turn about c, and the normal by how fast that share changes: g.
  void bend(inout vec3 p, inout vec3 n, vec3 c, vec4 q, vec3 spin, float w, vec3 g) {
    if (w <= 0.0) return;
    vec3 a = cross(spin, p - c);
    if (w < 1.0) n -= g * (dot(a, n) / max(0.25, 1.0 + dot(a, g)));
    vec4 r = some(q, w);
    p = c + spun(r, p - c);
    n = spun(r, n);
  }
  // Where a place at rest has gone with the arm, from the hand up.
  void reached(inout vec3 p, inout vec3 n) {
    if (armsOut <= 0.0) return;
    bool right = p.x < 0.0;
    int k = right ? 4 : 0;
    vec3 rest = p;
    float a = arm.x * 3.0;
    float upper = min(a, 1.0);
    bend(p, n, armAt[k + 3], armTurn[k + 3], armSpin[k + 3], clamp(a - 2.0, 0.0, 1.0), slope);
    // The hand turns with the forearm, which is wrung for it all along: nothing at the elbow, all of it at the wrist.
    vec3 fore = armAt[k + 3] - armAt[k + 2];
    vec4 twist = some(armTwist[right ? 1 : 0], smoothstep(0.05, 0.95, dot(rest - armAt[k + 2], fore) / dot(fore, fore)) * clamp(a - 1.0, 0.0, 1.0));
    p = armAt[k + 2] + spun(twist, p - armAt[k + 2]);
    n = spun(twist, n);
    bend(p, n, armAt[k + 2], armTurn[k + 2], armSpin[k + 2], clamp(a - 1.0, 0.0, 1.0), slope);
    // The roll is none at the shoulder and all of it at the elbow.
    vec3 bone = armAt[k + 2] - armAt[k + 1];
    vec4 roll = some(armRoll[right ? 1 : 0], smoothstep(0.0, 1.0, dot(rest - armAt[k + 1], bone) / dot(bone, bone)) * upper);
    p = armAt[k + 1] + spun(roll, p - armAt[k + 1]);
    n = spun(roll, n);
    bend(p, n, armAt[k + 1], armTurn[k + 1], armSpin[k + 1], upper, slope);
    float g = girdle(rest);
    vec3 e = vec3(0.05, 0.0, 0.0);
    vec3 along = g > 0.0 && g < 1.0 ? vec3(girdle(rest + e.xyy) - girdle(rest - e.xyy), girdle(rest + e.yxy) - girdle(rest - e.yxy), girdle(rest + e.yyx) - girdle(rest - e.yyx)) * 10.0 : vec3(0.0);
    bend(p, n, armAt[k], armTurn[k], armSpin[k], upper + g - upper * g, (upper < 1.0 ? slope * (1.0 - g) : vec3(0.0)) + along * (1.0 - upper));
    n = normalize(n);
  }
  // The light a place sees: what it saw with the arm hanging, or without it.
  float opened(float open, vec3 rest) {
    if (armsOut <= 0.0) return open;
    bool right = rest.x < 0.0;
    vec3 gone = armGone[right ? 1 : 0];
    float down = max(0.0, armAt[right ? 5 : 1].y - rest.y);
    float by = down < 25.1 ? gone.x * down / 25.1 : down < 50.5 ? mix(gone.x, gone.y, (down - 25.1) / 25.4) : mix(gone.y, gone.z, min(1.0, (down - 50.5) / 11.2));
    return mix(open, arm.y, smoothstep(0.0, 1.0, by / min(14.0, 3.0 + 0.44 * down)));
  }
  vec2 opened(vec2 open, vec3 rest) { return vec2(opened(open.x, rest), open.y); }
`

const { clamp, degToRad, lerp, radToDeg, smoothstep: ease } = THREE.MathUtils
const Y = v(0, 1, 0)
const Z = v(0, 0, 1)

interface Pose {
  /** All the upper arm has turned, with the collar bone and without. */
  arm: THREE.Quaternion
  /** How much more the elbow is bent than when the arm hangs. */
  bend: number
}

/**
 * What an arm does by itself, and not in somebody's hand (menPoses.ts). Told as the left one has it, and the right one
 * does the same turned over: `x` goes out to its own side.
 */
export interface Limb {
  /** Where the wrist is, in centimetres, and the way from there to the knuckles and out of the back of the hand. */
  at: THREE.Vector3
  way: THREE.Vector3
  back: THREE.Vector3
  /** How far the elbow is swung up and out from where it falls by itself, in radians. */
  swing: number
  /** From hanging, 0, to all of that, 1. */
  much: number
}

/** How the hands hang: the same two directions (`HANDWAY` and `PALM` in tools/portrait/arms/relaxed.py). */
const HAND = [
  [v(0.075, -0.98, 0.165), v(0.6, 0, 0.8)],
  [v(0.045, -0.98, 0.15), v(0.64, 0, 0.77)],
] as const

/** Two directions square to each other and the third to both, along the first. */
const frame = (along: THREE.Vector3, beside: THREE.Vector3) => new THREE.Matrix4().makeBasis(along, beside, along.clone().cross(beside))

/** Two directions as a turn; the second gives way where they are not square. */
const facing = (way: THREE.Vector3, back: THREE.Vector3) => {
  const along = way.clone().normalize()
  return frame(along, back.clone().addScaledVector(along, -back.dot(along)).normalize())
}

/** So far a wrist bends, in radians. */
const WRIST = 1.25

/** So near to the shoulder a wrist comes: the forearm lies on the upper arm then. */
const FOLDED = 42
/** And so far the elbow opens, by how far the arm is raised: a raised one stays bent. Degrees. */
const opens = (raised: number) => lerp(161, 95, ease(raised, 25, 80))
/** An elbow is at least so far from the middle, or it would be in the body. */
const BESIDE = 23

export class Arm {
  /** Every turn as the shader has it, and an axis times an angle, which is what swings. */
  private readonly pose: Pose = { arm: new THREE.Quaternion(), bend: 0 }
  private readonly at: readonly THREE.Vector3[]
  /** 1 for the left one, -1 for the right. */
  readonly k: 1 | -1
  private readonly upper: THREE.Vector3
  private readonly hinge: THREE.Vector3
  private readonly long: readonly [number, number]
  private readonly bent: number
  private readonly rest: THREE.Matrix4
  private readonly turn = v()
  private readonly speed = { turn: v(), bend: 0 }
  /** What only an arm that does something by itself has: how the forearm is wrung, and how the hand is bent on it. */
  private readonly twist = new THREE.Quaternion()
  private readonly hand = new THREE.Quaternion()
  private readonly fore: THREE.Vector3
  private readonly palm: THREE.Matrix4

  constructor(private readonly side: 0 | 1) {
    this.at = HANGING[side]
    this.k = side ? -1 : 1
    const [, shoulder, elbow, wrist] = this.at as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
    this.upper = elbow.clone().sub(shoulder)
    const fore = wrist.clone().sub(elbow)
    this.long = [this.upper.length(), fore.length()]
    this.upper.normalize()
    fore.normalize()
    this.hinge = this.upper.clone().cross(fore).normalize()
    this.bent = Math.acos(this.upper.dot(fore))
    this.rest = frame(this.upper, this.hinge).transpose()
    this.fore = fore
    this.palm = facing(this.own(HAND[side][0]), this.own(HAND[side][1])).transpose()
  }

  /** What is told as the left arm has it, for this one. */
  private own = (it: THREE.Vector3) => it.clone().setX(it.x * this.k)

  /** The collar bone goes a fifth of the way that the arm is lifted, and a little to the front with it. */
  private girdle({ arm }: Pose): THREE.Quaternion {
    const down = this.upper.clone().applyQuaternion(arm)
    const lifted = Math.acos(clamp(-down.y, -1, 1))
    return new THREE.Quaternion().setFromAxisAngle(Z, this.k * 0.2 * Math.max(0, lifted - degToRad(12))).multiply(new THREE.Quaternion().setFromAxisAngle(Y, -this.k * degToRad(8) * clamp(down.z, 0, 1)))
  }

  /** Where the joints are: shoulder, elbow, wrist, knuckle, tip. */
  joints(pose: Pose = this.pose): [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] {
    const [collar, shoulder, elbow, ...rest] = this.at as [THREE.Vector3, THREE.Vector3, THREE.Vector3, ...THREE.Vector3[]]
    const from = shoulder.clone().sub(collar).applyQuaternion(this.girdle(pose)).add(collar)
    const flex = new THREE.Quaternion().setFromAxisAngle(this.hinge, pose.bend)
    const there = elbow.clone().sub(shoulder).applyQuaternion(pose.arm).add(from)
    const wrist = rest[0]!
    const bent = (p: THREE.Vector3) => p.clone().sub(wrist).applyQuaternion(this.hand).add(wrist).sub(elbow).applyQuaternion(this.twist)
    return [from, there, ...rest.map((p) => bent(p).applyQuaternion(flex).applyQuaternion(pose.arm).add(there))] as ReturnType<Arm['joints']>
  }

  private span(angle: number) {
    const [a, b] = this.long
    return Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(degToRad(angle)))
  }

  /**
   * The nearest place to that where a wrist may be, the shoulder being there: beside the body, or before it and then
   * off it by `front`, over the belt and under the chin. And an arm that is raised is bent, however far it is drawn.
   */
  private allowed(asked: THREE.Vector3, shoulder: THREE.Vector3, front: number): THREE.Vector3 {
    const x = clamp(asked.x * this.k, lerp(9, -3, ease(asked.y, -56, -40)), 54)
    const before = 1 - ease(x, 12, 27)
    // One that comes up is before the shoulder: behind it the elbow could be on either side, and would leap from one to the other.
    const back = lerp(-8, 2, ease(asked.y, -65, -40))
    const to = v(x * this.k, clamp(asked.y, lerp(-78, -50, before), lerp(-15, -33, before)), clamp(asked.z, lerp(back, front, before), Math.max(36, front))).sub(shoulder)
    const far = to.length() || 1
    const raised = radToDeg(Math.acos(clamp(-to.y / far, -1, 1)))
    return to.multiplyScalar(clamp(far, this.span(FOLDED), this.span(opens(raised))) / far).add(shoulder)
  }

  /** As far as an arm goes, and no nearer than it folds. */
  private within(asked: THREE.Vector3, shoulder: THREE.Vector3): THREE.Vector3 {
    const to = asked.clone().sub(shoulder)
    const far = to.length() || 1
    return to.multiplyScalar(clamp(far, this.span(FOLDED), this.span(176)) / far).add(shoulder)
  }

  /** The circle an elbow can be on between the two, and where on it it falls by itself: `out`, as far as `r` from `middle`. */
  private round(shoulder: THREE.Vector3, wrist: THREE.Vector3) {
    const { k } = this
    const [a, b] = this.long
    const [, shoulder0, elbow0, wrist0] = this.at as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
    const along = wrist.clone().sub(shoulder)
    const far = along.length()
    along.divideScalar(far)
    const along0 = wrist0.clone().sub(shoulder0).normalize()
    const out = elbow0.clone().sub(shoulder0)
    out.addScaledVector(along0, -out.dot(along0)).normalize()
    out.lerp(v(0.62 * k, -0.7, -0.35), ease(radToDeg(Math.acos(clamp(-along.y, -1, 1))), 12, 60))
    out.addScaledVector(along, -out.dot(along)).normalize()
    const share = clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1)
    const r = a * Math.sqrt(1 - share * share)
    const aside = along.clone().cross(out)
    return { middle: shoulder.clone().addScaledVector(along, a * share), out, aside, r }
  }

  /** How far the elbow has to be swung to be nearest to there, with the wrist where it is asked to be: for poses that are told by both. */
  swing(at: THREE.Vector3, elbow: THREE.Vector3): number {
    let swing = 0
    for (let round = 0; round < 4; round++) {
      const [shoulder, , wrist] = this.joints(this.solve(at, 0, swing || 1e-6))
      const { middle, out, aside } = this.round(shoulder, wrist)
      const to = elbow.clone().sub(middle)
      swing = Math.atan2(to.dot(aside) * this.k, to.dot(out))
    }
    return swing
  }

  /** The elbow between the two: from where it hangs, out and behind as the hand comes up, and beside the body and not in it. */
  private elbow(shoulder: THREE.Vector3, wrist: THREE.Vector3, swung = 0): THREE.Vector3 {
    const { k } = this
    const { middle, out, aside, r } = this.round(shoulder, wrist)
    if (swung) return middle.addScaledVector(out, r * Math.cos(swung)).addScaledVector(aside, r * Math.sin(swung) * k)
    // Swung about the line from the shoulder to the wrist until it is beside the body.
    const [x, y, need] = [r * out.x * k, r * aside.x * k, BESIDE - middle.x * k]
    let swing = 0
    if (x < need) {
      const most = Math.hypot(x, y)
      const top = Math.atan2(y, x)
      const off = need < most ? Math.acos(need / most) : 0
      swing = Math.abs(top - off) < Math.abs(top + off) ? top - off : top + off
    }
    return middle.addScaledVector(out, r * Math.cos(swing)).addScaledVector(aside, r * Math.sin(swing))
  }

  /** Does what it is told to, by itself. */
  act({ at, way, back, swing, much }: Limb): void {
    const { arm, bend } = this.solve(this.own(at), 0, swing || 1e-6)
    const held = arm.clone().multiply(new THREE.Quaternion().setFromAxisAngle(this.hinge, bend))
    const turn = held.invert().multiply(new THREE.Quaternion().setFromRotationMatrix(facing(this.own(way), this.own(back)).multiply(this.palm)))
    // What of it is about the forearm is the forearm's; the rest is the wrist's, as far as one goes.
    const about = turn.x * this.fore.x + turn.y * this.fore.y + turn.z * this.fore.z
    const twist = new THREE.Quaternion(this.fore.x * about, this.fore.y * about, this.fore.z * about, turn.w || 1e-9).normalize()
    if (twist.w < 0) twist.set(-twist.x, -twist.y, -twist.z, -twist.w)
    const hand = twist.clone().invert().multiply(turn)
    const angle = 2 * Math.acos(clamp(Math.abs(hand.w), 0, 1))
    if (angle > WRIST) hand.slerp(new THREE.Quaternion(), 1 - WRIST / angle)
    if (![arm, twist, hand].every((q) => Number.isFinite(q.x + q.y + q.z + q.w)) || !Number.isFinite(bend)) return
    const none = new THREE.Quaternion()
    this.pose.arm.slerpQuaternions(none, arm, much)
    this.pose.bend = bend * much
    this.twist.slerpQuaternions(none, twist, much)
    this.hand.slerpQuaternions(none, hand, much)
    // Let go of, it swings back from here.
    spin(this.pose.arm.clone(), this.turn)
    this.speed.turn.setScalar(0)
    this.speed.bend = 0
  }

  /** How the arm is turned with its wrist there, or as near to it as one may be. */
  solve(asked: THREE.Vector3, front: number, swung?: number): Pose {
    const [collar, shoulder] = this.at as [THREE.Vector3, THREE.Vector3]
    const pose: Pose = { arm: new THREE.Quaternion(), bend: 0 }
    // Where the shoulder is depends on how the arm is lifted, and that on where the shoulder is.
    let from = shoulder
    for (let round = 0; round < 3; round++) {
      const wrist = swung === undefined ? this.allowed(asked, from, front) : this.within(asked, from)
      const elbow = this.elbow(from, wrist, swung)
      const upper = elbow.clone().sub(from).normalize()
      const fore = wrist.sub(elbow).normalize()
      pose.bend = Math.acos(clamp(upper.dot(fore), -1, 1)) - this.bent
      pose.arm.setFromRotationMatrix(frame(upper, upper.clone().cross(fore).normalize()).multiply(this.rest))
      from = shoulder.clone().sub(collar).applyQuaternion(this.girdle(pose)).add(collar)
    }
    return pose
  }

  /** One step in time. `to` is where the wrist is asked to be, or null when nobody has hold of it. Says whether it does anything but hang. */
  live(time: number, to: THREE.Vector3 | null, front: number, still = false): boolean {
    // The hand is let go too.
    const loose = still ? 0 : Math.exp(-9 * time)
    for (const turn of [this.twist, this.hand]) turn.slerp(new THREE.Quaternion(), 1 - loose)
    if (to) {
      const next = this.solve(to, front)
      const much = still ? 1 : 1 - Math.exp(-16 * time)
      const turn = spin(next.arm, v()).sub(this.turn).multiplyScalar(much)
      const bend = (next.bend - this.pose.bend) * much
      if (time > 0) {
        // What it has on it when it is let go.
        this.speed.turn.copy(turn).divideScalar(time).clampLength(0, 6)
        this.speed.bend = clamp(bend / time, -6, 6)
      }
      this.turn.add(turn)
      this.pose.bend += finite(bend, 0)
      this.stand()
      return true
    }
    const off = this.turn.lengthSq() + this.pose.bend ** 2
    if (still || off + this.speed.turn.lengthSq() + this.speed.bend ** 2 < 1e-6) {
      if (!off) return false
      this.turn.setScalar(0)
      this.speed.turn.setScalar(0)
      this.speed.bend = this.pose.bend = 0
      this.pose.arm.identity()
      return true
    }
    const steps = Math.max(1, Math.ceil(time * 120))
    const dt = time / steps
    for (let i = 0; i < steps; i++) {
      // As a rod swings that is as long as the arm, and one as long as the forearm with the hand.
      this.speed.turn.addScaledVector(this.turn, -(SWING.arm ** 2) * dt).multiplyScalar(Math.exp(-2 * SWING.damping * SWING.arm * dt))
      this.speed.bend = (this.speed.bend - SWING.fore ** 2 * this.pose.bend * dt) * Math.exp(-2 * SWING.damping * SWING.fore * dt)
      const out = this.k * this.turn.z
      this.turn.addScaledVector(this.speed.turn, dt)
      this.pose.bend += this.speed.bend * dt
      // The side of the body stops it, and the elbow goes no farther open than it hangs.
      if (out >= 0 && this.k * this.turn.z < 0) {
        this.turn.z = 0
        this.speed.turn.z *= -0.2
      }
      if (this.pose.bend < 0) {
        this.pose.bend = 0
        this.speed.bend *= -0.2
      }
    }
    this.stand()
    return true
  }

  private stand(): void {
    if (!Number.isFinite(this.turn.lengthSq())) this.turn.setScalar(0)
    const angle = this.turn.length()
    this.pose.arm.setFromAxisAngle(angle > 1e-6 ? this.turn.clone().divideScalar(angle) : Z, angle)
  }

  /** Tells the shaders. */
  write(): void {
    const at = this.side * 4
    const girdle = this.girdle(this.pose)
    const shoulder = girdle.clone().invert().multiply(this.pose.arm)
    // A turn is a roll about the arm itself and then where the arm points: the roll comes on along it, or the shoulder would be wrung.
    const twist = shoulder.x * this.upper.x + shoulder.y * this.upper.y + shoulder.z * this.upper.z
    const roll = ARMS.armRoll.value[this.side]!.set(this.upper.x * twist, this.upper.y * twist, this.upper.z * twist, shoulder.w || 1e-9).normalize()
    if (roll.w < 0) roll.set(-roll.x, -roll.y, -roll.z, -roll.w)
    const turns = [girdle, shoulder.multiply(roll.clone().invert()), new THREE.Quaternion().setFromAxisAngle(this.hinge, this.pose.bend), this.hand.clone()]
    ARMS.armTwist.value[this.side]!.copy(this.twist)
    turns.forEach((turn, i) => {
      if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w)
      ARMS.armTurn.value[at + i]!.copy(turn)
      spin(turn, ARMS.armSpin.value[at + i]!)
    })
    const [, elbow, wrist, knuckle] = this.joints()
    ARMS.armGone.value[this.side]!.set(elbow.distanceTo(this.at[2]!), wrist.distanceTo(this.at[3]!), knuckle.distanceTo(this.at[4]!))
  }

  /** How far along a line the forearm or the hand is met, taken for `least` thick at least: a finger is no arrow. Or Infinity. */
  met(ray: THREE.Ray, least: number): number {
    const [shoulder, elbow, wrist, , tip] = this.joints()
    let best = Infinity
    const on = v()
    for (const [from, to, thick] of [[shoulder.lerp(elbow, 0.6), elbow, 6.5], [elbow, wrist, 5.5], [wrist, tip, 5]] as const) {
      if (ray.distanceSqToSegment(from, to, on) < Math.max(thick, least) ** 2) best = Math.min(best, on.distanceTo(ray.origin))
    }
    return best
  }

  /** Where the wrist goes for a line of sight that has hold of the arm: it is taken by wherever it was met, and after a hand's breadth by the palm. */
  asked(ray: THREE.Ray, hold: Hold): THREE.Vector3 {
    const facing = hold.at.clone().sub(ray.origin).setY(0).normalize()
    const flat = Math.max(0.2, ray.direction.dot(facing))
    const end = hold.at.clone().sub(ray.origin).dot(facing) / flat
    const to = ray.at(end, v())
    // A hand that comes up comes forward too, by as much as it has come up.
    ray.at(end - (14 * Math.max(0, ease(to.y, -65, -25) - ease(hold.at.y, -65, -25))) / flat, to)
    const [, , wrist, knuckle] = this.joints()
    const palm = wrist.sub(knuckle).multiplyScalar(0.7)
    return to.add(palm.lerp(hold.wrist, 1 - ease(to.distanceTo(hold.at), 0, 25)))
  }
}

/** Where it was taken, and from there to the wrist. */
export interface Hold {
  at: THREE.Vector3
  wrist: THREE.Vector3
}

/** 1.4 seconds there and back for all of the arm, 1.1 for the forearm: 2π√(2L/3g) for rods of 73 and 47 cm. */
const SWING = { arm: (2 * Math.PI) / 1.4, fore: (2 * Math.PI) / 1.1, damping: 0.4 }

/** A turn as an axis times its angle. */
function spin(turn: THREE.Quaternion, into: THREE.Vector3): THREE.Vector3 {
  const s = turn.w < 0 ? -1 : 1
  into.set(turn.x * s, turn.y * s, turn.z * s)
  const size = into.length()
  return size < 1e-9 ? into.setScalar(0) : into.multiplyScalar((2 * Math.atan2(size, turn.w * s)) / size)
}

/** How far along the arm a corner is, over 3, and how much of the room it sees with the arms away: written as so many 64ths more than with them hanging. */
export function armOf(open: Uint16Array, every: number, away: Uint16Array, arm: Uint16Array): Uint16Array<ArrayBuffer> {
  const out = new Uint16Array(away.length * 2)
  for (let i = 0; i < away.length; i++) {
    out[i * 2] = arm[i]!
    out[i * 2 + 1] = open[i * every]! + (away[i]! << 10)
  }
  return out
}

/** How the first of those changes along the cloth, per centimetre, for the normals. Corners in one place are one: a seam in the picture is none in the cloth. */
export function slopeOf(place: Uint16Array, index: Uint16Array, arm: Uint16Array, span: number): Float32Array<ArrayBuffer> {
  const count = arm.length
  const first = new Map<number, number>()
  const one = new Uint16Array(count)
  for (let i = 0; i < count; i++) {
    const key = place[i * 3]! + place[i * 3 + 1]! * 65536 + place[i * 3 + 2]! * 4294967296
    const at = first.get(key)
    if (at === undefined) first.set(key, i)
    one[i] = at ?? i
  }
  const cm = span / 65535
  const sum = new Float32Array(count * 3)
  const area = new Float32Array(count)
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t]!, index[t + 1]!, index[t + 2]!]
    if (!arm[a] && !arm[b] && !arm[c]) continue
    const e = [0, 1, 2].map((k) => (place[b * 3 + k]! - place[a * 3 + k]!) * cm)
    const f = [0, 1, 2].map((k) => (place[c * 3 + k]! - place[a * 3 + k]!) * cm)
    const n = [e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!]
    const twice = Math.hypot(n[0]!, n[1]!, n[2]!)
    if (twice < 1e-5) continue
    const [u, w] = [((arm[b]! - arm[a]!) * 3) / 65535, ((arm[c]! - arm[a]!) * 3) / 65535]
    // The slope of the triangle times its area, given to each of its corners.
    const g = [0, 1, 2].map((k) => {
      const [p, q] = [(k + 1) % 3, (k + 2) % 3]
      return (w * (n[p]! * e[q]! - n[q]! * e[p]!) - u * (n[p]! * f[q]! - n[q]! * f[p]!)) / twice
    })
    for (const corner of [one[a]!, one[b]!, one[c]!]) {
      for (let k = 0; k < 3; k++) sum[corner * 3 + k]! += g[k]!
      area[corner]! += twice
    }
  }
  const out = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = sum[one[i]! * 3 + k]! / (area[one[i]!]! || 1)
  return out
}
