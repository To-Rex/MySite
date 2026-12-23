import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { Object3D, PerspectiveCamera } from 'three'
import { appleGpu, gpuClass } from '@/hooks/useDeviceTier'
import { walkProgress } from '@/lib/evolution'
import type { ValleyQuality } from '@/lib/valley'
import type { Theme } from '@/theme/context'
import { createPost, type Post } from './evoPost'
import { DEPTH } from './evoScript'
import { leanShadowMaps } from './leanShadow'
import { caughtUp, primed, shadowsToo } from './readyAhead'
import { WALK_QUALITY, createWalk, walkDpr, type Walk } from './evoWalk'

/**
 * The long walk's canvas: one pinned, full-bleed scene that the page's scroll
 * runs from end to end.
 *
 * The scene itself is `evoWalk.ts` and what hangs off it; this file only gives
 * it a renderer, a frame loop and the number it follows. That number is read
 * here, off the DOM, every frame — not passed down through React — so the
 * camera is exactly where the scroll is on the frame it is drawn.
 */

/** The page's colours in each theme: the walk ends inside a screen that is showing the page. */
const PAPER = {
  dark: ['#070708', '#f4f3f0', '#dcc095'],
  light: ['#f7f5f1', '#121211', '#9a6b2a'],
} as const

/**
 * How the scene judges itself: over this many frames, if most were slower
 * than this, it gives up resolution — pixels are most of what it costs. Twice
 * at most, and not in the first moments after it starts or wakes, when the
 * frames that are slow are slow for other reasons.
 */
const JUDGE = { frames: 80, slow: 0.026, share: 0.6, settle: 2.5, steps: 2 }

export interface EvolutionSceneProps {
  quality: ValleyQuality
  theme: Theme
  /** The tall element whose scroll the walk follows. */
  wrapperRef: RefObject<HTMLElement | null>
  /** Whether to draw at all. A parked canvas costs nothing per frame. */
  active: boolean
}

interface StageProps extends Pick<EvolutionSceneProps, 'quality' | 'theme' | 'wrapperRef'> {
  onSlow: () => void
}

/** How long the walk waits for what is in shot before it is shown anyway, in milliseconds. */
const REVEAL_ANYWAY = 4000

function Stage({ quality, theme, wrapperRef, onSlow }: StageProps) {
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const dpr = useThree((state) => state.viewport.dpr)
  const walkRef = useRef<Walk | null>(null)
  const postRef = useRef<Post | null>(null)
  const judge = useRef({ seen: 0, slow: 0, awake: 0 })
  /**
   * Whether the programs the walk started with are built, whether the walk is
   * on show yet, and for how many frames in a row what is in shot has been
   * all there.
   */
  const show = useRef({ compiled: false, revealed: false, readyFrames: 0, reveal: () => {} })

  useEffect(() => {
    const post = WALK_QUALITY[quality].glow ? createPost(4) : null
    const walk = createWalk(quality)
    // The sun's and the fire's maps, before three makes its own with a colour
    // texture nothing reads (`leanShadow.ts`).
    leanShadowMaps(walk.root, gl)
    let gone = false
    // What the graphics card is to be got ready for, one thing after another,
    // the most wanted first: what the walk's first picture is waiting for, the
    // same things in its other lightings, the sets that come later, and last
    // what only has to be drawn once. (In one line the people of the cave
    // stood behind the whole of the city, and were not in the first picture.)
    // Each waits until the card is done with the last (`readyAhead.ts`),
    // because what it has to do the first time is long, and whatever is asked
    // of it meanwhile stops the page until it is over.
    type Job = () => Promise<void>
    const first: Job[] = []
    const soon: Job[] = []
    const builds: Job[] = []
    const draws: Job[] = []
    const next = () => first.shift() ?? soon.shift() ?? builds.shift() ?? draws.shift()
    let busy = false
    const work = async (): Promise<void> => {
      if (busy) return
      busy = true
      for (let job = next(); job && !gone; job = next()) {
        await job()
        await caughtUp(gl)
      }
      busy = false
    }
    const later = (job: () => void): number =>
      typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(job, { timeout: 400 }) : window.setTimeout(job, 60)
    // One small job at a time, when the page has nothing else to do: each
    // draws one set of the walk once into a corner of the frame, which is all
    // the graphics card needs to have it ready.
    const corner = (): void => {
      if (post) {
        post.target.scissorTest = true
        post.target.scissor.set(0, 0, 8, 8)
        gl.setRenderTarget(post.target)
        gl.render(scene, camera)
        gl.setRenderTarget(null)
        post.target.scissorTest = false
      } else {
        gl.setScissorTest(true)
        gl.setScissor(0, 0, 8, 8)
        gl.render(scene, camera)
        gl.setScissorTest(false)
      }
    }
    // Everything at first; after that, only what has come in since — not
    // everything again each time something does.
    const warm = (only?: Object3D): void => {
      if (gone) return
      for (const draw of walk.warmups(corner, only)) {
        draws.push(
          () =>
            new Promise((done) =>
              later(() => {
                if (!gone) draw()
                done()
              }),
            ),
        )
      }
      void work()
    }
    const build = (object: Object3D, wantedNow: boolean) => {
      // Once for each way the walk is lit, or the first frame out of the cave
      // would be spent building everything again for a sky with no fire in it:
      // the way it is lit now first.
      const now = walk.lightingNow()
      const lightings = [now]
      walk.rehearse((lighting) => lighting !== now && lightings.push(lighting))
      const built = lightings.map(
        (wanted) =>
          new Promise<void>((done) => {
            const line = !wantedNow ? builds : wanted === now ? first : soon
            line.push(async () => {
              const compile = () => gl.compile(object, camera, scene)
              // A program is built for what it is drawn into, and the glow
              // draws the scene into a frame of its own: compiled for the
              // screen it would only be compiled again, on the frame it was
              // first needed.
              gl.setRenderTarget(post?.target ?? null)
              walk.rehearse((lighting) => {
                if (lighting !== wanted) return
                compile()
                // (A shadow is drawn the same however the walk is lit.)
                if (wanted === now) shadowsToo(gl, object, compile)
              })
              gl.setRenderTarget(null)
              await primed(gl, () => gone)
              done()
            })
          }),
      )
      void work()
      return { inThisLight: built[0]!, all: Promise.all(built) }
    }
    // Something that has come in: built, then drawn once out of sight, and
    // only then let into shot (its promise is done when it is built). Until the
    // walk is shown, a mesh is what it is waiting for: that goes first, and is
    // let in as soon as it is built for the light the first picture is in.
    const compile = (object: Object3D, wantedNow = false) => {
      const { inThisLight, all } = build(object, wantedNow)
      const warmed = all.then(() => warm(object))
      return wantedNow ? inThisLight : warmed
    }
    // None of that where WebGL is drawn by the CPU. There a program is seconds
    // of the whole machine, and building every one of them ahead — for every
    // lighting, and then drawing each set once more — froze the page for most
    // of a minute on a CI runner, for a reader who had only stopped near the
    // walk and not gone into it. Each is built by the first frame that needs
    // it instead: slow, but only for someone looking at the walk.
    const ahead = gpuClass() !== 'software'
    walk.arrivals.arrived = ahead ? (object) => compile(object, !show.current.revealed) : undefined
    walkRef.current = walk
    postRef.current = post
    scene.add(walk.root)
    const shown = show.current
    shown.revealed = false
    shown.readyFrames = 0
    // Everything that exists already, while it is all still switched on:
    // from the first frame the walk hides whatever is out of shot. Nothing is
    // drawn until it is built — a frame drawn sooner waits for each program
    // it uses, on the main thread: with a reader already looking, that was
    // the page stopped for a quarter of a second.
    // The first frame waits only for the lighting it is drawn in — the fire,
    // at the start of the walk — and the other two are built behind it.
    shown.compiled = !ahead
    if (ahead) {
      const rect = wrapperRef.current?.getBoundingClientRect()
      const viewport = gl.domElement.clientHeight || window.innerHeight
      walk.frame(gl, camera as PerspectiveCamera, rect ? walkProgress(rect.top, rect.height, viewport) : 0, 0)
      const { inThisLight, all } = build(scene, true)
      void inThisLight.then(() => {
        shown.compiled = true
      })
      void all.then(() => warm())
    }

    // The city's sets, one to an idle moment, each compiled as it comes.
    // Where WebGL is drawn by the CPU, all of them now, as they always were
    // there: nothing is compiled ahead on such a machine, so each set added
    // later was another long wait for its programs in the middle of the
    // reader's scroll, where one wait, once, at the first frame is what the
    // walk has always cost there.
    const jobs = [...walk.later]
    let building = 0
    const buildNext = (): void => {
      building = 0
      if (gone) return
      const object = jobs.shift()?.()
      if (object && ahead) void compile(object)
      if (jobs.length > 0) building = later(buildNext)
    }
    if (ahead) building = later(buildNext)
    else for (const job of jobs.splice(0)) job()

    // Not shown until what is in shot is all there: the walk comes up whole,
    // out of the dark of the stage, rather than as a cave its people walk
    // into a moment later. With nobody looking, that is once it is in, built,
    // and drawn once out of sight by the warm-up; with somebody already
    // looking, the frame loop decides (below). And shown after a few seconds
    // whatever is in, for a machine that is slow to mesh is still better
    // looked at than not.
    const host = gl.domElement.closest<HTMLElement>('.evolution-scene')
    shown.reveal = () => {
      if (shown.revealed) return
      shown.revealed = true
      if (host) host.dataset.ready = ''
    }
    const since = performance.now()
    let watching = 0
    const watch = (): void => {
      watching = 0
      if (gone || shown.revealed) return
      const wrapper = wrapperRef.current
      const rect = wrapper?.getBoundingClientRect()
      const viewport = gl.domElement.clientHeight || window.innerHeight
      const p = rect ? walkProgress(rect.top, rect.height, viewport) : 0
      const warmed = shown.compiled && !busy
      if ((warmed && walk.readyAt(p)) || performance.now() - since > REVEAL_ANYWAY) shown.reveal()
      else watching = window.setTimeout(watch, 100)
    }
    watch()
    return () => {
      gone = true
      window.clearTimeout(watching)
      if (building) {
        if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(building)
        window.clearTimeout(building)
      }
      if (host) delete host.dataset.ready
      walk.arrivals.arrived = undefined
      scene.remove(walk.root)
      walk.dispose()
      post?.dispose()
      walkRef.current = null
      postRef.current = null
    }
  }, [gl, scene, camera, quality, wrapperRef])

  useEffect(() => {
    postRef.current?.resize(size.width * dpr, size.height * dpr)
  }, [size.width, size.height, dpr, quality])

  useEffect(() => {
    const [paper, ink, accent] = PAPER[theme]
    walkRef.current?.setPaper(paper, ink, accent)
  }, [theme, quality, scene])

  // At this priority the canvas no longer draws by itself: this is the one
  // place a frame is drawn, after the walk has moved everything in it.
  useFrame((state, delta) => {
    const walk = walkRef.current
    const wrapper = wrapperRef.current
    const shown = show.current
    if (!walk || !wrapper || !shown.compiled) return
    const rect = wrapper.getBoundingClientRect()
    // The stage is as tall as the canvas, which is what the wrapper travels past.
    const viewport = state.gl.domElement.clientHeight || window.innerHeight
    walk.frame(state.gl, state.camera as PerspectiveCamera, walkProgress(rect.top, rect.height, viewport), delta)
    const post = postRef.current
    if (post) post.render(state.gl, state.scene, state.camera, 1)
    else state.gl.render(state.scene, state.camera)

    // Drawn out of sight until what is in shot has been drawn whole a few
    // frames running: the driver makes each program ready on the first frame
    // it is drawn in, and that frame is better spent where nobody sees it.
    // Nor is the scene judged slow on frames nobody saw.
    const j = judge.current
    if (!shown.revealed) {
      shown.readyFrames = walk.readyAt(walk.beat.p) ? shown.readyFrames + 1 : 0
      if (shown.readyFrames >= 3) shown.reveal()
      j.awake = 0
      return
    }

    // A frame after a gap is the canvas waking, not the scene being slow.
    if (delta > 0.2) {
      j.seen = 0
      j.slow = 0
      j.awake = 0
      return
    }
    j.awake += delta
    if (j.awake < JUDGE.settle) return
    j.seen++
    if (delta > JUDGE.slow) j.slow++
    if (j.seen >= JUDGE.frames) {
      if (j.slow > JUDGE.frames * JUDGE.share) onSlow()
      j.seen = 0
      j.slow = 0
    }
  }, 1)
  return null
}

export default function EvolutionScene({ quality, theme, wrapperRef, active }: EvolutionSceneProps) {
  const q = WALK_QUALITY[quality]
  // The resolution the scene settled on, as the canvas's own prop: R3F puts
  // the prop back on every render, so a step down made from inside the scene
  // would last until the next one.
  const [steps, setSteps] = useState(0)
  const onSlow = useCallback(() => setSteps((n) => Math.min(JUDGE.steps, n + 1)), [])
  const scale = 0.8 ** steps
  const base = walkDpr(quality, appleGpu() === 'mobile')
  const dpr = typeof base === 'number' ? base * scale : ([base[0] * scale, base[1] * scale] as [number, number])
  return (
    <Canvas
      dpr={dpr}
      shadows={q.shadowMap ? 'percentage' : false}
      // The frameloop is a prop and nothing else, the way the hero's is: set
      // from inside the scene it does not survive the canvas's next render.
      frameloop={active ? 'always' : 'never'}
      camera={{ position: [-23, 1, -2], fov: 42, near: DEPTH.near, far: DEPTH.far }}
      gl={{ antialias: !q.glow, alpha: false, powerPreference: 'high-performance', stencil: false }}
      data-quality={steps ? `${quality}:dpr${steps}` : quality}
      // Full-bleed and pinned: R3F's own wrapper would otherwise take the
      // pointer for the whole of the walk.
      style={{ pointerEvents: 'none' }}
    >
      <Stage quality={quality} theme={theme} wrapperRef={wrapperRef} onSlow={onSlow} />
    </Canvas>
  )
}
