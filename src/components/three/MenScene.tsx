import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, OrbitControls, PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'
import { gpuClass, type DeviceTier } from '@/hooks/useDeviceTier'
import { finite } from '@/lib/scroll'
import { menChoice, onMenChoice } from '@/lib/men'
import { pointer } from '@/lib/pointer'
import { KEY, carried, createFigure, type Figure } from './menFigure'
import { createLife, type Life } from './menLife'
import { primed, shadowsToo } from './readyAhead'

interface MenSceneProps {
  tier: DeviceTier
  reducedMotion: boolean
  /** Whether the page has put it in the place of the picture. */
  shown: boolean
  onReady: () => void
  /** Told whenever the camera comes near enough for the face to need the whole window, and when it leaves again. */
  onNear: (near: boolean) => void
}

type Controls = React.ComponentRef<typeof OrbitControls>

/** The middle of the head: what the camera turns about. */
const TARGET = new THREE.Vector3(0, 0, 1)
/**
 * As far as the head and shoulders need, at this field of view, whichever way the window is longer. No farther than
 * a person stands to talk, which is where the photographs were taken from: a long lens flattens a face, and widens it.
 */
const FOV = 38
const DISTANCE = 58
const distanceFor = (aspect: number) => DISTANCE * Math.max(1, 0.72 / aspect)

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
      const { gl, invalidate } = get()
      life.pose(menChoice().face)
      gl.shadowMap.needsUpdate = true
      invalidate()
    }
    pose()
    return onMenChoice(pose)
  }, [life, posed, get])
  const stale = useRef(0)
  const pointed = useRef({ x: 0, y: 0, for: 0 })
  useFrame(({ camera, gl, scene }, delta) => {
    if (!life || posed) return
    // Whoever moves the mouse is followed with the eyes, and looked in the face again when it rests.
    const last = pointed.current
    last.for = pointer.nx === last.x && pointer.ny === last.y ? last.for - delta : 2.5
    last.x = pointer.nx
    last.y = pointer.ny
    const toward = pointer.active && pointer.inside && !pointer.isTouch && last.for > 0 ? last : null
    const lamps = scene.children.filter((it): it is THREE.DirectionalLight => it instanceof THREE.DirectionalLight && it.castShadow)
    if (life.live(delta, { from: camera.position, toward, face: menChoice().face })) stale.current = lamps.length
    // The shadows of a face that changes: one lamp's each frame, for all of them at once are the most this scene can ask.
    if (stale.current <= 0 || !lamps.length) return
    stale.current--
    lamps.forEach((lamp, i) => {
      lamp.shadow.autoUpdate = false
      lamp.shadow.needsUpdate = i === stale.current % lamps.length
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

/** The camera is what moves: a slow sway until somebody takes hold of it. */
function Turn({ still, reducedMotion, shown, onHold, onNear }: { still: boolean; onHold: () => void } & Pick<MenSceneProps, 'reducedMotion' | 'shown' | 'onNear'>) {
  const controls = useRef<Controls>(null)
  const { camera, size } = useThree()
  // Not until the picture it comes in place of, taken from straight ahead, is out of sight.
  const time = useRef(-1)
  const distance = distanceFor(size.width / Math.max(1, size.height))
  useEffect(() => {
    camera.position.sub(TARGET).setLength(distance).add(TARGET)
  }, [camera, distance])
  useFrame((_, delta) => {
    if (still || !shown || !controls.current) return
    time.current += finite(Math.min(delta, 0.25), 0)
    controls.current.setAzimuthalAngle(Math.sin(Math.max(0, time.current) * 0.28) * 0.5)
  })
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={TARGET}
      enablePan={false}
      enableDamping={!reducedMotion}
      dampingFactor={0.06}
      rotateSpeed={0.55}
      minDistance={distance * 0.42}
      maxDistance={distance * 1.15}
      minPolarAngle={Math.PI * 0.32}
      maxPolarAngle={Math.PI * 0.6}
      onStart={onHold}
      onChange={() => onNear(camera.position.distanceTo(TARGET) < distance * 0.85)}
    />
  )
}

export default function MenScene({ tier, reducedMotion, shown, onReady, onNear }: MenSceneProps) {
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
      camera={{ position: [0, 0, DISTANCE], fov: FOV, near: 5, far: 400 }}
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
      <Person tier={tier} sparse={drawnByHand} posed={posed} shown={shown} onReady={onReady} />
      <Turn still={still} reducedMotion={reducedMotion} shown={shown} onHold={() => setHeld(true)} onNear={onNear} />
    </Canvas>
  )
}
