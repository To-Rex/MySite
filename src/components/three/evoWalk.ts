import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  Object3D,
  SphereGeometry,
  Vector3,
  type Light,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three'
import type { ValleyQuality } from '@/lib/valley'
import type { CreatureDetail } from './creatures'
import { createCars } from './evoCars'
import { createCast } from './evoCast'
import { createCave } from './evoCave'
import { createCity } from './evoCity'
import { createPassers, createPond, createVillage } from './evoDressing'
import { createGrass } from './evoGrass'
import { HOME_FROM, footfallAt, type Footfall } from './evoHome'
import { createStairs } from './evoStairs'
import { createStudio } from './evoStudio'
import { WALK_DETAIL } from './evoDetail'
import { createTashkent } from './evoTashkent'
import { createSite } from './evoSite'
import { createTown, townTrees } from './evoTown'
import { createTrees } from './evoTrees'
import { createFurniture } from './evoFurniture'
import { createSkyline } from './evoSkyline'
import { createAir, makeRangeMaterial, makeSkyMaterial, type Air, type Arrivals } from './evoAir'
import { buildLand, buildRange, groundAt } from './evoLand'
import { createLandUniforms, makeLandMaterial, type LandUniforms } from './evoMaterials'
import { DEPTH, MOODS, cameraAt, lampsAt, lensFor, moodAt, skyAt, stageAt, sunShare, type Shot, type Sky, type Stage } from './evoScript'

/**
 * The long walk, as a thing that can be asked for a frame.
 *
 * Built by hand rather than as a tree of components: nearly everything in it
 * is driven from one number every frame, none of it is React state, and a
 * scene this size written as JSX is mostly refs. `createWalk` makes the world,
 * `frame` moves it to a point of the scroll, `dispose` takes it down.
 */

const finite = (value: number, fallback = 0): number => (Number.isFinite(value) ? value : fallback)

export interface WalkQuality {
  dpr: number | [number, number]
  /** 0 for no shadows. */
  shadowMap: number
  bump: number
  glow: boolean
  /** How finely the people and the animals are meshed. */
  people: CreatureDetail
  beasts: CreatureDetail
  /** How much of the fur and hair grown at that detail is drawn. */
  coat: number
  /** Cars on the street. */
  cars: number
  /** How many of its leaf cards each street tree gets, 0 to 1. */
  leaves: number
}

/**
 * The resolution the walk is drawn at. On an iPhone or iPad the middle level's
 * 1× is a third of the screen's own, stretched three times over: every blade
 * and every lock went soft. Apple's graphics keep a frame's pixels on the chip
 * while they draw it, so more of them costs them less than it does other
 * cards, and the scene still gives resolution up by itself if it has to.
 */
export function walkDpr(quality: ValleyQuality, appleMobile: boolean): WalkQuality['dpr'] {
  return quality === 'medium' && appleMobile ? [1, 1.5] : WALK_QUALITY[quality].dpr
}

export const WALK_QUALITY: Record<ValleyQuality, WalkQuality> = {
  low: { dpr: 1, shadowMap: 0, bump: 0, glow: false, ...WALK_DETAIL.low, coat: 0.55, cars: 10, leaves: 0.4 },
  medium: { dpr: 1, shadowMap: 1024, bump: 0.025, glow: false, ...WALK_DETAIL.medium, coat: 1, cars: 20, leaves: 0.65 },
  high: { dpr: [1, 1.4], shadowMap: 2048, bump: 0.035, glow: true, ...WALK_DETAIL.high, coat: 1, cars: 32, leaves: 1 },
  ultra: { dpr: [1, 1.6], shadowMap: 4096, bump: 0.035, glow: true, ...WALK_DETAIL.ultra, coat: 1, cars: 44, leaves: 1 },
}

/** How high the ranges stand once the city is built, against the steppe's; and the colour its lamps give the haze. */
const CITY_RANGE = 0.36
const TOWN_HAZE = new Color('#2b2128')

/** Everything the scene tells its parts, once a frame. */
export interface Beat {
  /** How far through the walk, eased towards where the page is. */
  p: number
  /** Seconds the scene has been running, for whatever keeps its own time. */
  t: number
  dt: number
  shot: Shot
  sky: Sky
  stage: Stage
  /** How lit the city is, 0 to 1. */
  lamps: number
  /** The light on things now: the sun's or the moon's colour times its strength. */
  light: Color
  /** The sky's own light on things, colour times strength. */
  ambient: Color
  /** The height of what is being drawn into, in pixels. */
  height: number
  camera: PerspectiveCamera
  air: Air
}

/** One piece of the world: something in the scene that follows the beat. */
export interface Part {
  object?: Object3D
  update(beat: Beat): void
  /**
   * Whether what this part shows at a point of the walk is in: meshed, and
   * its programs built. Left out, it always is.
   */
  ready?(p: number): boolean
  dispose(): void
}

export interface Walk {
  root: Group
  /** Moves the world to `progress` (0 to 1) and the camera with it. */
  frame(gl: WebGLRenderer, camera: PerspectiveCamera, progress: number, delta: number): void
  /** The beat of the last frame, for the canvas to report. */
  beat: Beat
  /** Where the canvas says what to do with a mesh that has just arrived. */
  arrivals: Arrivals
  /**
   * Runs something once for each way the walk is ever lit: by the fire in the
   * cave, by the sky alone, by the lamp in the studio. A program is built for
   * a number of lights, so one built while the fire is the only lamp lit has
   * to be built again on the frame the fire is left behind — a stall of a
   * tenth of a second or three in the middle of somebody's scroll. Compiling
   * inside this builds all of them beforehand. `run` is told which lighting
   * it is in: 0 for none of the lamps, then each lamp in turn.
   */
  rehearse(run: (lighting: number) => void): void
  /** Which lighting the walk is in now, as `rehearse` numbers them: what the next frame is drawn with. */
  lightingNow(): number
  /**
   * The same idea, for the graphics card rather than the compiler. A program
   * that has been built is still made ready a second time, by the driver, on
   * the first frame something is drawn with it — and each set of the walk is
   * first drawn in the middle of a scroll, as it comes into shot. This is a
   * list of small jobs, each of which draws one set once, in one lighting,
   * whether or not it is in shot; done one at a time while nobody is looking,
   * they leave nothing to be made ready later. Given `only`, just that: one
   * thing that has come in since, rather than everything again.
   */
  warmups(draw: () => void, only?: Object3D): (() => void)[]
  /**
   * The sets that are built after the rest, in the order they are wanted:
   * each job builds one, adds it to the walk, and hands back what it added,
   * to be compiled. The city is minutes of scrolling from the cave, and built
   * with everything else it was most of a quarter of a second in which the
   * page stood still — so it is built afterwards, a set at a time, when the
   * page has nothing else to do.
   */
  later: (() => Object3D | undefined)[]
  /**
   * Whether what is in shot at a point of the walk is all there: meshed,
   * built and its programs compiled. Until it is, the walk is not shown —
   * a cave whose people come into it a moment later is not a cave they
   * were sitting in.
   */
  readyAt(p: number): boolean
  add(part: Part): void
  /** The page's own colours, for the screen the walk ends in. */
  setPaper(paper: string, ink: string, accent: string): void
  dispose(): void
}

interface Lit {
  zenith: Color
  horizon: Color
  glow: Color
  light: Color
  ambient: Color
  ground: Color
  haze: Color
}

const LIT: readonly Lit[] = MOODS.map((mood) => ({
  zenith: new Color(mood.zenith),
  horizon: new Color(mood.horizon),
  glow: new Color(mood.glow),
  light: new Color(mood.light),
  ambient: new Color(mood.ambient),
  ground: new Color(mood.ground),
  haze: new Color(mood.haze),
}))

const SCRATCH = new Color()
const blend = (out: Color, a: Color, b: Color, m: number) => out.copy(a).lerp(SCRATCH.copy(b), m)
const mixNumber = (a: number, b: number, m: number) => a + (b - a) * m
const ramp = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** How far ahead of the camera the shadow box is centred, and how wide it is. */
const SHADOW = { ahead: 24, half: 40, depth: 260 }

export function createWalk(quality: ValleyQuality): Walk {
  const q = WALK_QUALITY[quality]
  const root = new Group()
  const air = createAir()
  const land: LandUniforms = createLandUniforms()
  land.uBump.value = q.bump
  // Where no grass is drawn the ground is the meadow's colour all the way to the lens.
  land.uBlades.value = quality === 'low' ? 0 : 1
  const parts: Part[] = []

  // ---- sky -----------------------------------------------------------------
  // Drawn after everything solid, and only where nothing solid is (see
  // `makeSkyMaterial`): the cave, the city and the studio cover most of the
  // frame, and a card that draws in order shades the sky there for nothing.
  const dome = new Mesh(new SphereGeometry(1, 48, 24), makeSkyMaterial(air))
  dome.frustumCulled = false
  dome.renderOrder = 1000
  root.add(dome)

  // ---- land ----------------------------------------------------------------
  const ground = new Mesh(buildLand(), makeLandMaterial(air, land))
  ground.receiveShadow = q.shadowMap > 0
  ground.matrixAutoUpdate = false
  root.add(ground)

  const rangeMaterial = makeRangeMaterial(air)
  const range = new Mesh(buildRange(), rangeMaterial)
  range.frustumCulled = false
  range.matrixAutoUpdate = false
  root.add(range)

  // ---- light ---------------------------------------------------------------
  const sun = new DirectionalLight('#ffffff', 1)
  const target = new Object3D()
  sun.target = target
  if (q.shadowMap > 0) {
    sun.castShadow = true
    sun.shadow.mapSize.set(q.shadowMap, q.shadowMap)
    const box = sun.shadow.camera
    box.left = -SHADOW.half
    box.right = SHADOW.half
    box.top = SHADOW.half
    box.bottom = -SHADOW.half
    box.near = 1
    box.far = SHADOW.depth
    box.updateProjectionMatrix()
    sun.shadow.bias = -0.0005
    sun.shadow.normalBias = 0.05
  }
  const skyLight = new HemisphereLight('#ffffff', '#000000', 1)
  root.add(sun, target, skyLight)

  const beat: Beat = {
    p: 0,
    t: 0,
    dt: 0,
    shot: { x: 0, y: 2, z: 0, tx: 1, ty: 2, tz: 0, fov: 45 },
    sky: { sx: 1, sy: 0, sz: 0, mx: -1, my: 0.3, mz: 0, elevation: 0, days: 0 },
    stage: { cave: 1, fire: 0, steppe: 1, field: 0, houses: 0, city: 0, lapse: 0, veil: 1 },
    lamps: 0,
    light: new Color(),
    ambient: new Color(),
    height: 900,
    camera: null as unknown as PerspectiveCamera,
    air,
  }

  const grass = createGrass(air, quality, { a: land.uMeadowA, b: land.uMeadowB })
  // The studio is built now, small as it is: its lamp is one of the ways the
  // walk is lit, and every program is compiled for every one of those.
  const studio = createStudio(air, q.people, q.bump, q.coat)
  const shadows = q.shadowMap > 0
  const add = (part: Part): Part => {
    parts.push(part)
    if (part.object) root.add(part.object)
    return part
  }
  for (const part of [
    createCave(air, q.people, q.bump, shadows),
    grass,
    createCast(air, { people: q.people, beasts: q.beasts, coat: q.coat }, q.bump, shadows, grass.tread),
    createPond(air),
    createVillage(air, shadows),
    createPassers(air, q.people, q.bump, shadows, q.coat),
    studio,
  ]) {
    add(part)
  }
  // The city's sets, later (see `Walk.later`). None of them has a lamp of its own.
  const city: (() => Part)[] = [
    () => createTown(air, { bump: q.bump, shadows }),
    () => createTrees(air, { leaves: q.leaves * 0.38, spots: townTrees(), grown: (beat) => (beat.p < 0.665 ? beat.stage.houses : 0) }),
    () => createCity(air, { bump: q.bump, shadows }),
    () => createSite(air, { bump: q.bump, shadows }),
    () => createTashkent(air),
    () => createTrees(air, { leaves: q.leaves }),
    () => createFurniture(air, { shadows }),
    () => createSkyline(air),
    () => createCars(air, { shadows, cars: q.cars }),
    () => createStairs(air, q.bump),
  ]
  let built = 0
  /** Where the city begins to be in shot: its first blocks go up as the fields are being ploughed. */
  const CITY_IN_SHOT = 0.47

  let started = false
  const look = new Vector3()
  const toLight = new Vector3()
  const focus = new Vector3()
  const forward = new Vector3()
  const lightColor = new Color()
  const feet: Footfall = { steps: 0, lift: 0, sway: 0 }
  let trod = 0
  let hurry = 0

  function frame(gl: WebGLRenderer, camera: PerspectiveCamera, progress: number, delta: number): void {
    // Clamped, not trusted: a parked canvas hands back the whole time it was
    // parked as one frame, and that must not fast-forward anything.
    const dt = Math.min(0.25, Math.max(0, finite(delta)))
    const goal = Math.min(1, Math.max(0, finite(progress)))
    // The first frame, and any frame after a long gap, goes straight there:
    // easing from wherever the scene was left is a camera flying through walls.
    if (!started || dt >= 0.25 || Math.abs(goal - beat.p) > 0.2) beat.p = goal
    else beat.p += (goal - beat.p) * (1 - Math.exp(-9 * dt))
    started = true
    beat.t += dt
    beat.dt = dt
    beat.camera = camera
    beat.height = gl.domElement.height
    const p = beat.p

    // ---- where we are ------------------------------------------------------
    const shot = cameraAt(p, beat.shot, camera.aspect)
    const sky = skyAt(p, beat.sky)
    const stage = stageAt(p, beat.stage)
    const mood = moodAt(sky.elevation)
    const a = LIT[mood.from]!
    const b = LIT[mood.to]!
    const ma = MOODS[mood.from]!
    const mb = MOODS[mood.to]!
    beat.lamps = lampsAt(sky.elevation)

    camera.position.set(finite(shot.x), finite(shot.y, 2), finite(shot.z))
    camera.lookAt(look.set(finite(shot.tx), finite(shot.ty, 2), finite(shot.tz)))
    if (p > HOME_FROM) {
      // On foot: the head goes up and down over every step, and from side to
      // side. Less of it the faster the page goes by — at a run up the stairs
      // it would not be walking any more, it would be shaking.
      footfallAt(p, feet)
      const pace = Math.abs(feet.steps - trod) / Math.max(dt, 1e-3)
      hurry += (Math.min(30, finite(pace)) - hurry) * (1 - Math.exp(-5 * dt))
      const much = 1 / (1 + (hurry / 5) ** 2)
      camera.translateX(finite(feet.sway * much))
      camera.position.y += finite(feet.lift * much)
      camera.rotateZ(finite(feet.sway * much * -0.22))
      trod = feet.steps
    }
    const fov = lensFor(shot.fov, camera.aspect)
    // Indoors the walls are an arm's length off, and so is where seeing starts.
    const near = p > HOME_FROM ? 0.08 : DEPTH.near
    if (Math.abs(camera.fov - fov) > 1e-3 || camera.near !== near) {
      camera.fov = fov
      camera.near = near
      camera.updateProjectionMatrix()
    }

    // ---- the air -----------------------------------------------------------
    air.uSunDir.value.set(sky.sx, sky.sy, sky.sz)
    air.uMoonDir.value.set(sky.mx, sky.my, sky.mz)
    blend(air.uZenith.value, a.zenith, b.zenith, mood.mix)
    blend(air.uHorizon.value, a.horizon, b.horizon, mood.mix)
    blend(air.uGlow.value, a.glow, b.glow, mood.mix)
    blend(air.uHaze.value, a.haze, b.haze, mood.mix)
    blend(air.uSunColor.value, a.light, b.light, mood.mix)
    air.uSunUp.value = ramp(-2.5, 0.6, sky.elevation)
    air.uMoonUp.value = ramp(-1.5, -7, sky.elevation) * ramp(0, 0.1, sky.my)
    air.uStars.value = mixNumber(ma.stars, mb.stars, mood.mix)
    // The clouds drift on the scene's own clock, and race while the days do.
    air.uTime.value = beat.t + sky.days * 260
    air.uDays.value = sky.days
    air.uCloud.value = 0.42 + 0.2 * Math.sin(sky.days * 2.1 + 0.6)
    // Mist in the low ground at dawn, clear by mid-morning, a little in the city at night.
    // Mist in the low ground on the first morning, burnt off by the time the
    // hunt is over; after that only the ordinary thickness of air, and a
    // little more of it over the city at night, where there is light to show it.
    const mist = (1 - ramp(0.26, 0.42, p)) * (1 - ramp(1, 15, Math.max(0, sky.elevation)))
    const density = 0.0021 + 0.0041 * mist + 0.0011 * beat.lamps
    air.uAir.value.set(density, 0.05, -1, 0.75 * air.uSunUp.value)
    // And what the city's lamps throw up into that air once it is dark.
    const overTown = stage.city * beat.lamps
    air.uTownGlow.value = overTown
    air.uHaze.value.lerp(TOWN_HAZE, overTown * 0.45)

    // ---- the light ---------------------------------------------------------
    const share = sunShare(sky.elevation)
    const bySun = sky.elevation > -3
    toLight.set(bySun ? sky.sx : sky.mx, bySun ? sky.sy : sky.my, bySun ? sky.sz : sky.mz)
    // Never from below, whatever the script says: a light under the ground
    // lights the undersides of everything.
    toLight.y = Math.max(toLight.y, 0.06)
    toLight.normalize()
    // Through nothing at the moment the sun hands over to the moon.
    const handover = Math.min(1, Math.abs(sky.elevation + 3) / 1.6)
    const moonUp = ramp(0.02, 0.2, sky.my)
    const power = mixNumber(ma.power, mb.power, mood.mix) * handover * (bySun ? Math.max(share, 0.25) : moonUp)
    blend(lightColor, a.light, b.light, mood.mix)
    sun.color.copy(lightColor)
    sun.intensity = power
    beat.light.copy(lightColor).multiplyScalar(power)

    // The shadow box rides ahead of the camera, on the ground.
    camera.getWorldDirection(forward)
    forward.y = 0
    if (forward.lengthSq() < 1e-6) forward.set(1, 0, 0)
    forward.normalize()
    focus.set(shot.x + forward.x * SHADOW.ahead, 0, shot.z + forward.z * SHADOW.ahead)
    focus.y = groundAt(focus.x, focus.z)
    target.position.copy(focus)
    sun.position.copy(focus).addScaledVector(toLight, SHADOW.depth * 0.5)
    target.updateMatrixWorld()

    blend(skyLight.color, a.ambient, b.ambient, mood.mix)
    blend(skyLight.groundColor, a.ground, b.ground, mood.mix)
    skyLight.intensity = mixNumber(ma.fill, mb.fill, mood.mix)
    beat.ambient.copy(skyLight.color).multiplyScalar(skyLight.intensity)

    const rangeUniforms = rangeMaterial.uniforms as { uLight: { value: Color }; uAmbient: { value: Color }; uRise: { value: number } }
    rangeUniforms.uLight.value.copy(beat.light).multiplyScalar(0.34)
    rangeUniforms.uAmbient.value.copy(skyLight.color).multiplyScalar(skyLight.intensity * 0.6)
    // From Tashkent the mountains are a day's walk off: low on the horizon and
    // blue with the air between. From the steppe they stand right there.
    const rise = mixNumber(1, CITY_RANGE, stage.city)
    if (range.scale.y !== rise) {
      range.scale.y = rise
      range.updateMatrix()
      rangeUniforms.uRise.value = rise
    }

    // ---- the ground through the years --------------------------------------
    land.uField.value = stage.field
    land.uTown.value = stage.houses
    land.uCity.value = stage.city

    // Eyes that have been in the dark: wide open in the cave, and the day
    // outside its mouth is white until they have closed down again.
    const indoors = 1 - ramp(0.15, 0.225, p)
    // And while the days race, the nights are a moment each: lifted, or the
    // reader spends a third of that stretch looking at a black frame.
    const lifted = 1 + 3.2 * stage.lapse * ramp(3, -5, sky.elevation)
    gl.toneMappingExposure = mixNumber(ma.exposure, mb.exposure, mood.mix) * mixNumber(1, 1.75, indoors) * lifted

    for (const part of parts) part.update(beat)
    // Where the walk is, for anything outside that wants to know — a test, mostly.
    gl.domElement.dataset.walk = p.toFixed(3)
  }

  /** The sets that bring a lamp of their own, which are never lit together. */
  const lamps = (): Object3D[] =>
    parts.flatMap((part) => {
      let has = false
      part.object?.traverse((object) => {
        if ((object as Light).isLight) has = true
      })
      return has && part.object ? [part.object] : []
    })

  return {
    root,
    frame,
    beat,
    arrivals: air,
    rehearse(run) {
      const lit = lamps()
      const were = lit.map((object) => object.visible)
      for (let only = -1; only < lit.length; only++) {
        lit.forEach((object, index) => {
          object.visible = index === only
        })
        run(only + 1)
      }
      lit.forEach((object, index) => {
        object.visible = were[index]!
      })
    },
    lightingNow() {
      return lamps().findIndex((object) => object.visible) + 1
    },
    warmups(draw, only) {
      const lit = lamps()
      const sets: Object3D[] = [dome, ground, range, ...parts.flatMap((part) => (part.object ? [part.object] : []))]
      // The set a thing is in: what it hangs from, just under the walk's root.
      const setOf = (thing: Object3D): Object3D | undefined => {
        let at: Object3D | null = thing
        while (at && at.parent !== root) at = at.parent
        return at && sets.includes(at) ? at : undefined
      }
      const targets = only ? [only] : sets
      const jobs: (() => void)[] = []
      for (let lamp = -1; lamp < lit.length; lamp++) {
        for (const target of targets) {
          const set = setOf(target)
          if (!set) continue
          // A set with a lamp of its own is only ever drawn by that lamp.
          const own = lit.indexOf(set)
          if (own >= 0 && own !== lamp) continue
          jobs.push(() => {
            const shown = sets.map((object) => object.visible)
            // Only this set, by the one lamp that is lit.
            sets.forEach((object) => {
              object.visible = object === set || (lamp >= 0 && object === lit[lamp])
            })
            // Everything in it, wherever it is and whether or not it has come
            // on yet — and the way down to it from its set.
            const inside: [Object3D, boolean, boolean][] = []
            for (let up = target.parent; up && up !== set; up = up.parent) {
              inside.push([up, up.visible, up.frustumCulled])
              up.visible = true
            }
            target.traverse((object) => {
              inside.push([object, object.visible, object.frustumCulled])
              object.visible = true
              object.frustumCulled = false
            })
            draw()
            for (const [object, visible, culled] of inside) {
              object.visible = visible
              object.frustumCulled = culled
            }
            sets.forEach((object, index) => {
              object.visible = shown[index]!
            })
          })
        }
      }
      return jobs
    },
    later: city.map((make) => () => {
      const part = add(make())
      built++
      return part.object
    }),
    readyAt(p) {
      const at = Math.min(1, Math.max(0, finite(p)))
      if (at >= CITY_IN_SHOT && built < city.length) return false
      return parts.every((part) => part.ready?.(at) ?? true)
    },
    add(part) {
      add(part)
    },
    setPaper: studio.setPaper,
    dispose() {
      for (const part of parts) part.dispose()
      dome.geometry.dispose()
      dome.material.dispose()
      ground.geometry.dispose()
      ground.material.dispose()
      range.geometry.dispose()
      rangeMaterial.dispose()
      sun.shadow.map?.dispose()
      sun.dispose()
      skyLight.dispose()
    },
  }
}
