import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree, type RootState } from '@react-three/fiber'
import { Environment, Lightformer, OrbitControls, PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'
import { gpuClass, type DeviceTier } from '@/hooks/useDeviceTier'
import { doingNow, isDance, onAsked, type Act } from '@/lib/acts'
import { finite } from '@/lib/scroll'
import { dressedFirst, keptLook, onSitting } from '@/lib/look'
import { menDanceAhead, menSpeechFile } from '@/lib/menFiles'
import { CHOICES, chooseMen, menBase, menChoice, menFace, menSettled, onMenChoice, onMenSheet, type MenChoice } from '@/lib/men'
import { pointer } from '@/lib/pointer'
import { canTalk, onVoice, readyToTalk, voiceNow } from '@/lib/voice'
import { EYES_AT, VISITOR, beginFigure, createFigure, type Figure } from './menFigure'
import { ROOM, keepAdorned, sendAhead } from './menAdorn'
import { createLife, type Life } from './menLife'
import type { Orbit } from './menHold'
import { FILL, KEY, RIM, carried } from './menLight'
import { MOVE } from './menMove'
import { WAIST_AT } from './menLegs'
import { STAND, asSeen, roomed } from './menRoom'
import { SHOES, UNDER } from './menLegs'
import type { Acts } from './menActs'
import { LYING, touching, type Touch } from './menTouch'
import { GROUND, keepDressed, type Neck } from './menWear'
import { primed, shadowsToo } from './readyAhead'

interface MenSceneProps {
  tier: DeviceTier
  reducedMotion: boolean
  /** Whether the page has put it in the place of the picture. */
  shown: boolean
  onReady: () => void
  /** Told whenever the camera comes nearer than the portrait is seen from, or goes farther. */
  onFrame: (frame: Frame) => void
}

type Controls = React.ComponentRef<typeof OrbitControls>

export type Frame = 'close' | 'portrait' | 'away'

/**
 * As far as the head and shoulders need, at this field of view, and no farther than a person stands to talk: from
 * farther off a face is flatter, and wider. (The photographs were taken from nearer still: `LOOKED_AT` in menFigure.ts.)
 */
const FOV = 38
const DISTANCE = 58
/** How much of a thing a centimetre away is seen, up and down. */
const SEEN = 2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2))

/** So much over the middle of the head is seen from there in a wide window. */
const HATTED_UP = 19.6

/** Half way up the person. */
const WAIST = -74

type Size = { width: number; height: number }
type View = { distance: number; level: number }
/** Where it is seen from: what a visitor chooses, and what it steps back for when its hands talk. */
type Place = MenChoice['view'] | 'talk' | 'dance'
/** And for what is done in the middle of a conversation, under the words: with an arm over the head, with all of it, with its arms out, on the floor, and with all of it that can be stretched out. */
type Under = 'high' | 'all' | 'broad' | 'floor' | 'kneel' | 'lie' | 'spread'
type Room = typeof ROOM & { sheet: number }
type Frames = { lift: number; views: Record<Place | Under, View> }

/**
 * In a tall window the hair begins so many pixels from the top, between the buttons in the corners, and the chin ends
 * so many over the sheet with what there is to choose. How high that is just now, --sheet in styles/components.css says.
 * Of what room there is besides, so much is over the hair and the rest is the jumper's.
 */
const TOP = 16
const NECK = 14
const OVER = 0.35
/** What it says is written over it (`.men-says` in components.css), so far down in three lines. */
const SAYS = 72
/** So high over the middle of the head a hand gets, in centimetres. */
const REACH = 48
/** In a wide window the words are on one side and what there is to choose on the other, up to so many pixels in from it. */
const SIDE = 400
const sheetNow = () => finite(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sheet')), 113)

/**
 * How far off each view is, and how high what the camera turns about: the middle of the head, and lower from farther.
 * And in a tall window how many pixels all of it is moved up, so that there is room over the sheet for what goes up from
 * the head and down from it: .men-still in styles/components.css does the same with the picture it comes in place of.
 */
function framesFor({ width, height }: Size, { up, down, sheet }: Room): Frames {
  if (width > height) {
    const strip = Math.max(width * 0.36, width - 2 * SIDE)
    const under = (top: number, down: number, across = 0): View => {
      const seen = Math.max((top - down) / (1 - SAYS / height), (across * height) / strip)
      return { distance: seen / SEEN, level: (top + down) / 2 + (seen * SAYS) / height / 2 }
    }
    // As much is seen over the head as a hat needs, but for the highest, for which one steps back.
    return { lift: 0, views: { near: { distance: DISTANCE * Math.max(1, up / HATTED_UP), level: 0 }, talk: { distance: 98, level: -14 }, waist: { distance: 175, level: -38 }, whole: { distance: 300, level: WAIST }, dance: { distance: 355, level: WAIST + 22 }, far: { distance: 1000, level: WAIST }, high: under(REACH, -76), all: under(up, -172), broad: under(up, -100, 196), spread: under(REACH, -172, 196), ...onFloor(under) } }
  }
  const free = height - TOP - sheet
  // Pixels to a centimetre: the shoulders as wide as the window, or less where the chin would come under the sheet.
  const near = Math.min(width / 28.7, (free - NECK) / (up + down), height / SEEN / DISTANCE)
  const over = OVER * Math.max(0, free - NECK - (up + down) * near)
  /** The person down to there, all of it over the sheet and from the top, or from that far under it. */
  const to = (cm: number, under = 0, top = up, across = 0): View => {
    const [room, most] = [Math.max(100, free - under), across ? width / across : Infinity]
    const scale = Math.min(room / (top + cm), most)
    // What is as wide as the window has room over it and under it, and is in the middle of that.
    return { distance: height / SEEN / scale, level: top - (up * near + over - under) / scale + (room / scale - top - cm) / 2 }
  }
  const whole = to(166)
  // With its arms stretched out, or over its head, and its feet over the buttons there.
  const wide = Math.max(202 / width, 226 / Math.max(100, free - 58)) * height
  // And with its hands before it, and its face under what it says.
  const talk = Math.max(50, 60 * (Math.max(100, free - SAYS) / width) - up)
  return { lift: height / 2 - TOP - over - up * near, views: { near: { distance: height / SEEN / near, level: 0 }, talk: to(talk, SAYS), waist: to(98), whole, dance: { distance: wide / SEEN, level: 60 - (height / 2 - TOP) * (wide / height) + (height / 2 - TOP - over - up * near) * (wide / height) }, far: { ...whole, distance: 1000 }, high: to(98, SAYS, REACH), all: to(180, SAYS), broad: to(100, SAYS, up, 184), spread: to(180, SAYS, REACH, 184), ...onFloor((top, down, across) => to(-down, SAYS, top, across)) } }
}

/** On the floor it is seen from so high up, as a part of the way from upright to straight down; and so much of it. */
const STEEP = { floor: 0.17, kneel: 0.07, lie: 0.32 } as const
/** How it is looked at otherwise. */
const UPRIGHT = new THREE.Spherical().setFromVector3(VISITOR.clone().sub(new THREE.Vector3(0, 0, 1))).phi
const onFloor = (seen: (top: number, down: number, across: number) => View) => ({ floor: seen(-54, -172, 112), kneel: seen(-18, -172, 96), lie: seen(-92, -186, 212) })

/** The same between the views, where a wheel or two fingers have taken it. */
function levelAt(distance: number, { near, talk, waist, whole, dance }: Record<Place, View>) {
  const [from, to] = distance < talk.distance ? [near, talk] : distance < waist.distance ? [talk, waist] : distance < whole.distance || dance.distance <= whole.distance ? [waist, whole] : [whole, dance]
  return THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(distance, from.distance, to.distance), from.distance, to.distance, from.level, to.level)
}

/** The pictures of it that stand in while it is on its way, in their own pixels: `PICTURES` in server/voice/app.py takes no others. */
const STILLS = { wide: { width: 2160, height: 1200 }, tall: { width: 1088, height: 1292 } }

/** Takes them of the portrait as it stands, as `npm run stills` does of the one that is built: from straight ahead, before it has moved, and with nothing behind it. The wide one is wider, for clothes can be, and an arm that is up. */
function photograph({ gl, scene, camera }: RootState, pose?: Life['pose']) {
  const [ratio, size, nod, breath] = [gl.getPixelRatio(), gl.getSize(new THREE.Vector2()), MOVE.nod.value.clone(), MOVE.breath.value]
  const lamps = shading(scene)
  const beside = scene.getObjectByName(BESIDE) as THREE.DirectionalLight
  const lit = beside.intensity
  MOVE.nod.value.identity()
  MOVE.breath.value = beside.intensity = 0
  pose?.(menFace(), VISITOR)
  lamps.forEach((lamp) => {
    reach(lamp, false)
    lamp.shadow.autoUpdate = false
    lamp.shadow.needsUpdate = true
  })
  gl.shadowMap.needsUpdate = true
  gl.setPixelRatio(1)
  const take = ({ width, height }: Size, distance: number, lift: number) => {
    const lens = new THREE.PerspectiveCamera(FOV, width / height, 5, 2400)
    lens.position.copy(VISITOR).sub(MIDDLE).setLength(distance).add(MIDDLE)
    lens.lookAt(MIDDLE)
    lens.setViewOffset(width, height, 0, lift, width, height)
    gl.setSize(width, height, false)
    gl.render(scene, lens)
    // Before anything else is drawn on that canvas, which keeps nothing.
    const paper = Object.assign(document.createElement('canvas'), { width, height })
    paper.getContext('2d')!.drawImage(gl.domElement, 0, 0)
    return new Promise<Blob>((resolve, reject) => paper.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no picture')))))
  }
  // As .men-still in styles/components.css lays them: the tall one is 42.2 centimetres across, and the hair begins so far from its top.
  const { width, height } = STILLS.tall
  const cm = width / 42.2
  const taken = Promise.all([take(STILLS.wide, DISTANCE * Math.max(1, ROOM.up / HATTED_UP), 0), take(STILLS.tall, height / SEEN / cm, height * (0.5 - TOP / 760) - ROOM.up * cm)])
  // And as it was, before anybody has seen that.
  MOVE.nod.value.copy(nod)
  MOVE.breath.value = breath
  beside.intensity = lit
  gl.setPixelRatio(ratio)
  gl.setSize(size.x, size.y, false)
  gl.render(scene, camera)
  return taken
}
/** What the camera looks at from near. */
const MIDDLE = new THREE.Vector3(0, 0, 1)
/** The lamp that goes with the camera. */
const BESIDE = 'beside'
/** The lamps that things cast shadows from. */
const shading = (scene: THREE.Scene) => scene.children.filter((it): it is THREE.DirectionalLight => it instanceof THREE.DirectionalLight && it.castShadow)

const ON_GLASS = new THREE.Vector3()
const ON_SCREEN = new THREE.Vector2()
const POKE = new THREE.Raycaster()

/** What is done with all of it. */
const WHOLE = /^(?:turn|sit|stand|face(?:left|right|back)|front|bow|bend|squat|jump|walk|run|back|leg|rightleg|legback.*|legdown|kick.*|aside.*|step.*|tiptoe|astride|lean.*|breathe|.*hand_\w*(?:knee|foot))$/
/** And with arms that need more room than words do. */
const HIGH = /^(?:right|left|hands|rightforth|leftforth|forth|hips|behind|flex|salute|.*hand_\w*(?:hip|back|crown|nape))$/
const BENEATH: ReadonlySet<string> = new Set<Under>(['high', 'all', 'broad', 'spread', 'floor', 'kneel', 'lie'])
const BROAD = /^(?:wide|rightside|leftside)$/
/** From where that is seen best, if it asks for more than a talk does. */
function showing(talks: boolean): Place | Under | null {
  const { act, stands, faces, holds } = doingNow()
  if (act && isDance(act)) return 'dance'
  const all = [...(act ? [act] : []), ...Object.values(holds)]
  const [broad, high] = [BROAD, HIGH].map((those) => all.some((one) => those.test(one)))
  if (stands === 'lie') return stands
  if (stands === 'floor' || stands === 'kneel') return broad ? 'spread' : !high ? stands : stands === 'floor' ? 'kneel' : 'all'
  if (all.some((one) => WHOLE.test(one)) || (faces !== 'front' && !talks)) return broad || high ? 'spread' : talks ? 'all' : 'whole'
  if (broad) return 'broad'
  if (high) return 'high'
  return talks || (act && act !== 'shift') ? 'talk' : null
}
const STAND_AT = new THREE.Vector3()
/** Halfway along whoever lies. */
const MIDDLE_AT = WAIST_AT.clone().setY(-64)

/** Every lamp's shadow at once. */
const ALL = Infinity
/** How many lamps' shadows are out of date, and whose turn it is. */
const SHADOWS = { due: 0, next: 0 }

function Person({ tier, sparse, posed, shown, onReady, onHold }: { sparse: boolean; posed: boolean; onHold: () => void } & Pick<MenSceneProps, 'tier' | 'shown' | 'onReady'>) {
  const get = useThree((state) => state.get)
  const [figure, setFigure] = useState<Figure | null>(null)
  const [life, setLife] = useState<Life | null>(null)
  const [failure, setFailure] = useState<unknown>(null)
  // As its owner has it, it is shown with everything on; as it was built, what it can wear comes after.
  const [kept] = useState(() => keptLook() !== null)
  const worn = shown || kept
  const alive = shown || (kept && menBase().face !== 'calm')
  useEffect(() => {
    let made: Figure | null = null
    let gone = false
    const { gl, camera, scene } = get()
    createFigure(sparse ? 'sparse' : tier, gl.capabilities.getMaxAnisotropy())
      .then(async (next) => {
        made = next
        if (gone) return next.dispose()
        // A card that has never seen these shaders takes a second over them, and the page would stand still for it: here
        // they are made side by side, out of its way.
        const compile = () => gl.compile(next.root, camera, scene)
        compile()
        shadowsToo(gl, next.root, compile)
        await primed(gl, () => gone)
        if (!gone) setFigure(next)
      })
      .catch((error: unknown) => !gone && setFailure(error))
    return () => {
      gone = true
      made?.dispose()
    }
  }, [tier, sparse, get])
  // Only once the figure is in the room: asked for any sooner, a frame without it can use the shadows up.
  useLayoutEffect(() => {
    if (!figure) return
    const { gl, scene, invalidate } = get()
    // Shadows turn with the head (menMove.ts), so they are drawn once and kept until the face changes.
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    invalidate()
    if (!kept) requestAnimationFrame(() => requestAnimationFrame(onReady))
    return roomed(scene, figure.root)
  }, [figure, kept, get, onReady])
  // It comes to life once it is there to be seen. If that fails it is the portrait it was, which is no reason to take it away.
  const enlivened = useRef<Promise<void>>(undefined)
  useEffect(() => {
    if (!figure || !alive) return
    let gone = false
    const { gl, camera, scene } = get()
    const made = createLife(figure)
    enlivened.current = made
      .then(async (next) => {
        gl.compile(figure.root, camera, scene)
        await primed(gl, () => gone)
        if (!gone) setLife(next)
        // Last of all, so that whoever looks for a moment before they press need not wait.
        if (!posed && canTalk()) menSpeechFile().catch(() => {})
      })
      .catch((error: unknown) => console.warn(error))
    if (!posed)
      readyToTalk(async () => {
        // At once, and not only when there is a face to learn it.
        menSpeechFile().catch(() => {})
        await (await made).learnToTalk()
        await enlivened.current
      })
    return () => {
      gone = true
      readyToTalk(null)
    }
  }, [figure, alive, posed, get])
  /** What it was posed for last, where nothing moves, or not yet. */
  const posedFor = useRef<MenChoice | null>(null)
  useEffect(() => {
    if (!life || !posed) return
    const { invalidate } = get()
    posedFor.current = null
    invalidate()
    return onMenChoice(() => invalidate())
  }, [life, posed, get])
  const touch = useRef<Touch | null>(null)
  /** Whether the lamps' shadows are of all of the person. */
  const whole = useRef({ far: false, wide: 58 })
  // What is worn comes after the face: the top of the jumper is there from the start, and all of it takes that one's place.
  useEffect(() => {
    if (!figure || !worn) return
    const { gl, camera, scene, controls, invalidate } = get()
    const compile = async (root: THREE.Object3D, gone: () => boolean) => {
      const all = () => gl.compile(root, camera, scene)
      all()
      shadowsToo(gl, root, all)
      await primed(gl, gone)
    }
    const changed = () => {
      SHADOWS.due = ALL
      invalidate()
    }
    const cover = (neck: Neck) => {
      adorned.cover(neck)
      hands.cover(neck.cloth)
    }
    const undress = keepDressed(figure, { anisotropy: gl.capabilities.getMaxAnisotropy(), small: tier === 'low', compile, cover }, changed)
    const adorned = keepAdorned(figure, compile, changed)
    const hands = touching({ figure, adorned, stage: gl.domElement, camera: camera as THREE.PerspectiveCamera, orbit: controls as unknown as Orbit, onHold, changed: invalidate })
    touch.current = hands
    return () => {
      undress()
      touch.current = null
      hands.stop()
      adorned.stop()
    }
  }, [figure, worn, tier, onHold, get])
  useEffect(() => {
    if (!figure || !kept || shown) return
    let gone = false
    void Promise.all([menSettled(dressedFirst() ? undefined : 'clothes'), enlivened.current]).then(() => {
      get().invalidate()
      requestAnimationFrame(() => requestAnimationFrame(() => !gone && onReady()))
    })
    return () => {
      gone = true
    }
  }, [figure, kept, shown, get, onReady])
  const acts = useRef<Acts | null>(null)
  useEffect(() => {
    if (!figure || !shown) return
    return onSitting(async () => {
      await menSettled()
      // Whoever dances or sits stands up for it, and lets the arms hang.
      if (!STAND.still) {
        acts.current?.ask([])
        acts.current?.ask([])
        for (let i = 0; i < 80 && !STAND.still; i++) await new Promise((done) => setTimeout(done, 100))
        await new Promise((done) => setTimeout(done, 600))
      }
      const hands = touch.current!
      const { up, down: chin } = ROOM
      const done = await hands.keep()
      const [wide, tall] = await photograph(get(), life?.pose)
      whole.current.far = false
      posedFor.current = null
      SHADOWS.due = ALL
      get().invalidate()
      return { ...done, up, chin, wide, tall, stays: hands.stays }
    })
  }, [figure, shown, life, get])
  // What it does with arms and legs is sent for when somebody asks for it, talks with it, or has only looked at it for a while.
  useEffect(() => {
    if (!figure || !shown || posed) return
    let gone = false
    let coming: Promise<void> | undefined
    const { scene } = get()
    const learn = () =>
      (coming ??= import('./menActs').then(
        ({ createActs }) => void (gone || (acts.current = createActs(scene, figure.root))),
        (error: unknown) => {
          console.warn(error)
          coming = undefined
        },
      ))
    onAsked((all: readonly Act[]) => {
      if (!acts.current) all.filter(isDance).forEach(menDanceAhead)
      void learn().then(() => acts.current?.ask(all))
    })
    const soon = window.setTimeout(learn, 12_000)
    const deaf = onVoice(() => void (voiceNow().state !== 'off' && learn()))
    return () => {
      gone = true
      clearTimeout(soon)
      deaf()
      onAsked(null)
      acts.current?.stop()
      acts.current = null
    }
  }, [figure, shown, posed, get])
  const pointed = useRef({ x: 0, y: 0, for: 0, at: new THREE.Vector3() })
  /** Where a finger is on the glass. */
  const finger = useRef<{ nx: number; ny: number } | null>(null)
  useEffect(() => {
    const stage = get().gl.domElement
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && e.isPrimary) finger.current = { nx: (e.clientX / window.innerWidth) * 2 - 1, ny: 1 - (e.clientY / window.innerHeight) * 2 }
    }
    const moved = (e: PointerEvent) => finger.current && down(e)
    const up = (e: PointerEvent) => {
      if (e.isPrimary) finger.current = null
    }
    stage.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', moved)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      stage.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', moved)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [get])
  useFrame(({ camera, gl, scene }, delta) => {
    const lamps = shading(scene)
    // From near the shadows are the head's and the shoulders'; from farther they are all of the person's, and coarser.
    const far = camera.position.length() > 110
    // On the floor it is as long as it was high.
    const wide = doingNow().stands === 'lie' ? 110 : 58
    if (far !== whole.current.far || wide !== whole.current.wide) {
      whole.current = { far, wide }
      lamps.forEach((lamp) => reach(lamp, far, wide))
      SHADOWS.due = ALL
    }
    // The frame after a choice, for by then the camera is where the choice sends it, and is looked at there.
    const waits = posed || !shown
    if (life && waits && posedFor.current !== menChoice()) {
      posedFor.current = menChoice()
      life.pose(menFace(), camera.position)
      SHADOWS.due = ALL
    }
    const does = waits ? null : acts.current
    if (does?.live(delta)) SHADOWS.due = Math.max(SHADOWS.due, lamps.length)
    if (life && !waits) {
      // Whoever moves the mouse is followed with the eyes, and looked in the face again when it rests, and all the while the two of them talk.
      const last = pointed.current
      last.for = pointer.nx === last.x && pointer.ny === last.y ? last.for - delta : 2.5
      last.x = pointer.nx
      last.y = pointer.ny
      asSeen(last.at.copy(camera.position))
      if (voiceNow().state === 'off' && pointer.active && pointer.inside && !pointer.isTouch && last.for > 0) {
        // What they point to is on the glass between the two of them. Over the face itself, that is still in their eyes.
        const { z } = ON_GLASS.copy(EYES_AT).project(camera)
        last.at.lerp(ON_GLASS.set(last.x, last.y, z).unproject(camera), 0.43)
      }
      // What is in a hand, or flies, is looked at before that.
      const seen = touch.current?.seen
      const looks = does?.look()
      if (seen) last.at.copy(seen)
      else if (looks) last.at.set(...looks)
      // A pointer or a finger that gets near its eyes might get into them.
      const by = finger.current ?? (pointer.active && pointer.inside && !pointer.isTouch ? pointer : null)
      if (by) POKE.setFromCamera(ON_SCREEN.set(by.nx, by.ny), camera)
      if (life.live(delta, { at: last.at, face: does && menFace() === 'calm' ? does.face() : menFace(), poke: by && !seen && STAND.still ? POKE.ray : null, bow: does?.head(), lids: does?.lids(), mien: does?.mien(), told: does !== null && menFace() === 'calm' })) SHADOWS.due = Math.max(SHADOWS.due, lamps.length)
    }
    touch.current?.acts(does?.limbs() ?? null)
    if (touch.current?.live(delta, waits)) SHADOWS.due = waits ? ALL : Math.max(SHADOWS.due, lamps.length)
    // The shadows of what changes: one lamp's each frame in turn, for all of them at once are the most this scene can ask.
    if (SHADOWS.due <= 0 || !lamps.length) return
    const all = SHADOWS.due === ALL
    SHADOWS.due = all ? 0 : SHADOWS.due - 1
    SHADOWS.next = (SHADOWS.next + 1) % lamps.length
    lamps.forEach((lamp, i) => {
      lamp.shadow.autoUpdate = false
      lamp.shadow.needsUpdate = all || i === SHADOWS.next
    })
    gl.shadowMap.needsUpdate = true
  })
  // Thrown while drawing, it reaches the boundary round the scene, which leaves the words.
  if (failure) throw failure
  return figure && <primitive object={figure.root} />
}

/** The key lamp is a wide one: its shade has a soft edge because it falls from several places at once. */
const LAMP = [[0, 0], [-15, 6], [13, -7], [-4, 15]] as const

/** The shadow of a lamp: the head and the shoulders, seen from it. */
const SHADE = {
  castShadow: true,
  'shadow-mapSize': [1024, 1024] as [number, number],
  'shadow-radius': 5,
  'shadow-bias': -0.0006,
  'shadow-normalBias': 0.1,
  'shadow-camera-left': -24,
  'shadow-camera-right': 24,
  'shadow-camera-top': 20,
  'shadow-camera-bottom': -28,
  'shadow-camera-near': 20,
  'shadow-camera-far': 110,
}

/** How much of the person a lamp's shadow takes in. */
function reach(lamp: THREE.DirectionalLight, whole: boolean, wide = 58) {
  const { camera } = lamp.shadow
  const middle = whole ? WAIST : 0
  lamp.position.setY(lamp.position.y - lamp.target.position.y + middle)
  lamp.target.position.setY(middle)
  lamp.target.updateMatrixWorld()
  Object.assign(camera, whole ? { left: -wide, right: wide, top: 100, bottom: -100, near: -160, far: 330 } : { left: -24, right: 24, top: 20, bottom: -28, near: 20, far: 110 })
  camera.updateProjectionMatrix()
  lamp.shadow.radius = whole ? 2 : 5
  lamp.shadow.normalBias = whole ? 0.25 : 0.1
  lamp.shadow.bias = whole ? -0.0003 : -0.0006
}

/** The floor, of which nothing is seen but the shade on it: under the shoes, and what the lamps cast. */
function Floor() {
  const material = useMemo(() => {
    const made = new THREE.ShadowMaterial({ transparent: true, depthWrite: false })
    made.onBeforeCompile = (shader) => {
      shader.uniforms.lying = LYING
      shader.uniforms.shoe = SHOES
      shader.uniforms.under = UNDER.from
      shader.uniforms.low = UNDER.low
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = vec2(position.x, -position.y);')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vOn;\nuniform vec4 lying[3], shoe[2], under;\nuniform float low;')
        .replace(
          'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',
          /* glsl */ `
          float shoes = 0.0;
          for (int i = 0; i < 2; i++) { vec2 off = vOn - shoe[i].xy, on = vec2(cos(shoe[i].z), sin(shoe[i].z)), from = vec2(off.x * on.x - off.y * on.y, off.x * on.y + off.y * on.x) / vec2(9.0, 17.0); shoes += shoe[i].w * exp(-dot(from, from)); }
          vec2 along = under.zw - under.xy, off = vOn - under.xy;
          off -= along * clamp(dot(off, along) / max(dot(along, along), 1e-4), 0.0, 1.0);
          float body = exp(-dot(off, off) / mix(2600.0, 520.0, low));
          float rest = 1.0;
          for (int i = 0; i < 3; i++) { vec2 from = (vOn - lying[i].xy) / lying[i].z; rest *= 1.0 - (lying[i].w > 0.0 ? lying[i].w * exp(-dot(from, from)) : 0.0); }
          float shade = 1.0 - rest * (1.0 - 0.62 * min(1.0, shoes)) * (1.0 - mix(0.3, 0.6, low) * body) * (1.0 - 0.14 * (1.0 - getShadowMask()) * smoothstep(150.0, 10.0, length(vOn)));
          gl_FragColor = vec4(vec3(0.0), shade);`,
        )
    }
    return made
  }, [])
  const mesh = useRef<THREE.Mesh>(null)
  useFrame(() => void mesh.current?.position.setY(GROUND.y))
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} material={material} receiveShadow renderOrder={-1}>
      <circleGeometry args={[210, 48]} />
    </mesh>
  )
}

/** The lamp that goes with the camera, coming up as it leaves the front, where the others already are. */
function SideLamp() {
  const lamp = useRef<THREE.DirectionalLight>(null)
  useFrame(({ camera }) => {
    if (!lamp.current) return
    const azimuth = finite(Math.atan2(camera.position.x, camera.position.z))
    carried(azimuth, lamp.current.position)
    lamp.current.intensity = 1.7 * THREE.MathUtils.smoothstep(Math.abs(azimuth), 0.25, 1.5)
  })
  return <directionalLight ref={lamp} name={BESIDE} intensity={0} color="#fffdfa" />
}

const TOUCHES = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE }

/** The camera is what moves: a slow sway until somebody takes hold of it, and as far off as they choose. */
function Turn({ still, posed, reducedMotion, shown, onHold, onFrame }: { still: boolean; posed: boolean; onHold: () => void } & Pick<MenSceneProps, 'reducedMotion' | 'shown' | 'onFrame'>) {
  const controls = useRef<Controls>(null)
  const { camera, gl, size, invalidate } = useThree()
  // The numbers and not `size`, which is another object each time the page is drawn again, though the window is as it was.
  const { width, height } = size
  // Not until the picture it comes in place of, taken from straight ahead, is out of sight.
  const time = useRef(-1)
  /** How far it goes round by itself: hardly, for whoever it talks with. */
  const swing = useRef(1)
  /** What the views leave room for: on its way to what they have on. */
  const room = useRef<Room>({ ...ROOM, sheet: 0 })
  const sheet = useRef(0)
  const frames = useRef(framesFor({ width, height }, { ...ROOM, sheet: 0 }))
  /** The view it stands in, and how far off it is on its way to, if it is. */
  const view = useRef<MenChoice['view']>('near')
  const going = useRef<number | null>(null)
  /** What it stands back for meanwhile, if whoever looks has not gone where they like since: its hands, or all of it. And how far down it has sat. */
  const steps = useRef<{ for: Place | Under | null; left: boolean; since: number }>({ for: null, left: false, since: 0 })
  const sunk = useRef(new THREE.Vector3())
  /** For how many seconds yet it goes up or down to where that is seen from. */
  const tips = useRef(0)
  const [lay, standAt] = useMemo(() => {
    const lay = () => {
      const { lift, views } = (frames.current = framesFor({ width, height }, room.current))
      ;(camera as THREE.PerspectiveCamera).setViewOffset(width, height, 0, lift, width, height)
      if (controls.current) Object.assign(controls.current, { minDistance: views.near.distance * 0.42, maxDistance: views.far.distance })
    }
    const standAt = (distance: number) => {
      const target = controls.current?.target
      if (!target) return
      camera.position.sub(target)
      target.set(sunk.current.x, levelAt(distance, frames.current.views) + sunk.current.y, 1 + sunk.current.z)
      camera.position.setLength(distance).add(target)
    }
    return [lay, standAt]
  }, [camera, width, height])
  useEffect(() => {
    // Another shape of window: the same view, from where it is seen as it should be.
    room.current.sheet = sheet.current = sheetNow()
    lay()
    going.current = null
    standAt(frames.current.views[view.current].distance)
    invalidate()
    return onMenChoice(() => {
      const next = menChoice().view
      if (next === view.current) return
      view.current = next
      steps.current.left = true
      going.current = frames.current.views[next].distance
      if (posed) {
        standAt(going.current)
        going.current = null
      }
      invalidate()
    })
  }, [lay, standAt, posed, invalidate])
  useEffect(
    () =>
      onMenSheet(() => {
        sheet.current = sheetNow()
        invalidate()
      }),
    [invalidate],
  )
  // On its way it can be turned, but whoever zooms wants it where they are.
  useEffect(() => {
    const stage = gl.domElement
    const stop = (event: Event) => {
      if (event.type === 'wheel' || (event as TouchEvent).touches.length > 1) {
        going.current = null
        steps.current.left = true
      }
    }
    stage.addEventListener('wheel', stop, { passive: true })
    stage.addEventListener('touchstart', stop, { passive: true })
    return () => {
      stage.removeEventListener('wheel', stop)
      stage.removeEventListener('touchstart', stop)
    }
  }, [gl])
  useFrame((_, raw) => {
    const orbit = controls.current
    if (!orbit) return
    const delta = finite(Math.min(raw, 0.25), 0)
    const stood = steps.current
    const { stands } = doingNow()
    // Where it does nothing there is nothing to step back for, nor while there is only a bust of it.
    const shows = posed || !GROUND.stands ? null : showing(voiceNow().state !== 'off')
    // Back again only a moment after, for one thing often follows another.
    stood.since = shows === stood.for ? 0 : stood.since + delta
    if (shows && (!stood.for || shows !== 'talk') ? shows !== stood.for : stood.since > 1) {
      if ([stood.for, shows].some((one) => one && one in STEEP)) tips.current = 3
      Object.assign(stood, { for: shows, left: false, since: 0 })
      const { views } = frames.current
      const own = views[view.current].distance
      // Whoever already stands farther off sees it all from there.
      going.current = shows ? Math.max(own, views[shows].distance) : own
    }
    // Whoever sits is looked at lower down, and a dancer is followed from side to side.
    const down = STAND_AT.copy(stands === 'lie' ? MIDDLE_AT : WAIST_AT).applyMatrix4(STAND.matrix).sub(WAIST_AT)
    if (stood.for === 'dance') down.set(down.x, 0, 0)
    else if (stood.for && BENEATH.has(stood.for)) {
      // These two are looked at higher up than the others are from there, unless somebody stands farther off already.
      const { views } = frames.current
      const { distance, level } = views[stood.for]
      const own = views[view.current].distance
      // No lower than it is far enough off for: the head stays in the picture on the way.
      const gone = going.current === null ? 1 : THREE.MathUtils.clamp((camera.position.distanceTo(orbit.target) - own) / (distance - own), 0, 1)
      down.set(stands === 'lie' ? down.x : 0, own > distance ? 0 : (level - levelAt(distance, views)) * finite(gone, 1), stands === 'lie' ? down.z : 0)
    } else if (stands !== 'sit' || stood.for === 'whole') down.setScalar(0)
    const { x: aside, y: was } = sunk.current
    sunk.current.lerp(down, 1 - Math.exp((stood.for && stood.for !== 'dance' ? -3 : -7) * delta))
    const sinks = Math.abs(sunk.current.y - was) + Math.abs(sunk.current.x - aside) > 0.004
    const has = room.current
    if (has.up !== ROOM.up || has.down !== ROOM.down || has.sheet !== sheet.current) {
      // A photographer steps back for a hat, or when a sheet comes up before them, unless they have been told where to stand.
      const inView = going.current === null && !stood.for && Math.abs(camera.position.distanceTo(orbit.target) / frames.current.views[view.current].distance - 1) < 0.02
      const much = posed || !shown ? 1 : 1 - Math.exp(-3.4 * delta)
      const towards = (from: number, to: number) => (Math.abs(to - from) < 0.02 ? to : from + (to - from) * much)
      room.current = { up: towards(has.up, ROOM.up), down: towards(has.down, ROOM.down), sheet: towards(has.sheet, sheet.current) }
      lay()
      const { distance } = frames.current.views[view.current]
      if (inView) standAt(distance)
      else if (going.current !== null && !stood.for) going.current = distance
    }
    const { views } = frames.current
    const at = camera.position.distanceTo(orbit.target)
    if (going.current !== null) {
      const distance = going.current * Math.exp(Math.log(at / going.current) * Math.exp(-3.4 * delta))
      const there = Math.abs(distance / going.current - 1) < 0.002
      standAt(there ? going.current : distance)
      if (there) going.current = null
    } else if (sinks || Math.abs(orbit.target.y - sunk.current.y - levelAt(at, views)) > 0.01) standAt(at)
    // Whoever lies is looked down at, for as long as it takes to step there, and then turned as anybody likes.
    if ((tips.current -= delta) > 0) {
      const steep = UPRIGHT * (1 - (stood.for && stood.for in STEEP ? STEEP[stood.for as keyof typeof STEEP] : 0))
      orbit.setPolarAngle(orbit.getPolarAngle() + (steep - orbit.getPolarAngle()) * (1 - Math.exp(-3 * delta)))
    }
    // Never from under the floor.
    orbit.maxPolarAngle = Math.min(Math.PI * 0.6, Math.acos(Math.max(-1, (GROUND.y + 6 - orbit.target.y) / at)))
    if (still || !shown) return
    time.current += delta
    swing.current += ((voiceNow().state === 'off' && !steps.current.for ? 1 : 0.12) - swing.current) * (1 - Math.exp(-1.6 * delta))
    orbit.setAzimuthalAngle(Math.sin(Math.max(0, time.current) * 0.28) * 0.5 * swing.current)
  })
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping={!reducedMotion}
      dampingFactor={0.06}
      rotateSpeed={0.55}
      zoomSpeed={1.4}
      // The page is not moved by two fingers, and what they were not meant to turn they did not turn either (menHold.ts).
      touches={TOUCHES}
      minPolarAngle={Math.PI * 0.32}
      onStart={onHold}
      onChange={() => {
        const { views } = frames.current
        const near = views.near.distance
        const at = camera.position.distanceTo(controls.current!.target)
        onFrame(at < near * 0.85 ? 'close' : at > near * 1.2 ? 'away' : 'portrait')
        if (going.current !== null || (steps.current.for && !steps.current.left)) return
        // Come or gone by hand, it is in whichever view it is nearest to.
        const off = (name: MenChoice['view']) => Math.abs(Math.log(at / views[name].distance))
        const nearest = CHOICES.view.reduce<MenChoice['view']>((best, name) => (off(name) < off(best) ? name : best), 'near')
        if (nearest === view.current) return
        view.current = nearest
        chooseMen({ view: nearest })
      }}
    />
  )
}

export default function MenScene({ tier, reducedMotion, shown, onReady, onFrame }: MenSceneProps) {
  // No card at all, only the processor: half the pixels each way, no shadows, and a fifth of the hair.
  const drawnByHand = gpuClass() === 'software'
  useState(() => {
    beginFigure(drawnByHand ? 'sparse' : tier)
    if (keptLook()) sendAhead(menBase())
  })
  const [most] = useState(() => (drawnByHand ? 0.5 : Math.min(window.devicePixelRatio, tier === 'low' ? 1.5 : 2)))
  const [dpr, setDpr] = useState(most)
  /** How often more were asked for since something was last chosen: long hair can cost twice what short hair does. */
  const asked = useRef(0)
  useEffect(() => onMenChoice(() => void (asked.current = 0)), [])
  const [held, setHeld] = useState(false)
  const hold = useCallback(() => setHeld(true), [])
  // Once somebody has taken hold of it, it turns only by their hand.
  const still = reducedMotion || held
  // A person is not held still by it, though: they go on breathing. Drawn by the processor they would be a slide show.
  const posed = reducedMotion || drawnByHand
  const lamps = tier === 'high' ? 4 : tier === 'medium' ? 2 : 1
  const shade = tier === 'high' ? { ...SHADE, 'shadow-mapSize': [2048, 2048] as [number, number] } : SHADE
  return (
    <Canvas
      dpr={dpr}
      shadows={drawnByHand ? false : 'percentage'}
      frameloop={still && posed ? 'demand' : 'always'}
      camera={{ position: VISITOR.toArray(), fov: FOV, near: 5, far: 2400 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', stencil: false, toneMapping: THREE.LinearToneMapping, toneMappingExposure: 0.92 }}
    >
      {!posed && (
        <PerformanceMonitor
          onDecline={() => setDpr((now) => Math.max(Math.min(now, 1), now - 0.5))}
          // It may have been something else the machine was busy with. Asked twice, it is not asked again.
          onIncline={() => dpr < most && asked.current++ < 2 && setDpr((now) => Math.min(most, now + 0.5))}
        />
      )}
      {/* A photographer's room: a big soft lamp, a weaker one across from it, a strip behind. */}
      <Environment resolution={tier === 'low' ? 64 : 256} frames={1}>
        <color attach="background" args={['#4a4b4e']} />
        <Lightformer intensity={4.6} form="rect" position={[3.2, 3.4, 5]} scale={[3.4, 3.4, 1]} color="#ffffff" />
        <Lightformer intensity={2} form="rect" position={[-6, 0.6, 3]} scale={[4, 6, 1]} color="#dfe8f5" />
        <Lightformer intensity={1.6} form="rect" position={[-3, 3, -5]} scale={[1.5, 5, 1]} color="#eef3ff" />
        {/* A white board under the chin, as a photographer would hold one: without it the jaw and the neck run together. */}
        <Lightformer intensity={1.5} form="rect" position={[0.5, -5, 4]} scale={[8, 4, 1]} color="#ffffff" />
        <Lightformer intensity={1} form="rect" position={[0, 7, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[9, 9, 1]} color="#ffffff" />
      </Environment>
      {LAMP.slice(0, lamps).map(([x, y]) => (
        <directionalLight key={x} position={[KEY.x + x, KEY.y + y, KEY.z]} intensity={2.2 / lamps} color="#fffdfa" {...shade} />
      ))}
      <directionalLight position={FILL} intensity={0.8} color="#f4f7ff" />
      {/* From behind: without a shadow of its own it would shine through the head, on to the side of the nose. */}
      <directionalLight position={RIM} intensity={0.8} color="#eaf1ff" {...shade} />
      <SideLamp />
      <Floor />
      <Person tier={tier} sparse={drawnByHand} posed={posed} shown={shown} onReady={onReady} onHold={hold} />
      <Turn still={still} posed={posed} reducedMotion={reducedMotion} shown={shown} onHold={hold} onFrame={onFrame} />
    </Canvas>
  )
}
