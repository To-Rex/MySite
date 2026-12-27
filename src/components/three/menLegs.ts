import * as THREE from 'three'
import { finite } from '@/lib/scroll'

/**
 * What the person of `/men` stands on. The chest is what everything else is told
 * from, hair, hats and sleeves, so it stays where it is: the hips and the legs
 * are bent under it here, and that all of the person has gone somewhere is the
 * room's to show (menRoom.ts).
 */

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** Measured on the trousers and shoes there are: the small of the back, and of the left leg hip, knee and ankle. */
export const WAIST_AT = v(0, -56, -2)
const LEG = [v(9.2, -72.5, -1.8), v(13.4, -114.5, -4.3), v(15, -153.5, -6)] as const
/** Where the soles are under the thinnest shoes. */
const SOLE = -162.1

/** What the shaders ask: hip, knee and ankle of the left leg, then of the right one. */
export const LEGS = {
  legsOut: { value: 0 },
  legAt: { value: [...LEG.map((p) => p.clone()), ...LEG.map((p) => p.clone().setX(-p.x))] },
  legTurn: { value: Array.from({ length: 6 }, () => new THREE.Quaternion()) },
  legSpin: { value: Array.from({ length: 6 }, () => v()) },
  hipsTurn: { value: new THREE.Quaternion() },
  hipsSpin: { value: v() },
}

/** Goes after ARMS_GLSL, whose `bend` it uses. `skirt` is 1 for what hangs over both legs at once, and -1 for what is under that. */
export const LEGS_GLSL = /* glsl */ `
  uniform float legsOut, skirt;
  uniform vec3 legAt[6];
  uniform vec4 legTurn[6];
  uniform vec3 legSpin[6];
  uniform vec4 hipsTurn;
  uniform vec3 hipsSpin;
  // From none at one height to all at another, and how fast it changes there.
  vec2 lower(float y, float from, float to) {
    float t = clamp((from - y) / (from - to), 0.0, 1.0);
    return vec2(t * t * (3.0 - 2.0 * t), -6.0 * t * (1.0 - t) / (from - to));
  }
  void legged(int k, vec3 rest, inout vec3 p, inout vec3 n) {
    vec2 foot = lower(rest.y, -147.0, -156.0), shin = lower(rest.y, -106.0, -123.0);
    // The fold of the groin goes up from the middle to the side.
    float fold = mix(-81.0, -71.0, smoothstep(1.0, 13.0, abs(rest.x)));
    // Whatever hangs far before it bends in a wider bow, or it would go through itself.
    float bow = skirt > 0.5 ? 18.0 : 10.0;
    vec2 thigh = lower(rest.y, fold + bow, fold - bow);
    // What hangs before a leg lies on it when that is a lap, and presses flat what is under it.
    // By as much for all that lies one on another, and the lining by more, or it comes through.
    float over = max(0.0, p.z - legAt[k].z), press = skirt > 0.5 ? min(4.2, 0.6 * over) + 1.3 * smoothstep(0.0, 0.5, -n.z) * step(0.1, over) : skirt < -0.5 ? 0.6 * over : 0.0;
    // And what hangs behind it is pressed against it from below by the seat, the heels or the floor.
    if (skirt > 0.5) press -= 0.6 * max(0.0, legAt[k].z - p.z - 12.0);
    p.z -= press * thigh.x * min(1.0, length(legSpin[k]) / 1.4);
    if (skirt < 0.5) bend(p, n, legAt[k + 2], legTurn[k + 2], legSpin[k + 2], foot.x, vec3(0.0, foot.y, 0.0));
    float loose = 1.0 - 0.45 * max(skirt, 0.0);
    bend(p, n, legAt[k + 1], legTurn[k + 1], legSpin[k + 1], shin.x * loose, vec3(0.0, shin.y * loose, 0.0));
    bend(p, n, legAt[k], legTurn[k], legSpin[k], thigh.x, vec3(0.0, thigh.y, 0.0));
  }
  void stood(inout vec3 p, inout vec3 n, vec3 rest) {
    if (legsOut <= 0.0 || rest.y > -40.0) return;
    float wide = mix(0.8, 13.0, max(skirt, 0.0)), left = smoothstep(-wide, wide, rest.x);
    vec3 a = p, m = n, b = p, o = n;
    if (left > 0.0) legged(0, rest, a, m);
    if (left < 1.0) legged(3, rest, b, o);
    p = mix(b, a, left);
    n = mix(o, m, left);
    vec2 hips = lower(rest.y, -42.0, -66.0);
    bend(p, n, vec3(0.0, -56.0, -2.0), hipsTurn, hipsSpin, hips.x, vec3(0.0, hips.y, 0.0));
    n = normalize(n);
  }
`

/** The shade under each shoe, for the floor: where, which way it points, and how dark. */
export const SHOES = { value: [new THREE.Vector4(17.5, 4, 0, 1), new THREE.Vector4(-17.5, 4, 0, 1)] }
/** And under the body: from below its waist to below its chest, and from 0 to 1 how near it is to the floor. */
export const UNDER = { from: { value: new THREE.Vector4() }, low: { value: 0 } }
/** As it is when the legs do nothing. */
export const standsStill = () => {
  SHOES.value.forEach((shoe, side) => shoe.set(side ? -17.5 : 17.5, 4, 0, 1))
  UNDER.from.value.setScalar(0)
  UNDER.low.value = 0
}

/** A foot: how far it has gone from where it stands at rest, in the room; how it is turned about the upright; how far the heel is up, or with a minus the toes. Radians. */
export interface Foot {
  at: THREE.Vector3
  yaw: number
  heel: number
  /** Which way the knee goes out, besides ahead. */
  out: number
}

const X = v(1, 0, 0)
const Y = v(0, 1, 0)

/** The shortest turn from one direction to another. */
const between = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize())

/** A turn as an axis times its angle. */
export function spinOf(turn: THREE.Quaternion, into: THREE.Vector3): THREE.Vector3 {
  if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w)
  into.set(turn.x, turn.y, turn.z)
  const size = into.length()
  return size < 1e-9 ? into.setScalar(0) : into.multiplyScalar((2 * Math.atan2(size, turn.w)) / size)
}

/** Two directions and what is square to both, as one turn. */
const basis = (along: THREE.Vector3, ahead: THREE.Vector3) => {
  const y = along.clone().normalize()
  const x = y.clone().cross(ahead).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)))
}

/**
 * Bends the legs so that the feet are where they are asked to be. `stand` is where the chest is in the room, and
 * `hips` how they are turned under it. A leg that is too short for that is straight, and its foot comes off the floor.
 */
export function stand(stand: THREE.Matrix4, hips: THREE.Quaternion, feet: readonly [Foot, Foot]): void {
  const back = stand.clone().invert()
  const [waist, chest] = [WAIST_AT.clone().applyMatrix4(stand), v(0, -22, -2).applyMatrix4(stand)]
  UNDER.from.value.set(waist.x, waist.z - WAIST_AT.z, chest.x, chest.z - WAIST_AT.z)
  UNDER.low.value = 1 - THREE.MathUtils.smoothstep(waist.y, -140, -95)
  const turned = new THREE.Quaternion().setFromRotationMatrix(back)
  LEGS.hipsTurn.value.copy(hips)
  spinOf(LEGS.hipsTurn.value, LEGS.hipsSpin.value)
  const unhipped = hips.clone().invert()
  const lap = v(0, 0, 1).applyQuaternion(hips).transformDirection(stand).y
  feet.forEach((foot, side) => {
    const k = side ? -1 : 1
    const [hip0, knee0, ankle0] = LEGS.legAt.value.slice(side * 3, side * 3 + 3) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]
    // The foot, about its ball when the heel is up and about the heel when the toes are.
    const heading = new THREE.Quaternion().setFromAxisAngle(Y, foot.yaw)
    const tilt = heading.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, foot.heel))
    const on = v(ankle0.x + 1.6 * k, SOLE, foot.heel > 0 ? 6 : -11)
    const base = on.clone().sub(v(ankle0.x, SOLE, ankle0.z)).applyQuaternion(heading).add(v(ankle0.x, SOLE, ankle0.z)).add(foot.at)
    const ankle = ankle0.clone().sub(on).applyQuaternion(tilt).add(base)
    const middle = v(2.5 * k, 0, 10).applyQuaternion(heading).add(foot.at)
    SHOES.value[side]!.set(ankle0.x + middle.x, ankle0.z + middle.z, foot.yaw, 1 - THREE.MathUtils.smoothstep(foot.at.y, 0, 16))
    // From here on as the hips have it: what turns them turns all that hangs on them.
    const to = ankle.applyMatrix4(back).sub(WAIST_AT).applyQuaternion(unhipped).add(WAIST_AT).sub(hip0)
    const [a, b] = [knee0.distanceTo(hip0), ankle0.distanceTo(knee0)]
    const far = THREE.MathUtils.clamp(to.length(), 24, a + b - 0.02)
    const along = to.normalize()
    // The knee goes where the toes point, and up if its lap does.
    const ahead = v(Math.sin(foot.out * k), 0, Math.cos(foot.out)).applyQuaternion(heading).add(v(0, 3 * Math.max(0, lap), 0)).applyQuaternion(turned).applyQuaternion(unhipped)
    const share = (a * a + far * far - b * b) / (2 * a * far)
    const forward = ahead.clone().addScaledVector(along, -ahead.dot(along)).normalize()
    const knee = along.clone().multiplyScalar(a * share).addScaledVector(forward, a * Math.sqrt(Math.max(0, 1 - share * share)))
    const shin = along.multiplyScalar(far).sub(knee)
    const rest = [knee0.clone().sub(hip0), ankle0.clone().sub(knee0)] as const
    const thigh = basis(knee, forward).multiply(basis(rest[0], v(0, 0, 1)).invert())
    // The knee is a hinge: what is left of the shin's way after the thigh's.
    const bent = between(rest[1], shin.clone().applyQuaternion(thigh.clone().invert()))
    const whole = thigh.clone().multiply(bent)
    const sole = whole.clone().invert().multiply(unhipped).multiply(turned).multiply(tilt)
    ;[thigh, bent, sole].forEach((turn, i) => {
      if (!Number.isFinite(finite(turn.x + turn.y + turn.z + turn.w, NaN))) turn.identity()
      LEGS.legTurn.value[side * 3 + i]!.copy(turn)
      spinOf(LEGS.legTurn.value[side * 3 + i]!, LEGS.legSpin.value[side * 3 + i]!)
    })
  })
}
