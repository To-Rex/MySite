import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Object3D,
  Points,
  ShaderMaterial,
  type WebGLRenderer,
} from 'three'
import { AIR_PARS, type Air } from './evoAir'
import { beforeTheTower } from './evoCity'
import { LAND, PLACE, hash2 } from './evoLand'
import { FRONT_FAR, FRONT_NEAR } from './evoStreet'
import type { Beat, Part } from './evoWalk'

/**
 * The rest of Tashkent, out to the edge of the land: the blocks, trees and
 * street lamps behind the two rows the walk goes past. Without them the city
 * stopped one street back, on black ground, with the mountains close behind.
 *
 * It is seen from a hundred metres and more, so it is three draws: a box for
 * each block with its windows worked out for each pixel, a blob for each tree,
 * and a point for each lamp.
 */

/** Where the near edge of it runs, either side: behind the back rows and the square. */
export const SKYLINE_FAR = FRONT_FAR - 74
export const SKYLINE_NEAR = FRONT_NEAR + 62
const FROM = 200
const UNTIL = Math.min(660, LAND.x1 + 40)

export interface Far {
  x: number
  z: number
  w: number
  d: number
  h: number
  tone: number
  delay: number
  seed: number
}

export function skyline(): { blocks: Far[]; trees: Far[]; lamps: (readonly [number, number, number])[] } {
  const blocks: Far[] = []
  const trees: Far[] = []
  const lamps: (readonly [number, number, number])[] = []
  const delayAt = (x: number, n: number) => 0.08 + 0.5 * Math.min(1, Math.max(0, (x - PLACE.city.from) / 330)) + 0.1 * hash2(n, 71)
  let n = 0
  const bands: readonly (readonly [number, number])[] = [
    [SKYLINE_FAR, LAND.z0 + 34],
    [SKYLINE_NEAR, LAND.z1 - 6],
  ]
  for (const [edge, end] of bands) {
    const out = Math.sign(end - edge)
    for (let row = 0; (end - (edge + out * row * 25)) * out >= 0; row++) {
      for (let x = FROM + (row % 2) * 12; x < UNTIL; x += 25) {
        n++
        const z = edge + out * (row * 25 + hash2(n, 3) * 6)
        const w = 12 + hash2(n, 5) * 11
        const d = 11 + hash2(n, 7) * 6
        const bx = x + (hash2(n, 9) - 0.5) * 6
        if (hash2(n, 11) < 0.1 || beforeTheTower(bx, z, Math.hypot(w, d) / 2)) continue
        // Mostly four to nine floors, a few taller, as the city is; the
        // further rows stand a little higher, so there is one behind another.
        const pick = hash2(n, 13)
        const h = (pick < 0.68 ? 12 + pick * 12 : pick < 0.93 ? 24 + (pick - 0.68) * 26 : 38 + (pick - 0.93) * 150) + row * 1.4
        blocks.push({ x: bx, z, w, d, h, tone: hash2(n, 15), delay: delayAt(bx, n), seed: hash2(n, 17) })
      }
      // A lamp every so often along the street behind each row.
      for (let x = FROM; x < UNTIL; x += 11) {
        n++
        if (hash2(n, 19) < 0.45) continue
        lamps.push([x + hash2(n, 21) * 5, 6.5 + hash2(n, 23) * 1.5, edge + out * (row * 25 + 14 + hash2(n, 25) * 3)])
      }
    }
  }
  // Trees wherever there is no block: between them, and in the gap before the first.
  const under = (x: number, z: number) => blocks.some((b) => Math.abs(x - b.x) < b.w / 2 + 2 && Math.abs(z - b.z) < b.d / 2 + 2)
  for (let i = 0; trees.length < 620 && i < 2400; i++) {
    const far = hash2(i, 31) < 0.82
    const x = FROM + hash2(i, 33) * (UNTIL - FROM)
    const z = far
      ? SKYLINE_FAR + 7 - hash2(i, 35) ** 1.3 * (SKYLINE_FAR + 7 - LAND.z0 - 30)
      : SKYLINE_NEAR - 6 + hash2(i, 35) * (LAND.z1 - 6 - SKYLINE_NEAR)
    const w = 3 + hash2(i, 37) * 3.5
    if (under(x, z) || beforeTheTower(x, z, w / 2)) continue
    trees.push({ x, z, w, d: w, h: w * (1.1 + hash2(i, 39) * 0.5), tone: hash2(i, 41), delay: delayAt(x, i), seed: hash2(i, 43) })
  }
  return { blocks, trees, lamps }
}

const VERT = /* glsl */ `
  attribute vec4 aLook; // tone, delay, seed, 1 for a tree
  uniform float uCity;
  varying vec2 vFace;
  varying vec3 vWall;
  varying vec4 vLook;
  varying vec3 vEvoWorld;
  void main() {
    vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    float rise = smoothstep(aLook.y, aLook.y + 0.3, uCity);
    // Not begun, it is nowhere: a box with no height is still a slab on the ground.
    vec3 p = rise < 0.001 ? vec3(position.x, -5.0, position.z) : vec3(position.x, position.y * rise, position.z);
    vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vEvoWorld = world.xyz;
    vWall = normal; // nothing here is turned about, so a face looks the way its box does
    vFace = vec2(abs(normal.x) > 0.5 ? p.z * size.z : p.x * size.x, p.y * size.y);
    vLook = aLook;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const FRAG = /* glsl */ `
  uniform vec3 uLight;
  uniform vec3 uAmbient;
  uniform float uLamps;
  varying vec2 vFace;
  varying vec3 vWall;
  varying vec4 vLook;
  void main() {
    vec3 n = normalize(vWall);
    vec3 color;
    vec3 glow = vec3(0.0);
    if (vLook.w > 0.5) {
      // Leaves in clumps, darker underneath, warm from the street below.
      vec3 at = vEvoWorld * 1.3;
      float leaf = fract(sin(dot(floor(at), vec3(12.99, 78.23, 37.72))) * 43758.5453);
      color = mix(vec3(0.028, 0.055, 0.022), vec3(0.075, 0.115, 0.038), vLook.x) * (0.55 + 0.9 * leaf);
      glow = color * vec3(1.0, 0.6, 0.3) * uLamps * 0.35 * exp(-vEvoWorld.y / 5.0);
    } else {
      // The city's walls: panel cream, sandstone, white render, pale brick.
      color = vLook.x < 0.34 ? vec3(0.42, 0.34, 0.24) : vLook.x < 0.62 ? vec3(0.34, 0.27, 0.19)
        : vLook.x < 0.86 ? vec3(0.55, 0.53, 0.48) : vec3(0.28, 0.18, 0.12);
      if (n.y > 0.5) {
        color = vec3(0.09, 0.09, 0.095);
      } else {
        vec2 cell = vFace / vec2(3.1, 2.9);
        vec2 f = fract(cell);
        // Too small to make out, a wall of windows is an even tone of them: drawn
        // one by one it would crawl with every step.
        vec2 wide = fwidth(cell);
        float sharp = 1.0 - smoothstep(0.35, 0.8, max(wide.x, wide.y));
        float window = mix(0.27, step(0.26, f.x) * step(f.x, 0.74) * step(0.3, f.y) * step(f.y, 0.76), sharp);
        vec2 pane = floor(cell) + vLook.z * 97.0;
        float pick = fract(sin(dot(pane, vec2(12.9898, 78.233))) * 43758.5453);
        // How many are still up differs from house to house, and no two lamps
        // are as bright: most warm, a few white, here and there a screen.
        float share = 0.62 + 0.28 * fract(vLook.z * 13.7);
        float other = fract(pick * 7.3);
        float on = mix((1.0 - share) * 0.6, step(share, pick) * (0.25 + 0.75 * fract(pick * 31.0)), sharp);
        vec3 bulb = other < 0.55 ? vec3(1.0, 0.62, 0.28) : other < 0.8 ? vec3(1.0, 0.8, 0.55) : other < 0.95 ? vec3(0.7, 0.82, 1.0) : vec3(0.3, 0.45, 1.0);
        color = mix(color, vec3(0.035, 0.055, 0.08), window);
        // A slab edge at every floor, and balconies glassed in down some bays.
        color *= 1.0 - 0.22 * step(f.y, 0.08) * sharp;
        color *= 1.0 - 0.12 * step(0.62, fract(sin(floor(cell.x) * 41.3 + vLook.z * 211.0) * 917.3)) * sharp;
        glow = window * on * uLamps * bulb;
        // The street's own lamps on the lower floors.
        glow += color * vec3(1.0, 0.55, 0.24) * uLamps * 0.3 * exp(-vFace.y / 9.0);
      }
    }
    vec3 lit = color * (uAmbient * (0.6 + 0.4 * n.y) + uLight * max(dot(n, uSunDir), 0.0) * 0.6) + glow;
    gl_FragColor = vec4(evoAir(lit), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const LAMP_VERT = /* glsl */ `
  attribute vec3 aTint;
  uniform float uPixel;
  uniform float uCity;
  varying vec3 vTint;
  varying vec3 vEvoWorld;
  void main() {
    vEvoWorld = position;
    vTint = aTint * smoothstep(0.2, 0.7, uCity);
    vec4 at = viewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * at;
    gl_PointSize = clamp(420.0 / -at.z, 1.6, 5.0) * uPixel;
  }
`

const LAMP_FRAG = /* glsl */ `
  uniform float uLamps;
  varying vec3 vTint;
  void main() {
    if (length(gl_PointCoord - 0.5) > 0.5) discard;
    gl_FragColor = vec4(evoAir(vTint * uLamps * 2.4), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** A tree's crown: a ball with its surface pushed about, so it does not show as a hexagon against a lit wall. */
function crown(): BufferGeometry {
  const ball = new IcosahedronGeometry(1, 1)
  const at = ball.getAttribute('position')
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i)
    const y = at.getY(i)
    const z = at.getZ(i)
    // By where the corner is, not which it is: three triangles share it.
    const out = 0.72 + 0.56 * hash2(Math.round(x * 37 + z * 11), Math.round(y * 37 - z * 17))
    at.setXYZ(i, x * out, y * out + 1, z * out)
  }
  ball.computeVertexNormals()
  return ball
}

export function createSkyline(air: Air): Part {
  const root = new Group()
  const shared = {
    uCity: { value: 0 },
    uLamps: { value: 0 },
    uLight: { value: new Color() },
    uAmbient: { value: new Color() },
    uHaze: air.uHaze,
    uGlow: air.uGlow,
    uSunDir: air.uSunDir,
    uAir: air.uAir,
  }
  const material = new ShaderMaterial({ uniforms: shared, vertexShader: VERT, fragmentShader: `${AIR_PARS}\n${FRAG}` })
  const { blocks, trees, lamps } = skyline()

  const dummy = new Object3D()
  const instanced = (geometry: BufferGeometry, list: Far[], kind: 0 | 1): InstancedMesh => {
    const look = new Float32Array(list.length * 4)
    const mesh = new InstancedMesh(geometry, material, list.length)
    list.forEach((one, i) => {
      dummy.position.set(one.x, 0, one.z)
      // A tree's blob is two units across and two high; a block's box is one.
      dummy.scale.set(one.w / (kind ? 2 : 1), one.h / (kind ? 2 : 1), one.d / (kind ? 2 : 1))
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      look.set([one.tone, one.delay, one.seed, kind], i * 4)
    })
    geometry.setAttribute('aLook', new InstancedBufferAttribute(look, 4))
    mesh.frustumCulled = false
    // After everything near, which then hides most of it before it is shaded.
    mesh.renderOrder = 500
    root.add(mesh)
    return mesh
  }
  const box = new BoxGeometry(1, 1, 1)
  box.translate(0, 0.5, 0)
  const blob = crown()
  const meshes = [instanced(box, blocks, 0), instanced(blob, trees, 1)]

  const at = new Float32Array(lamps.length * 3)
  const tint = new Float32Array(lamps.length * 3)
  lamps.forEach((lamp, i) => {
    at.set(lamp, i * 3)
    // Sodium orange mostly, some of the new white ones.
    tint.set(hash2(i, 51) < 0.72 ? [1, 0.56, 0.2] : [0.75, 0.86, 1], i * 3)
  })
  const dotsGeometry = new BufferGeometry()
  dotsGeometry.setAttribute('position', new BufferAttribute(at, 3))
  dotsGeometry.setAttribute('aTint', new BufferAttribute(tint, 3))
  const pixel = { value: 1 }
  const dotsMaterial = new ShaderMaterial({ uniforms: { ...shared, uPixel: pixel }, vertexShader: LAMP_VERT, fragmentShader: `${AIR_PARS}\n${LAMP_FRAG}` })
  const dots = new Points(dotsGeometry, dotsMaterial)
  dots.frustumCulled = false
  dots.renderOrder = 500
  dots.onBeforeRender = (gl: WebGLRenderer) => {
    pixel.value = gl.getPixelRatio()
  }
  root.add(dots)

  return {
    object: root,
    update(beat: Beat): void {
      root.visible = beat.stage.city > 0.001
      if (!root.visible) return
      shared.uCity.value = beat.stage.city
      shared.uLamps.value = beat.lamps
      shared.uLight.value.copy(beat.light)
      shared.uAmbient.value.copy(beat.ambient)
      dots.visible = beat.lamps > 0.02
    },
    dispose(): void {
      for (const mesh of meshes) mesh.dispose()
      box.dispose()
      blob.dispose()
      dotsGeometry.dispose()
      material.dispose()
      dotsMaterial.dispose()
    },
  }
}
