import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, OrbitControls, PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'
import { gpuClass, type DeviceTier } from '@/hooks/useDeviceTier'
import { finite } from '@/lib/scroll'
import { chooseMen, menChoice, onMenChoice, type MenChoice } from '@/lib/men'
import { pointer } from '@/lib/pointer'
import { KEY, carried, createFigure, type Figure } from './menFigure'
import { keepAdorned } from './menAdorn'
import { createLife, type Life } from './menLife'
import { GROUND, keepDressed } from './menWear'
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
 * As far as the head and shoulders need, at this field of view, whichever way the window is longer. No farther than
 * a person stands to talk, which is where the photographs were taken from: a long lens flattens a face, and widens it.
 */
const FOV = 38
const DISTANCE = 58
const distanceFor = (aspect: number) => DISTANCE * Math.max(1, 0.72 / aspect)

/** Half way up the person. */
const WAIST = -74
/** From how far each view is, in centimetres; in a tall window the buttons stand over the feet, and it is a step farther. */
const VIEWS: Record<MenChoice['view'], (aspect: number) => number> = {
  near: distanceFor,
  waist: (aspect) => Math.max(150, distanceFor(aspect) * 1.6),
  whole: (aspect) => (aspect < 1 ? 370 : 300),
  far: () => 1000,
}
/** What the camera turns about: the middle of the head, and lower from farther, so that the head stays where it is until all of the person is seen. */
const level = (distance: number, aspect: number) => {
  const from = Math.max(64, distanceFor(aspect))
  return Math.max(aspect < 1 ? WAIST - 13 : WAIST, -Math.max(0, distance - from) * Math.tan(THREE.MathUtils.degToRad(FOV / 2)))
}

/** Every lamp's shadow at once. */
const ALL = Infinity
/** How many lamps' shadows are out of date. */
const SHADOWS = { due: 0 }

function Person({ tier, sparse, posed, shown, onReady }: { sparse: boolean; posed: boolean } & Pick<MenSceneProps, 'tier' | 'shown' | 'onReady'>) {
  const get = useThree((state) => state.get)
  const [figure, setFigure] = useState<Figure | null>(null)
  const [life, setLife] = useState<Life | null>(null)
  const [failure, setFailure] = useState<unknown>(null)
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
    const { gl, invalidate } = get()
    // Shadows turn with the head (menMove.ts), so they are drawn once and kept until the face changes.
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    invalidate()
    requestAnimationFrame(() => requestAnimationFrame(onReady))
  }, [figure, get, onReady])
  // It comes to life once it is there to be seen. If that fails it is the portrait it was, which is no reason to take it away.
  useEffect(() => {
    if (!figure || !shown) return
    let gone = false
    const { gl, camera, scene } = get()
    createLife(figure)
      .then(async (next) => {
        gl.compile(figure.root, camera, scene)
        await primed(gl, () => gone)
        if (!gone) setLife(next)
      })
      .catch((error: unknown) => console.warn(error))
    return () => {
      gone = true
    }
  }, [figure, shown, get])
  useEffect(() => {
    if (!life || !posed) return
    const pose = () => {
      const { invalidate } = get()
      life.pose(menChoice().face)
      SHADOWS.due = ALL
      invalidate()
    }
    pose()
    return onMenChoice(pose)
  }, [life, posed, get])
  // What is worn comes after the face: the top of the jumper is there from the start, and all of it takes that one's place.
  useEffect(() => {
    if (!figure || !shown) return
    const { gl, camera, scene, invalidate } = get()
    const compile = async (root: THREE.Object3D, gone: () => boolean) => {
      gl.compile(root, camera, scene)
      await primed(gl, gone)
    }
    const changed = () => {
      SHADOWS.due = ALL
      invalidate()
    }
    const stops = [keepDressed(figure, { anisotropy: gl.capabilities.getMaxAnisotropy(), small: tier === 'low', compile }, changed), keepAdorned(figure, compile, changed)]
    return () => stops.forEach((stop) => stop())
  }, [figure, shown, tier, get])
  const whole = useRef(false)
  const pointed = useRef({ x: 0, y: 0, for: 0 })
  useFrame(({ camera, gl, scene }, delta) => {
    const lamps = scene.children.filter((it): it is THREE.DirectionalLight => it instanceof THREE.DirectionalLight && it.castShadow)
    // From near the shadows are the head's and the shoulders'; from farther they are all of the person's, and coarser.
    const far = camera.position.length() > 110
    if (far !== whole.current) {
      whole.current = far
      lamps.forEach((lamp) => reach(lamp, far))
      SHADOWS.due = ALL
    }
    if (life && !posed) {
      // Whoever moves the mouse is followed with the eyes, and looked in the face again when it rests.
      const last = pointed.current
      last.for = pointer.nx === last.x && pointer.ny === last.y ? last.for - delta : 2.5
      last.x = pointer.nx
      last.y = pointer.ny
      const toward = pointer.active && pointer.inside && !pointer.isTouch && last.for > 0 ? last : null
      if (life.live(delta, { from: camera.position, toward, face: menChoice().face })) SHADOWS.due = Math.max(SHADOWS.due, lamps.length)
    }
    // The shadows of a face that changes: one lamp's each frame, for all of them at once are the most this scene can ask.
    if (SHADOWS.due <= 0 || !lamps.length) return
    const all = SHADOWS.due === ALL
    SHADOWS.due = all ? 0 : SHADOWS.due - 1
    lamps.forEach((lamp, i) => {
      lamp.shadow.autoUpdate = false
      lamp.shadow.needsUpdate = all || i === SHADOWS.due % lamps.length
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
function reach(lamp: THREE.DirectionalLight, whole: boolean) {
  const { camera } = lamp.shadow
  const middle = whole ? WAIST : 0
  lamp.position.setY(lamp.position.y - lamp.target.position.y + middle)
  lamp.target.position.setY(middle)
  lamp.target.updateMatrixWorld()
  Object.assign(camera, whole ? { left: -58, right: 58, top: 100, bottom: -100, near: -160, far: 330 } : { left: -24, right: 24, top: 20, bottom: -28, near: 20, far: 110 })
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
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = vec2(position.x, -position.y);')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vOn;')
        .replace(
          'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',
          /* glsl */ `
          float shoes = 0.0;
          for (int i = 0; i < 2; i++) { vec2 from = (vOn - vec2(i == 0 ? 17.5 : -17.5, 4.0)) / vec2(9.0, 17.0); shoes += exp(-dot(from, from)); }
          float body = exp(-dot(vOn, vOn) / 2600.0);
          float shade = 1.0 - (1.0 - 0.62 * min(1.0, shoes)) * (1.0 - 0.3 * body) * (1.0 - 0.14 * (1.0 - getShadowMask()) * smoothstep(150.0, 10.0, length(vOn)));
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
  return <directionalLight ref={lamp} intensity={0} color="#fffdfa" />
}

/** The camera is what moves: a slow sway until somebody takes hold of it, and as far off as they choose. */
function Turn({ still, posed, reducedMotion, shown, onHold, onFrame }: { still: boolean; posed: boolean; onHold: () => void } & Pick<MenSceneProps, 'reducedMotion' | 'shown' | 'onFrame'>) {
  const controls = useRef<Controls>(null)
  const { camera, gl, size, invalidate } = useThree()
  // Not until the picture it comes in place of, taken from straight ahead, is out of sight.
  const time = useRef(-1)
  const aspect = size.width / Math.max(1, size.height)
  /** The view it stands in, and how far off it is on its way to, if it is. */
  const view = useRef<MenChoice['view']>('near')
  const going = useRef<number | null>(null)
  const standAt = useMemo(
    () => (distance: number) => {
      const target = controls.current?.target
      if (!target) return
      camera.position.sub(target)
      target.set(0, level(distance, aspect), 1)
      camera.position.setLength(distance).add(target)
    },
    [camera, aspect],
  )
  useEffect(() => {
    // Another shape of window: the same view, from where it is seen as it should be.
    standAt(VIEWS[view.current](aspect))
    invalidate()
    return onMenChoice(() => {
      const next = menChoice().view
      if (next === view.current) return
      view.current = next
      going.current = VIEWS[next](aspect)
      if (posed) {
        standAt(going.current)
        going.current = null
      }
      invalidate()
    })
  }, [standAt, aspect, posed, invalidate])
  // On its way it can be turned, but whoever zooms wants it where they are.
  useEffect(() => {
    const stage = gl.domElement
    const stop = (event: Event) => {
      if (event.type === 'wheel' || (event as TouchEvent).touches.length > 1) going.current = null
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
    const at = camera.position.distanceTo(orbit.target)
    if (going.current !== null) {
      const distance = going.current * Math.exp(Math.log(at / going.current) * Math.exp(-3.4 * delta))
      const there = Math.abs(distance / going.current - 1) < 0.002
      standAt(there ? going.current : distance)
      if (there) going.current = null
    } else if (Math.abs(orbit.target.y - level(at, aspect)) > 0.01) standAt(at)
    // Never from under the floor.
    orbit.maxPolarAngle = Math.min(Math.PI * 0.6, Math.acos(Math.max(-1, (GROUND.y + 6 - orbit.target.y) / at)))
    if (still || !shown) return
    time.current += delta
    orbit.setAzimuthalAngle(Math.sin(Math.max(0, time.current) * 0.28) * 0.5)
  })
  const near = distanceFor(aspect)
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping={!reducedMotion}
      dampingFactor={0.06}
      rotateSpeed={0.55}
      zoomSpeed={1.4}
      minDistance={near * 0.42}
      maxDistance={VIEWS.far(aspect)}
      minPolarAngle={Math.PI * 0.32}
      onStart={onHold}
      onChange={() => {
        const at = camera.position.distanceTo(controls.current!.target)
        onFrame(at < near * 0.85 ? 'close' : at > near * 1.2 ? 'away' : 'portrait')
        if (going.current !== null) return
        // Come or gone by hand, it is in whichever view it is nearest to.
        const off = (name: MenChoice['view']) => Math.abs(Math.log(at / VIEWS[name](aspect)))
        const nearest = (Object.keys(VIEWS) as MenChoice['view'][]).reduce((best, name) => (off(name) < off(best) ? name : best))
        if (nearest === view.current) return
        view.current = nearest
        chooseMen({ view: nearest })
      }}
    />
  )
}

export default function MenScene({ tier, reducedMotion, shown, onReady, onFrame }: MenSceneProps) {
  // No card at all, only the processor: half the pixels each way, no shadows, and a third of the hair.
  const drawnByHand = gpuClass() === 'software'
  const [dpr, setDpr] = useState(() => (drawnByHand ? 0.5 : Math.min(window.devicePixelRatio, tier === 'low' ? 1.5 : 2)))
  const [held, setHeld] = useState(false)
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
      camera={{ position: [0, 0, DISTANCE], fov: FOV, near: 5, far: 2400 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', stencil: false, toneMapping: THREE.LinearToneMapping, toneMappingExposure: 0.92 }}
    >
      {!still && <PerformanceMonitor onDecline={() => setDpr((now) => Math.max(Math.min(now, 1), now - 0.5))} flipflops={2} />}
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
      <directionalLight position={[-40, 6, 30]} intensity={0.8} color="#f4f7ff" />
      {/* From behind: without a shadow of its own it would shine through the head, on to the side of the nose. */}
      <directionalLight position={[-22, 26, -40]} intensity={0.8} color="#eaf1ff" {...shade} />
      <SideLamp />
      <Floor />
      <Person tier={tier} sparse={drawnByHand} posed={posed} shown={shown} onReady={onReady} />
      <Turn still={still} posed={posed} reducedMotion={reducedMotion} shown={shown} onHold={() => setHeld(true)} onFrame={onFrame} />
    </Canvas>
  )
}
