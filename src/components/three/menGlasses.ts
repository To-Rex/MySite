import * as THREE from 'three'
import type { MenChoice } from '@/lib/men'
import { alive } from './menMove'
import { bar, sheet } from './menShape'

/** Glasses for the face of `/men`: they sit on this nose and hold on to these ears. */

type Name = Exclude<MenChoice['glasses'], 'none'>

interface Frame {
  /** Half as wide and half as high as a glass is, and how square: 2 is round. */
  wide: number
  high: number
  square: number
  /** How much narrower it is below. */
  taper: number
  /** Across the front, and from front to back. */
  thick: [number, number]
  /** How much thicker over the glass. */
  brow: number
  temple: [number, number]
  frame: THREE.MeshPhysicalMaterialParameters
  glass: { color: string; dark: number }
}

const FRAMES: Record<Name, Frame> = {
  clear: { wide: 2.8, high: 1.88, square: 3.4, taper: 0.1, thick: [0.3, 0.36], brow: 0.35, temple: [0.62, 0.26], frame: { color: '#0b0b0d', roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.15 }, glass: { color: '#dfe8ee', dark: 0.04 } },
  round: { wide: 2.45, high: 2.32, square: 2.1, taper: 0, thick: [0.13, 0.17], brow: 0, temple: [0.17, 0.15], frame: { color: '#8f7a4e', roughness: 0.28, metalness: 1 }, glass: { color: '#e4ecef', dark: 0.03 } },
  dark: { wide: 2.98, high: 2.16, square: 3, taper: 0.16, thick: [0.35, 0.4], brow: 0.5, temple: [0.95, 0.32], frame: { color: '#08080a', roughness: 0.16, clearcoat: 0.8, clearcoatRoughness: 0.1 }, glass: { color: '#06080a', dark: 0.93 } },
}

const { lerp } = THREE.MathUtils

/** How far forward the front is, bent a little round the face. */
const front = (x: number, y: number) => 11.55 - 0.0135 * x * x + (y - 4) * 0.07
const LEVEL = 3.75

/** A glass is all gleam: what it lets through is behind it, and what it throws back is laid over that. */
function glass({ color, dark }: Frame['glass']): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({ color, roughness: 0.03, ior: 1.52, envMapIntensity: 0.9, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  material.blending = THREE.CustomBlending
  material.blendSrc = THREE.OneFactor
  material.blendDst = THREE.OneMinusSrcAlphaFactor
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      /* glsl */ `
      vec3 gleam = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
      float dark = ${dark.toFixed(3)} * mix(1.0, smoothstep(1.2, 5.6, vHigh), ${dark > 0.5 ? '0.14' : '0.0'});
      gl_FragColor = vec4(gleam + diffuseColor.rgb * dark * 0.25, clamp(dark + dot(gleam, vec3(0.3)), 0.0, 1.0));`,
    )
      .replace('#include <common>', '#include <common>\nvarying float vHigh;')
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHigh = position.y;')
  }
  return alive(material, `glass ${dark}`)
}

export function glasses(name: Name): THREE.Object3D {
  const o = FRAMES[name]
  const root = new THREE.Group()
  const frame = alive(new THREE.MeshPhysicalMaterial(o.frame), 'frame')
  const lens = glass(o.glass)
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, casts = true) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = casts
    mesh.receiveShadow = true
    // After the lashes, which are seen through it.
    if (material === lens) mesh.renderOrder = 2
    root.add(mesh)
  }
  const apart = o.wide + 0.88
  for (const side of [-1, 1]) {
    const outline = (angle: number, much: number, into: THREE.Vector3) => {
      const [c, s] = [Math.cos(angle), Math.sin(angle)]
      const far = (Math.abs(c) ** o.square + Math.abs(s) ** o.square) ** (-1 / o.square)
      const y = s * far * o.high * much
      const x = side * apart + c * far * o.wide * much * (1 + (o.taper * y) / o.high)
      return into.set(x, LEVEL + y, front(x, LEVEL + y))
    }
    const N = 96
    const rim = Array.from({ length: N }, (_, i) => outline((i / N) * Math.PI * 2, 1, new THREE.Vector3()))
    const middle = new THREE.Vector3(side * apart, LEVEL, front(side * apart, LEVEL))
    // Wide from the middle of the glass outward, thick the way it looks.
    add(bar(rim, (i) => rim[i]!.clone().sub(middle).setZ(0), (i) => [o.thick[0] * (1 + o.brow * Math.max(0, Math.sin((i / N) * Math.PI * 2))), o.thick[1]], true), frame)
    add(sheet(64, 8, (u, v, into) => outline(u * Math.PI * 2, Math.max(0.001, v), into), true), lens, o.glass.dark > 0.5)

    // From the front's corner straight back over the ear, and down behind it.
    const corner = outline(side > 0 ? 0.42 : Math.PI - 0.42, 1, new THREE.Vector3())
    const line = new THREE.CatmullRomCurve3([
      new THREE.Vector3(corner.x - side * 0.1, corner.y, corner.z),
      new THREE.Vector3(side * (Math.abs(corner.x) + 0.42), corner.y + 0.02, corner.z - 0.12),
      new THREE.Vector3(side * (Math.abs(corner.x) + 0.62), corner.y, corner.z - 0.75),
      new THREE.Vector3(side * 7.78, lerp(corner.y, 4.15, 0.5), 6.2),
      new THREE.Vector3(side * 8.2, 4.15, 1.6),
      new THREE.Vector3(side * 8.28, 3.7, -0.7),
      new THREE.Vector3(side * 8.05, 2.1, -2.2),
      new THREE.Vector3(side * 7.8, 0.2, -2.9),
    ]).getPoints(70)
    add(bar(line, () => new THREE.Vector3(0, 1, 0.0001), (i) => [o.temple[0] * (1 - 0.35 * Math.min(1, i / 45)), o.temple[1]]), frame)
    // What it stands on the nose with.
    const pad = new THREE.SphereGeometry(1, 14, 10)
    pad.scale(0.14, 0.5, 0.26)
    pad.rotateZ(side * 0.35)
    pad.rotateY(side * -0.5)
    pad.translate(side * 1.02, LEVEL - 0.75, front(1, LEVEL) - 0.42)
    add(pad, frame)
  }
  const reach = apart - o.wide
  const bridge = Array.from({ length: 17 }, (_, i) => {
    const x = ((i / 8 - 1) * (reach + o.thick[0] * 0.3))
    const y = LEVEL + o.high * 0.34 + 0.32 * (1 - (x / reach) ** 2)
    return new THREE.Vector3(x, y, front(x, y))
  })
  add(bar(bridge, () => new THREE.Vector3(0, 1, 0), () => [o.thick[0] * (name === 'round' ? 1 : 1.5), o.thick[1]]), frame)
  return root
}
