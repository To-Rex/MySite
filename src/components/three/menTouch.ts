import * as THREE from 'three'
import { keptLook, type Hands } from '@/lib/look'
import { chooseMen, menBase, menChoice, onMenDeed, setMenTouched, type Done } from '@/lib/men'
import { finite } from '@/lib/scroll'
import type { Adorned, Taken } from './menAdorn'
import { ARMS, Arm, type Hold, type Limb } from './menArms'
import { Comb, FEEL } from './menComb'
import type { Figure } from './menFigure'
import { holding, type Held, type Orbit } from './menHold'
import { Cloth, Fall, Hat, LIMITS, Specs, type Off, type Thing } from './menLoose'
import { MIDDLE, Shoulders, type Vec } from './menMath'
import { MOVE } from './menMove'
import { HAT, HATTED, TURNS, type Strands } from './menStrands'
import { GROUND } from './menWear'

/**
 * Hands on the person of `/men`: a hat is tilted, taken off and thrown away,
 * hair is swept aside and messed up, an arm is taken by the hand. With the
 * mouse or a finger, and with the buttons for whoever cannot drag.
 */

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const { smoothstep } = THREE.MathUtils
const list = (p: THREE.Vector3) => p.toArray() as Vec
const OFF: readonly Off[] = ['headwear', 'glasses', 'mask']

/** Something that was taken off, in a hand, in the air or on the floor. */
interface Loose {
  place: Off
  taken: Taken
  thing: Thing
  fall: Fall | null
}
/** So many may lie about. */
const MOST = 3

/** What is let go of so fast is thrown, wherever it was: pixels a second. */
const FLICK = 1100

/** A hand that is nobody's: what a button does, along a line and so fast. */
interface Sweep {
  path: Vec[]
  at: number
  so: number
}
const PACE = 95

interface Given {
  figure: Figure
  adorned: Adorned
  stage: HTMLCanvasElement
  camera: THREE.PerspectiveCamera
  orbit: Orbit
  /** Somebody has taken hold of something. */
  onHold: () => void
  changed: () => void
}

export interface Touch {
  /** One frame. Says whether something has moved in it that has a shadow. `still`: nothing moves by itself, what is thrown lies there and what is combed is so at once. */
  live: (delta: number, still: boolean) => boolean
  /** What the arms do by themselves from now on, the left one and the right one: then nobody can take them by the hand. */
  acts: (limbs: readonly [Limb | null, Limb | null] | null) => void
  /** What there is to look at: what is in the hand, or flies; and for a moment after, where it lies. */
  readonly seen: THREE.Vector3 | null
  /** Other clothes: where they are, three numbers to a place. */
  cover: (cloth: Float32Array) => void
  /** What hands have done, for it to be kept. */
  keep: () => Promise<{ hands: Hands; hair: Uint8Array<ArrayBuffer> | null }>
  /** It is: this is how it was from now on. */
  stays: () => void
  stop: () => void
}

/** What lies about, for the floor to have a shade under it: where, how wide, and how dark. */
export const LYING = { value: Array.from({ length: MOST }, () => new THREE.Vector4(0, 0, 0, 0)) }

export function touching({ figure, adorned, stage, camera, orbit, onHold, changed }: Given): Touch {
  const skull = figure.skull()
  let time = 0
  /** Told with every frame and not once: who has it changed meanwhile is wearing something. */
  let posed = false
  let moves = false
  let cloth: Float32Array | null = null
  /** How far off the chest a hand is that goes before it. */
  let front = 24
  let acted: readonly [Limb | null, Limb | null] | null = null

  // ---- lines of sight
  const caster = new THREE.Raycaster()
  const spot = new THREE.Vector2()
  const back = new THREE.Matrix4()
  const cast = (x: number, y: number): THREE.Ray => {
    const box = stage.getBoundingClientRect()
    caster.setFromCamera(spot.set(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), camera)
    return caster.ray.clone()
  }
  /** The same in the head's own space, which nods. */
  const inHead = (ray: THREE.Ray) => ray.clone().applyMatrix4(back.copy(MOVE.nod.value).invert())
  /** How much of the world a pixel is, so far off. */
  const pixel = (far: number) => (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * far) / Math.max(1, stage.clientHeight)

  /** How far off the person begins on that line: the head, the neck or the trunk. */
  const solid = (ray: THREE.Ray): number => {
    const { origin, direction } = ray
    const p = v()
    const middle = v(...MIDDLE).sub(origin).dot(direction)
    for (let far = middle - 30; far < middle + 40; far += 0.7) {
      ray.at(far, p)
      if (p.y > -9 ? skull.high(p) < 0 : p.y > -20 ? Math.hypot(p.x / 5.6, (p.z + 1.6) / 5) < 1 : p.y > -98 && Math.hypot(p.x / 17, (p.z + 1.3) / 11) < 1) return far
    }
    return Infinity
  }

  // ---- what is worn
  const things = new WeakMap<THREE.Object3D, Thing>()
  const thingOf = (place: Off, as: string, object: THREE.Object3D): Thing => {
    let thing = things.get(object)
    if (!thing) {
      thing = place === 'headwear' ? new Hat(object, skull, LIMITS[as as keyof typeof LIMITS]) : place === 'glasses' ? new Specs(object) : new Cloth(object)
      things.set(object, thing)
      const theirs = place !== 'mask' && as === menBase()[place] && keptLook()?.hands[place]
      if (theirs) {
        thing.stays(theirs)
        if (place === 'headwear') crowned(thing)
      }
    }
    return thing
  }
  const worn = (place: Off): Thing | null => {
    const on = adorned.worn(place)
    return on && thingOf(place, on.as, on.it.object)
  }
  /** The hair is pressed flat over the edge of the hat, however that sits. */
  const crowned = (thing: Thing) => {
    // One on its way to the head is over none of it yet.
    if (thing.at.distanceTo(thing.home) > 5) return
    const [x, y, z, w] = (thing.object.userData.crown as THREE.Vector4).toArray()
    const plane = new THREE.Plane(v(x, y, z), -w).normalize().applyMatrix4(thing.object.matrix)
    if (Number.isFinite(plane.constant + plane.normal.lengthSq())) HAT.crown.value.set(...plane.normal.toArray(), -plane.constant)
  }

  const loose: Loose[] = []
  /** Whether the hair lies as a hand has left it, and what a button has the right arm do: where its wrist is after so long, or null when that is over. */
  let swept = false
  let gesture: { after: number; to: (after: number) => THREE.Vector3 | null } | null = null
  /** Whether there is anything to put right again. */
  const tell = () => setMenTouched(swept || loose.length > 0 || (gesture !== null) !== (keptLook()?.hands.raised === true) || OFF.some((place) => worn(place)?.rests === false))
  const discard = (it: Loose) => {
    loose.splice(loose.indexOf(it), 1)
    figure.root.remove(it.taken.it.object)
    adorned.drop(it.taken)
    tell()
  }
  /** Whether it goes along with the head and the chest. */
  const goes = ({ object }: Thing, along: boolean) => void ((object.userData.worn as { value: number }).value = along ? 1 : 0)
  const takeOff = (place: Off, thing: Thing): Loose | null => {
    const taken = adorned.release(place)
    if (!taken) return null
    thing.carried(MOVE.nod.value)
    goes(thing, false)
    thing.put()
    const it = { place, taken, thing, fall: null }
    loose.push(it)
    if (loose.length > MOST) discard(loose[0]!)
    tell()
    // Unless another was chosen while this one was in a hand.
    if (menChoice()[place] === taken.as) chooseMen({ [place]: 'none' })
    return it
  }
  /** Back on to the head, from wherever it is. */
  const comes = ({ thing }: Loose) => {
    thing.carried(back.copy(MOVE.nod.value).invert())
    goes(thing, true)
    thing.on()
    if (posed) thing.live(Infinity)
    else thing.put()
  }
  const putOn = (it: Loose) => {
    loose.splice(loose.indexOf(it), 1)
    tell()
    comes(it)
    adorned.adopt(it.place, it.taken)
    if (it.place === 'headwear') crowned(it.thing)
    chooseMen({ [it.place]: it.taken.as })
  }
  // What is chosen again and lies there still is picked up, and no other one made.
  adorned.lying((place, as) => {
    const it = loose.find((one) => one.place === place && one.taken.as === as)
    if (!it) return null
    loose.splice(loose.indexOf(it), 1)
    tell()
    comes(it)
    return it.taken
  })
  const throws = (it: Loose, speed: THREE.Vector3, arm?: THREE.Vector3) => {
    it.fall = new Fall(it.thing, speed, arm)
    if (posed) while (it.fall.live(0.25, GROUND.y));
    looksAt(it.thing.at)
  }

  // ---- what the person looks at
  let watched = v()
  let watching = 0
  const looksAt = (at: THREE.Vector3) => {
    watched = at
    watching = 0.8
  }

  // ---- hair
  let comb: { of: Strands; it: Comb } | null = null
  /** The hair that was there in the last frame, and the hair that somebody has asked the locks of. */
  let there: Strands | null = null
  let asked: Strands | null = null
  let soon = 0
  let sweep: Sweep | null = null
  let side = 1
  /** Hair that was moved lies deeper in the rest of it, or no longer: what the barber says of that, coming on by and by. */
  let shade: { of: Strands; deep: Float32Array; shut: Float32Array; turn: number } | null = null
  let stirred = false
  /** Whether he is still to be asked, and whether he is at it. */
  let unlit = false
  let asking = false
  const hair = (): Comb | null => {
    const { strands } = adorned.hair()
    return comb?.of === strands ? comb.it : null
  }
  /** Learns the hair as it is cut now, some time before anybody can have a hand in it. */
  const learn = () => {
    const { strands, cut } = adorned.hair()
    if (cut === 'bald' || comb?.of === strands || asked === strands) return
    asked = strands
    const { at, knots, from } = strands.groom
    void figure.hair.barber
      .locks((from?.cut ?? at).slice(), knots, cut)
      .then((locks) => {
        if (asked !== strands || adorned.hair().strands !== strands) return
        strands.lies(at.slice())
        comb = { of: strands, it: new Comb(strands.groom, locks, FEEL[cut], skull, cloth && new Shoulders(cloth)) }
        changed()
      })
      .catch((error: unknown) => console.warn(error))
  }
  const strokes = (comb: Comb, to: Vec) => {
    if (comb.stroke(to)) stirred = unlit = true
  }
  /** The hand is off it, and what it did stays. */
  const combed = (comb: Comb) => {
    comb.leave()
    swept ||= comb.keeps
    tell()
  }
  /** A place so far round, so far up and a little over the skin. */
  const over = (around: number, up: number) => list(skull.over(THREE.MathUtils.degToRad(around), THREE.MathUtils.degToRad(up), 1.2, v()))
  const along = (corners: Vec[]) => {
    // Along the head, and not through it.
    const path: Vec[] = [corners[0]!]
    for (let i = 1; i < corners.length; i++) {
      const [a, b] = [v(...corners[i - 1]!), v(...corners[i]!)]
      const n = Math.ceil(a.distanceTo(b) / 1.2)
      for (let j = 1; j <= n; j++) path.push(list(skull.clear(a.clone().lerp(b, j / n), 1.2)))
    }
    return path
  }

  // ---- arms
  const arms = [new Arm(0), new Arm(1)] as const
  let drawn: { arm: Arm; ray: () => THREE.Ray; hold: Hold } | null = null
  const RAISED = v(-33, -14, 15)
  const raising = (then: (after: number) => THREE.Vector3 | null) => {
    const from = arms[1].joints()[2]
    // Up before the body, as one lifts a hand, and not out to the side.
    gesture = { after: 0, to: (after) => (after < 0.6 ? from.clone().lerp(RAISED, smoothstep(after, 0, 0.6)).add(v(0, 0, 9 * Math.sin(Math.PI * smoothstep(after, 0, 0.6)))) : then(after - 0.6)) }
    tell()
  }

  /** Whether it is to stay there: one that waves comes down again. */
  const up = () => gesture !== null && gesture.to(Infinity) !== null

  // ---- the buttons
  /** What is on is turned to where it sits next. */
  const next = (thing: Thing | null) => {
    thing?.next()
    return thing !== null
  }
  /** As it was cut, or as the owner of the portrait has it. */
  const combs = (theirs: boolean) => {
    sweep = null
    swept = hair()?.reset(theirs) === false
    stirred = unlit = true
    tell()
  }
  /** Give false where there is nothing to do it to. */
  const deeds: Record<Done, (what?: Off) => unknown> = {
    aside: () => {
      sweep = { path: along([[68, 34], [44, 56], [0, 74], [-42, 58], [-72, 26]].map(([a, u]) => over(a! * side, u!))), at: 0, so: 1 }
      side = -side
    },
    ruffle: () => void (sweep = { path: along(Array.from({ length: 9 }, (_, i) => over(i % 2 ? -44 : 44, 57 + 7 * Math.sin(i * 2.1)))), at: 0, so: 1.6 }),
    comb: () => combs(false),
    tilt: () => next(worn('headwear')),
    slide: () => next(worn('glasses')),
    toss: (place) => {
      const thing = place && worn(place)
      const it = thing && takeOff(place, thing)
      // Aside, and to where it is seen to lie in a view of all of the person: each beside the others.
      const [x, z] = place === 'headwear' ? [84, -34] : place === 'mask' ? [90, -16] : [56, 6]
      if (it) throws(it, v(-(x - 6 + 12 * Math.random()), 150, z), v(6, 2, 0))
      // What is still being made is not wanted either.
      if (place) chooseMen({ [place]: 'none' })
      adorned.settle()
    },
    raise: () => raising(() => RAISED),
    // Where nothing moves by itself it is only held up.
    wave: () => raising((after) => (posed ? RAISED : after < 2.4 ? RAISED.clone().add(v(-4.5 * (1 - Math.cos(after * 9.5)), 0, -2 * (1 - Math.cos(after * 9.5)))) : null)),
    lower: () => {
      gesture = null
      tell()
    },
    tidy: () => {
      ;[...loose].forEach(discard)
      OFF.forEach((place) => worn(place)?.straight())
      combs(true)
      if (!keptLook()?.hands.raised) deeds.lower()
      else if (!gesture) deeds.raise()
    },
  }
  const deaf = onMenDeed((deed, what) => {
    learn()
    const done = deeds[deed](what as Off | undefined) !== false
    changed()
    return done
  })

  // ---- hands
  /** A hat, glasses or a mask: on the head, or wherever it lies. */
  const holdThing = (place: Off, thing: Thing, x0: number, y0: number, far: number, lies: Loose | null): Held => {
    const first = cast(x0, y0)
    let it = lies
    if (it) it.fall = null
    /** Another can come in its place meanwhile, or somebody choose it again. */
    const mine = () => (it ? loose.includes(it) : worn(place) === thing)
    const point = (it ? first : inHead(first)).at(far, v())
    /** From its middle to where it is held, as it sits. */
    const arm = point.clone().sub(thing.at).applyQuaternion(thing.turn.clone().invert())
    // It is carried as far off as it was taken.
    const deep = first.at(far, v()).sub(camera.position).dot(camera.getWorldDirection(v()))
    if (!it) thing.grab(point)
    let near = false
    /** Whoever draws what is on the face sideways means to turn the head. */
    let turns: { azimuth: number; polar: number } | null | undefined = place === 'headwear' || it ? null : undefined

    const carry = (ray: THREE.Ray) => {
      const facing = camera.getWorldDirection(v())
      const to = ray.at(deep / Math.max(0.2, ray.direction.dot(facing)), v()).sub(arm.clone().applyQuaternion(thing.turn))
      // Before the head and not in it.
      const from = to.clone().sub(v(...MIDDLE).applyMatrix4(MOVE.nod.value))
      const ahead = from.dot(ray.direction)
      if (from.length() < 17) to.addScaledVector(ray.direction, -ahead - Math.sqrt(Math.max(0, ahead * ahead - from.lengthSq() + 17 * 17)))
      const home = thing.home.clone().applyMatrix4(MOVE.nod.value)
      const off = new THREE.Ray(camera.position, to.clone().sub(camera.position).normalize()).distanceToPoint(home)
      near = off < 4.5
      to.lerp(home, 1 - smoothstep(off, 2.5, 6))
      const was = thing.at.clone()
      thing.at.lerp(to, posed ? 1 : 1 - Math.exp(-24 * time))
      // It hangs back a little from where it is carried to.
      const sway = thing.at.clone().sub(was).divideScalar(Math.max(time, 1 / 120)).multiplyScalar(0.0045).clampLength(0, 0.45)
      const upright = new THREE.Quaternion().setFromRotationMatrix(MOVE.nod.value).premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(finite(sway.z - sway.y * 0.5), 0, finite(-sway.x))))
      thing.turn.slerp(upright, posed ? 1 : 1 - Math.exp(-9 * time)).normalize()
      thing.put()
      moves = true
    }

    return {
      drag: (x, y) => {
        if (!turns && !mine()) return
        const ray = cast(x, y)
        if (it) {
          looksAt(thing.at)
          return carry(ray)
        }
        const [dx, dy] = [x - x0, y - y0]
        if (turns === undefined) {
          if (Math.hypot(dx, dy) < 8) return
          turns = Math.abs(dx) > 1.3 * Math.abs(dy) ? { azimuth: orbit.getAzimuthalAngle(), polar: orbit.getPolarAngle() } : null
        }
        if (turns) {
          const much = (2 * Math.PI * 0.55) / Math.max(1, stage.clientHeight)
          orbit.setAzimuthalAngle(turns.azimuth - dx * much)
          orbit.setPolarAngle(turns.polar - dy * much)
          return
        }
        moves = true
        if (thing.pull(inHead(ray), pixel(far))) it = takeOff(place, thing)
        else if (place === 'headwear') crowned(thing)
      },
      drop: (vx, vy) => {
        if (!mine()) return
        const thrown = !turns && Math.hypot(vx, vy) > FLICK
        if (thrown) it ??= takeOff(place, thing)
        if (!it) return thing.let()
        if (near && !thrown) putOn(it)
        else {
          const much = pixel(thing.at.distanceTo(camera.position))
          const speed = v().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(vx * much).addScaledVector(v().setFromMatrixColumn(camera.matrixWorld, 1), -vy * much)
          speed.addScaledVector(camera.getWorldDirection(v()), 0.22 * speed.length())
          throws(it, speed, arm.clone().applyQuaternion(thing.turn))
        }
        adorned.settle()
      },
      leave: () => {
        if (!mine()) return
        if (it) putOn(it)
        else thing.let()
        adorned.settle()
      },
      undo: () => {
        if (!mine()) return
        if (!it) thing.undo()
        else if (it === lies) throws(it, v())
        else putOn(it)
      },
    }
  }

  const holdHair = (comb: Comb, x0: number, y0: number, far: number): Held => {
    const first = inHead(cast(x0, y0))
    sweep = null
    const on = list(first.at(far, v()))
    comb.take(comb.hand(list(first.origin), list(first.direction), false) ?? on, on)
    return {
      drag: (x, y) => {
        const ray = inHead(cast(x, y))
        const at = comb.hand(list(ray.origin), list(ray.direction), true)
        if (at) strokes(comb, at)
      },
      drop: () => combed(comb),
      leave: () => combed(comb),
      undo: () => comb.leave(true),
    }
  }

  const holdArm = (arm: Arm, x0: number, y0: number, far: number): Held => {
    const at = cast(x0, y0).at(far, v())
    let ray = cast(x0, y0)
    if (arm === arms[1]) deeds.lower()
    drawn = { arm, hold: { at, wrist: arm.joints()[2].sub(at) }, ray: () => ray }
    const over = () => void (drawn = null)
    return { drag: (x, y) => void (ray = cast(x, y)), drop: over, leave: over, undo: over }
  }

  /** What of it is nearest, and can be held; or nothing, and then it is the camera that is turned. */
  const find = (x: number, y: number, slack: number): (() => Held) | null => {
    if (acted) return null
    const ray = cast(x, y)
    const resting = inHead(ray)
    let least = solid(resting)
    let take: (() => Held) | null = null
    /** What is thin is easily missed: it counts for so much nearer than it is. */
    const offer = (far: number, nearer: number, how: () => Held) => {
      if (far - nearer >= least) return
      least = far - nearer
      take = how
    }
    const wide = Math.max(0.9, slack * pixel(camera.position.length()))
    for (const it of loose) {
      const far = it.thing.met(ray, Math.max(0.9, slack * pixel(it.thing.at.distanceTo(camera.position))))
      offer(far, 1.5, () => holdThing(it.place, it.thing, x, y, far, it))
    }
    for (const place of OFF) {
      const thing = worn(place)
      if (!thing) continue
      const far = thing.met(resting, place === 'glasses' ? wide : 0.9)
      offer(far, 1.5, () => holdThing(place, thing, x, y, far, null))
    }
    const comb = hair()
    if (comb) {
      const { x: a, y: b, z: c, w: d } = HAT.crown.value
      // Where fewer strands are drawn it is farther from one to the next.
      const far = comb.met(list(resting.origin), list(resting.direction), 0.55 / Math.sqrt(figure.hair.share), (x, y, z) => {
        const over = x * a + y * b + z * c - d
        return !HATTED.is || over < -0.3 || over > HAT.band.value + 0.3 || y < -2.6
      })
      offer(far, 1.5, () => holdHair(comb, x, y, far))
    }
    for (const arm of arms) {
      const far = arm.met(ray, wide)
      offer(far, 0, () => holdArm(arm, x, y, far))
    }
    return take
  }

  const says = (what: 'hold' | 'held' | null) => {
    // The site's own cursor reads these (CustomCursor.tsx).
    if (what) stage.dataset.cursor = 'drag'
    else delete stage.dataset.cursor
    if (what === 'hold') stage.dataset.cursorLabel = 'hold'
    else delete stage.dataset.cursorLabel
    stage.style.cursor = what === 'held' ? 'grabbing' : what === 'hold' ? 'grab' : ''
  }
  const hand = holding(stage, orbit, find, {
    held: (on) => {
      says(on ? 'held' : null)
      if (on) onHold()
    },
    changed,
  })
  /** Where the mouse is, if it has moved since somebody looked what is under it. */
  let hover: PointerEvent | null = null
  const look = () => {
    if (hover && !hand.holds) says(find(hover.clientX, hover.clientY, 4) ? 'hold' : null)
    hover = null
  }
  const hovers = (event: PointerEvent) => {
    learn()
    if (event.pointerType === 'mouse') hover = event.buttons ? null : event
    // Where nothing moves by itself there may be no next frame.
    if (posed) look()
  }
  const leaves = () => {
    hover = null
    says(null)
  }
  if (keptLook()?.hands.raised) deeds.raise()
  stage.addEventListener('pointermove', hovers)
  stage.addEventListener('pointerdown', learn, { capture: true })
  stage.addEventListener('pointerleave', leaves)

  return {
    get seen() {
      return watching > 0 ? watched : null
    },
    acts: (limbs) => {
      acted = limbs
      if (limbs && gesture) deeds.lower()
    },
    cover: (next) => {
      cloth = next
      let most = 0
      for (let i = 0; i < next.length; i += 3) if (Math.abs(next[i]!) < 11 && next[i + 1]! < -28) most = Math.max(most, next[i + 2]!)
      // A sleeve is as thick as what is worn on the chest.
      front = 24 + 1.9 * Math.max(0, most - 11.3)
    },
    live: (delta, still) => {
      posed = still
      time = finite(Math.min(Math.max(delta, 0), 0.25), 0)
      moves = false
      watching -= time
      look()
      const { strands } = adorned.hair()
      if (strands !== there) {
        there = strands
        sweep = null
        // Cut anew it is as it was cut.
        swept = false
        tell()
        // Once the page is at rest: nobody waits for this.
        clearTimeout(soon)
        soon = window.setTimeout(learn, 500)
      }
      hand.drag()

      // ---- what is worn, and what is not any more
      for (const place of OFF) {
        const thing = worn(place)
        if (!thing?.live(posed ? Infinity : time)) continue
        moves = true
        if (place === 'headwear') crowned(thing)
      }
      loose.forEach(({ thing, fall }, i) => {
        if (fall?.live(time, GROUND.y)) {
          moves = true
          looksAt(thing.at)
        }
        LYING.value[i]!.set(thing.at.x, thing.at.z, 9, 0.5 * (1 - smoothstep(thing.at.y - GROUND.y, 6, 45)))
      })
      for (let i = loose.length; i < MOST; i++) LYING.value[i]!.w = 0
      const { covered } = HAT
      if (covered.value !== Number(HATTED.is)) {
        // Under a hat hair is flat at once; it takes a while to get up again.
        covered.value = HATTED.is ? 1 : posed ? 0 : Math.max(0, covered.value - time / 0.45)
        moves = true
      }

      // ---- hair
      const it = hair()
      if (it && comb) {
        const { of } = comb
        if (sweep) {
          const { path, so } = sweep
          if (sweep.at === 0) it.take(path[0]!)
          const to = posed ? path.length - 1 : Math.min(path.length - 1, sweep.at + (time * PACE * so) / 1.2)
          for (let i = Math.floor(sweep.at) + 1; i <= to; i++) strokes(it, path[i]!)
          sweep.at = to
          if (to === path.length - 1) {
            combed(it)
            sweep = null
          }
        }
        if (stirred || unlit) {
          let any = false
          const written = (strand: number) => {
            of.write(strand)
            any = true
          }
          // Where nothing moves there is one frame for it all.
          const moving = posed ? it.settle(9, written, Infinity) : it.settle(time, written)
          if (any) of.sent()
          moves ||= any
          if (!moving && !hand.holds && !sweep) stirred = false
          // As soon as it is known where all of it will lie, about twice a second while a hand is in it: what was under it is not dark for long.
          if (unlit && !asking && shade?.of !== of && it.known && !(posed && hand.holds)) {
            unlit = false
            asking = true
            const there = it.goal.slice()
            void figure.hair.barber
              .lit(there, of.groom.knots)
              .then((lit) => {
                if (!lit || comb?.of !== of) return
                of.lies(there)
                shade = { of, ...lit, turn: 0 }
                changed()
              })
              .catch((error: unknown) => console.warn(error))
              .finally(() => (asking = false))
          }
        }
        if (shade?.of === of) {
          do of.shade(shade.deep, shade.shut, shade.turn)
          while (++shade.turn < TURNS && posed)
          if (shade.turn === TURNS) shade = null
          moves = true
        }
      }

      // ---- arms
      let gone = 0
      let out = false
      if (gesture) gesture.after += posed ? 9 : time
      const goal = gesture?.to(gesture.after)
      if (gesture && !goal) deeds.lower()
      for (const arm of arms) {
        const [, elbow, wrist] = arm.joints()
        const by = drawn?.arm === arm ? drawn : null
        const limb = by ? null : acted?.[arms.indexOf(arm)]
        if (limb) arm.act(limb)
        out = limb ? true : arm.live(time, by ? arm.asked(by.ray(), by.hold) : arm === arms[1] && goal ? goal : null, front, posed) || out
        const [, elbowNow, wristNow] = arm.joints()
        gone = Math.max(gone, elbow.distanceTo(elbowNow), wrist.distanceTo(wristNow))
        arm.write()
        if (by) looksAt(wristNow)
      }
      ARMS.armsOut.value = out ? 1 : 0
      ARMS.armStale.value = out && !posed ? Math.min(8, Math.max(gone * 4, ARMS.armStale.value * 0.8)) : 0
      tell()
      // One that is held still, or up, has the shadow it had.
      return moves || gone > 0.002
    },
    keep: async () => {
      const it = hair()
      // Hair that no hand has been near yet is as it came.
      const combed = it ? it.kept() : adorned.hair().strands.groom.from ? await keptLook()?.hair : null
      return { hands: { headwear: worn('headwear')?.sits, glasses: worn('glasses')?.sits, raised: up() }, hair: combed ? new Uint8Array(combed) : null }
    },
    stays: () => {
      OFF.forEach((place) => worn(place)?.stays())
      hair()?.stays()
      swept = false
      tell()
    },
    stop: () => {
      hand.stop()
      deaf()
      clearTimeout(soon)
      stage.removeEventListener('pointermove', hovers)
      stage.removeEventListener('pointerdown', learn, { capture: true })
      stage.removeEventListener('pointerleave', leaves)
      says(null)
      ;[...loose].forEach(discard)
      ARMS.armsOut.value = ARMS.armStale.value = 0
      LYING.value.forEach((it) => (it.w = 0))
    },
  }
}
