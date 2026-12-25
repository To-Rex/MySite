import * as THREE from 'three'
import type { MenChoice } from '@/lib/men'
import { own } from './menMath'
import { alive } from './menMove'
import { bar, cutOut, drawn, Made, outside, pictured, sheet, type Picture } from './menShape'

/**
 * Glasses for the face of `/men`: they stand on this nose and hold on to these
 * ears. A frame is cut out of a plate of acetate, as they are, or bent of wire
 * round its glasses, or there is none.
 */

type Name = Exclude<MenChoice['glasses'], 'none'>
type Flat = [x: number, y: number]

interface Glass {
  /** What it lets through is so much darker, and has that much of a colour of its own; `fade`: how much less so below. */
  dark: number
  color: string
  fade?: number
  /** Coloured glass: what of each colour gets through it. */
  through?: string
  /** What it throws back is of this colour: next to nothing where it is coated against that; or nearly all, where it is a mirror, and of the other colour where that is looked along. */
  coat: string
  mirror?: string
}

interface Frame {
  /** Half as wide and half as high as a glass is, and how square: 2 is round; or it has so many sides. */
  wide: number
  high: number
  square: number
  sides?: number
  /** How much narrower it is below; hanging there like a drop; its outer corner drawn up; and flat above. */
  taper?: number
  drop?: number
  lift?: number
  half?: boolean
  /** From one glass to the other half the way; how high they stand, and how much farther out than others. */
  gap?: number
  level?: number
  out?: number
  /** Acetate: how broad it is round a glass, how much broader over it, and how thick. */
  plate?: { rim: number; brow: number; thick: number; bridge: number; keyhole?: boolean }
  /** Or metal, or both: acetate above and wire below. */
  wire?: { double?: boolean; none?: boolean; browed?: boolean }
  /** How high a temple is, and how thick. */
  temple: [number, number]
  look: 'ink' | 'shell' | 'crystal' | 'gold' | 'steel' | 'gun'
  glass: Glass
}

const COATED = '#4f7a68'
const CLEAR: Glass = { dark: 0.02, color: '#dfe8ee', coat: COATED }
const FRAMES: Record<Exclude<Name, 'sport'>, Frame> = {
  clear: { wide: 2.62, high: 1.84, square: 3.3, taper: 0.08, plate: { rim: 0.32, brow: 0.35, thick: 0.4, bridge: 0.62 }, temple: [0.72, 0.28], look: 'ink', glass: CLEAR },
  round: { wide: 2.36, high: 2.36, square: 2, wire: {}, temple: [0.15, 0.13], look: 'gold', glass: CLEAR },
  dark: { wide: 2.66, high: 2.02, square: 3, taper: 0.17, lift: 0.3, plate: { rim: 0.4, brow: 0.5, thick: 0.46, bridge: 0.86 }, temple: [1, 0.34], look: 'ink', glass: { dark: 0.92, color: '#0a0d10', fade: 0.12, coat: '#c4ccd4' } },
  aviator: { wide: 2.92, high: 1.95, square: 2.9, taper: 0.09, drop: 0.36, gap: 0.8, wire: { double: true }, temple: [0.15, 0.13], look: 'gold', glass: { dark: 0.84, color: '#26331f', fade: 0.3, coat: '#c8d2c4' } },
  browline: { wide: 2.6, high: 1.92, square: 2.9, taper: 0.1, wire: { browed: true }, plate: { rim: 0.36, brow: 0.5, thick: 0.44, bridge: 0 }, temple: [0.6, 0.26], look: 'shell', glass: CLEAR },
  pantos: { wide: 2.36, high: 2.18, square: 2.2, taper: 0.1, plate: { rim: 0.34, brow: 0.2, thick: 0.42, bridge: 0.6, keyhole: true }, temple: [0.62, 0.28], look: 'shell', glass: CLEAR },
  crystal: { wide: 2.56, high: 2.08, square: 2.7, taper: 0.09, plate: { rim: 0.38, brow: 0.25, thick: 0.42, bridge: 0.66 }, temple: [0.74, 0.3], look: 'crystal', glass: CLEAR },
  hexagon: { wide: 2.44, high: 2.3, square: 2, sides: 6, gap: 1.02, wire: {}, temple: [0.15, 0.13], look: 'gun', glass: CLEAR },
  rimless: { wide: 2.62, high: 1.6, square: 3.6, taper: 0.05, wire: { none: true }, temple: [0.16, 0.12], look: 'steel', glass: CLEAR },
  reading: { wide: 2.3, high: 1.42, square: 2.3, half: true, level: 2.28, out: 0.72, gap: 0.95, wire: {}, temple: [0.15, 0.13], look: 'steel', glass: CLEAR },
  amber: { wide: 2.2, high: 2.2, square: 2, gap: 0.98, wire: {}, temple: [0.15, 0.13], look: 'gold', glass: { dark: 0.12, color: '#c06a10', through: '#e8993c', coat: '#a88c60' } },
  retro: { wide: 2.96, high: 2.5, square: 2.8, taper: 0.1, gap: 0.78, plate: { rim: 0.26, brow: 0.3, thick: 0.38, bridge: 0.6 }, temple: [0.66, 0.26], look: 'shell', glass: { dark: 0.8, color: '#3a2415', fade: 0.8, coat: '#b4a898' } },
}

const { clamp, lerp, smoothstep } = THREE.MathUtils
const { abs, cos, hypot, max, min, sin, PI } = Math
const TURN = PI * 2
const vector = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** How far forward the front is, bent a little round the face: as near as the nose and the brows let it. */
const before = (out = 0) => (x: number, y: number) => 11.27 + out - 0.0135 * x * x + (y - 4) * 0.07
const LEVEL = 3.75

/** A glass is all gleam: what it lets through is behind it, and what it throws back is laid over that. */
export function glass({ color, dark, coat, fade = 0, mirror }: Glass): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({ color: mirror ? '#ffffff' : color, metalness: mirror ? 1 : 0, roughness: mirror ? 0.12 : 0.03, ior: 1.6, envMapIntensity: 0.9, transparent: true, depthWrite: false, side: THREE.DoubleSide })
  material.blending = THREE.CustomBlending
  material.blendSrc = THREE.OneFactor
  material.blendDst = THREE.OneMinusSrcAlphaFactor
  const told = (tone: string) => `vec3(${new THREE.Color(tone).toArray().map((v) => v.toFixed(4)).join(', ')})`
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHigh;\nfloat dim;')
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        vec3 gleam = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
        ${
          mirror
            ? // There is a floor and there is a sky in every mirror.
              `vec3 away = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
        gleam = (gleam + 0.14 + 0.5 * smoothstep(-0.3, 0.5, away.y)) * mix(${told(mirror)}, ${told(coat)}, smoothstep(0.5, 0.97, abs(dot(normal, normalize(vViewPosition)))));`
            : `gleam *= ${told(coat)};`
        }
        dim = ${dark.toFixed(3)} * (1.0 - ${fade.toFixed(3)} * (1.0 - smoothstep(1.4, 5.4, vHigh)));
        gl_FragColor = vec4(gleam + ${told(color)} * dim * 0.25, clamp(dim + dot(gleam, vec3(0.3)), 0.0, 1.0));`,
      )
      // Over what is bright a little light more is a little more, and not the veil that it would be over what is dark.
      .replace('#include <colorspace_fragment>', 'vec3 plain = gl_FragColor.rgb;\n#include <colorspace_fragment>\ngl_FragColor.rgb = mix(plain, gl_FragColor.rgb, dim);')
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHigh = position.y;')
  }
  return alive(material, `glass ${dark} ${fade} ${color} ${coat}`)
}

/** Coloured glass, before the gleam on it: each colour of what is behind it is let through by so much. */
function tinted(through: string): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ color: through, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  material.blending = THREE.CustomBlending
  material.blendSrc = THREE.ZeroFactor
  material.blendDst = THREE.SrcColorFactor
  return alive(material, 'tinted')
}

/** Brown clouds in honey: what they cut combs of, once from a turtle. */
const shell = () =>
  drawn(512, 512, (pen) => {
    pen.fillStyle = '#7c3f13'
    pen.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 150; i++) {
      const light = i % 5 === 0
      const [x, y, r] = [own(i, 1) * 512, own(i, 2) * 512, 22 + 62 * own(i, 3) ** 2]
      for (const [a, b] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]] as const) {
        pen.save()
        pen.translate(x + a, y + b)
        pen.rotate(own(i, 4) * 3)
        pen.scale(1, 0.45 + 0.5 * own(i, 5))
        const cloud = pen.createRadialGradient(0, 0, 0, 0, 0, r)
        const ink = light ? '188,104,34' : '24,9,4'
        cloud.addColorStop(0, `rgba(${ink},${light ? 0.7 : 0.95})`)
        cloud.addColorStop(0.55, `rgba(${ink},${light ? 0.4 : 0.8})`)
        cloud.addColorStop(1, `rgba(${ink},0)`)
        pen.fillStyle = cloud
        pen.fillRect(-r, -r, 2 * r, 2 * r)
        pen.restore()
      }
    }
  }, true)

const LOOKS: Record<Frame['look'], () => THREE.MeshPhysicalMaterial> = {
  ink: () => new THREE.MeshPhysicalMaterial({ color: '#0b0b0d', roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.12 }),
  shell: () => new THREE.MeshPhysicalMaterial({ map: shell(), roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.1 }),
  crystal: () => new THREE.MeshPhysicalMaterial({ color: '#cfdadc', roughness: 0.08, ior: 1.5, transparent: true, side: THREE.DoubleSide, envMapIntensity: 1.1 }),
  gold: () => new THREE.MeshPhysicalMaterial({ color: '#a88a50', roughness: 0.24, metalness: 1 }),
  steel: () => new THREE.MeshPhysicalMaterial({ color: '#a9adb2', roughness: 0.24, metalness: 1 }),
  gun: () => new THREE.MeshPhysicalMaterial({ color: '#4a4d52', roughness: 0.3, metalness: 1 }),
}
function frameOf(look: Frame['look']): THREE.MeshPhysicalMaterial {
  const material = LOOKS[look]()
  if (look !== 'crystal') return alive(material, 'frame')
  // Clear as water where it is looked straight through, and white where it is looked along.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
      float along = 1.0 - abs(dot(normal, normalize(vViewPosition)));
      vec3 gleam = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
      float body = 0.16 + 0.6 * pow(along, 2.2);
      gl_FragColor = vec4(mix(diffuseColor.rgb * 0.5, reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, 0.6) + gleam / max(body, 0.2), clamp(body + dot(gleam, vec3(0.3)), 0.0, 1.0));`)
  }
  return alive(material, 'crystal')
}

/** The line round a glass, from its middle, outward being to the right. */
function outline({ wide, high, square, sides, taper = 0, drop = 0, lift = 0, half }: Frame): (angle: number) => Flat {
  return (angle) => {
    const [c, s] = [cos(angle), sin(angle)]
    // What hangs like a drop is round below. Of sides that are rounded where they meet.
    const p = drop && s < 0 ? 2.05 : square
    const far = sides ? Array.from({ length: sides }, (_, k) => max(0, cos(angle - ((k + 0.5) / sides) * TURN)) ** 22).reduce((sum, v) => sum + v, 0) ** (-1 / 22) * 0.9 : (abs(c) ** p + abs(s) ** p) ** (-1 / p)
    let y = s * far * high
    if (y < 0) y *= 1 + drop
    else if (half) y *= 0.42
    return [c * far * wide * (1 + (taper * y) / high) + 1.5 * drop * max(0, -s), y + lift * max(0, c) ** 2 * max(0, s)]
  }
}

/** Two shapes as one, with the corner between them filled. */
const melted = (a: number, b: number, k: number) => {
  const h = max(0, k - abs(a - b)) / k
  return min(a, b) - (h * h * k) / 4
}
/** What is in both of them. */
const both = (a: number, b: number) => -melted(-a, -b, 0.1)

/**
 * The outer line of a front that is cut out of one plate: round two glasses, over the nose, and out to where the
 * temples begin; from the middle above to the middle below, on the right. Or all round the piece over one glass.
 */
function cut(o: Frame, apart: number, { rim, brow, bridge, keyhole }: NonNullable<Frame['plate']>): Flat[] {
  const browed = o.wire?.browed
  const round = outline(o)
  const lens = outside(Array.from({ length: 128 }, (_, i) => round((i / 128) * TURN)))
  /** How far it is out of the plate. */
  const out = (x0: number, y: number) => {
    const x = abs(x0) - apart
    const glass = lens(x, y)
    const far = hypot(x, y) || 1
    const ring = glass - rim * (1 + brow * smoothstep(y / far, 0.1, 0.8))
    // Over the nose: hollow below, where that is, or cut out as a keyhole is.
    const middle = o.high * 0.36
    const over = max(abs(x0) - apart + 0.6 * o.wide, y - middle - bridge / 2 - 0.1 * (1 - (x0 / 1.2) ** 2), middle - bridge / 2 + (keyhole ? 0.12 : 0.3) * (1 - (x0 / 1.1) ** 2) - y)
    const end = max(abs(x - o.wide - rim + 0.1) - 0.42, abs(y - o.high * 0.52) - 0.34 - 0.1 * brow)
    if (browed) return both(both(melted(ring, end, 0.45), -glass), o.high * (0.16 - (0.14 * x) / o.wide) - y)
    return melted(melted(ring, over, 0.5), end, 0.45)
  }
  const E = 1e-3
  const slope = (x: number, y: number): [number, number, number] => {
    const at = out(x, y)
    return [at, (out(x + E, y) - at) / E, (out(x, y + E) - at) / E]
  }
  // Down on to it from above, and then along it.
  let [x, y] = [browed ? apart : 0, 3]
  while (out(x, y) > 0) y -= 0.02
  const all: Flat[] = []
  for (let i = 0; i < 900; i++) {
    for (let k = 0; k < 3; k++) {
      const [at, dx, dy] = slope(x, y)
      const much = at / (dx * dx + dy * dy + 1e-9)
      ;[x, y] = [x - (i ? dx * much : 0), y - dy * much]
    }
    all.push([x, y])
    const [, dx, dy] = slope(x, y)
    const long = hypot(dx, dy) || 1
    ;[x, y] = [x + (dy / long) * 0.07, y - (dx / long) * 0.07]
    if (i > 20 && (browed ? hypot(x - all[0]![0], y - all[0]![1]) < 0.06 : x <= 0)) break
  }
  if (browed) return all
  const last = all.at(-1)!
  if (last[0] < 0.03) last[0] = 0
  else all.push([0, last[1]])
  return all
}

/** The picture on what is seen from the side. */
const SIDE: Picture = [0.5, 3.5, 7, 7]

/** A smooth line through so many places. */
const through = (n: number, ...places: THREE.Vector3[]) => new THREE.CatmullRomCurve3(places, false, 'centripetal').getPoints(n)
export const UP = () => vector(0, 1, 0.0001)
/** From the front straight back over an ear, and down behind it. */
export const back = (side: number, x: number, y: number, z: number) => {
  const high = (at: number) => lerp(y, 4.15, (z - at) / (z - 1.6))
  return through(80, vector(side * x, y, z), vector(side * lerp(x, 7.8, 0.3), high(z - 1.4), z - 1.4), vector(side * max(7.72, min(x, 7.9)), high(6.2), 6.2), vector(side * 8.2, 4.15, 1.6), vector(side * 8.28, 3.7, -0.7), vector(side * 8.05, 2.1, -2.2), vector(side * 7.8, 0.2, -2.9))
}
/** Round at both its ends. */
const ended = (i: number, last: number) => Math.sqrt(clamp(min(i, last - i) / 2.5, 0.001, 1))

const barrel = (x: number, y: number, z: number, wide: number, high: number) => new THREE.CylinderGeometry(wide, wide, high, 12).translate(x, y, z)

function framed(o: Frame): THREE.Object3D {
  const made = new Made()
  const front = before(o.out)
  const level = o.level ?? LEVEL
  const apart = o.wide + (o.gap ?? 0.88)
  const round = outline(o)
  const frame = frameOf(o.look)
  const metal = o.wire && !o.wire.browed && !o.wire.none ? frame : frameOf(o.look === 'gold' || o.look === 'shell' ? 'gold' : 'steel')
  const [sleeve, cushion] = [frameOf(o.look === 'gold' ? 'shell' : 'ink'), silicone()]
  const clear = o.look === 'crystal'
  // Its own body is behind the lenses, and both are drawn after the lashes, which are seen through them.
  const own = { order: clear ? 1.9 : 0 }
  const ground = edged()
  const lens = glass(o.glass)
  const tint = o.glass.through ? tinted(o.glass.through) : null
  /** A place on the front, `much` of the way from the middle of a glass to its rim. */
  const spot = (side: number, angle: number, much = 1, out = 0) => {
    const [x, y] = round(angle)
    const at = vector(side * (apart + x * much), level + y * much, 0)
    return at.setZ(front(at.x, at.y) + out)
  }
  const ring = (side: number) => Array.from({ length: 128 }, (_, i) => spot(side, (i / 128) * TURN))
  const outward = (side: number, line: THREE.Vector3[]) => (i: number) => vector(line[i]!.x - side * apart, line[i]!.y - level, 0)
  // The corner the temple starts from.
  const { plate: sort, wire } = o
  const flat = sort && !wire
  const corner = sort ? [apart + o.wide + sort.rim + 0.14, level + o.high * 0.52] : [apart + round(0.36)[0] + 0.5, level + round(0.36)[1]]
  const [cx, cy] = corner as Flat
  const thick = sort?.thick ?? 0.16

  if (sort) {
    const half = cut(o, apart, sort).map(([x, y]): Flat => [x, y + level])
    if (wire) for (const side of [-1, 1]) made.add(frame, cutOut(half.map(([x, y]): Flat => [side * x, y]), [], thick, front))
    else {
    const whole = [...half, ...half.slice(1, -1).reverse().map(([x, y]): Flat => [-x, y])]
    const holes = [-1, 1].map((side) => Array.from({ length: 128 }, (_, i): Flat => { const p = spot(side, (i / 128) * TURN); return [p.x, p.y] }))
    made.add(frame, cutOut(whole, holes, thick, front), own)
    }
  }
  for (const side of [-1, 1]) {
    // A lens is a piece of a ball.
    const bulge = 0.3
    const pane = () => sheet(72, 10, (u, v, into) => into.copy(spot(side, u * TURN, max(0.001, v), bulge * (1 - v * v) - 0.02)), true)
    if (tint) made.add(tint, pane(), { order: 2, casts: false })
    made.add(lens, pane(), { order: 2.1, casts: o.glass.dark > 0.5 })

    if (wire?.none) {
      // The edge of the glass itself, ground and polished: green, for there is much of it to look through.
      const line = ring(side)
      made.add(ground, bar(line.map((p) => p.clone().add(vector(0, 0, -0.03))), outward(side, line), () => [0.035, 0.2], true), { order: 2.05, casts: false })
      // It is held by a screw on either side.
      for (const angle of [PI - 0.3, 0.36]) {
        const p = spot(side, angle, 0.93, 0.06)
        made.add(metal, new THREE.CylinderGeometry(0.1, 0.12, 0.09, 14).rotateX(PI / 2).translate(p.x, p.y, p.z))
      }
    } else if (wire) {
      const line = ring(side)
      made.add(metal, bar(line, outward(side, line), () => [0.115, 0.17], true))
    }
    const z = front(cx, cy)
    if (sort) {
      const line = back(side, cx, cy, z - thick / 2 + 0.03)
      const [high, wide] = o.temple
      const size = (i: number): [number, number] => [high * (1 - 0.38 * smoothstep(i, 8, 52) + 0.12 * smoothstep(i, 58, 76)) * ended(i + 4, 84), wide * ended(i + 4, 84)]
      made.add(frame, pictured(bar(line, UP, size), SIDE, true), own)
      // What stiffens it is seen in it.
      if (clear) made.add(metal, bar(line.slice(1, 74), UP, (i) => [i < 9 ? 0.34 : 0.17, 0.06]))
      // The hinge in the corner, and the pins that hold it, which go through to the outside.
      made.add(metal, barrel(side * (cx - wide / 2 - 0.09), cy, z - thick / 2 - 0.1, 0.1, 0.42))
      made.add(metal, new THREE.CapsuleGeometry(0.045, 0.16, 3, 10).rotateZ(side * -0.5).translate(side * (cx - 0.02), cy + 0.04, z + thick / 2 - 0.012))
      const pin = line[7]!
      made.add(metal, new THREE.CapsuleGeometry(0.045, 0.16, 3, 10).rotateX(0.5).translate(pin.x + side * (wide / 2 - 0.012), pin.y + 0.02, pin.z))
    } else {
      // Out of the rim, round the corner, a hinge, and a wire to the ear with a sleeve on its end.
      const from = spot(side, 0.36, wire?.none ? 0.93 : 1, wire?.none ? 0.09 : 0)
      made.add(metal, bar(through(24, from, vector(side * (cx - 0.12), cy, z + 0.03), vector(side * (cx + 0.02), cy, z - 0.14), vector(side * (cx + 0.05), cy, z - 0.62)), UP, () => [0.26, 0.1]))
      made.add(metal, barrel(side * (cx + 0.02), cy, z - 0.62, 0.085, 0.34))
      const line = back(side, cx + 0.05, cy, z - 0.6)
      made.add(metal, bar(line.slice(0, 60), UP, () => o.temple))
      made.add(sleeve, pictured(bar(line.slice(48), UP, (i) => [lerp(0.24, 0.42, smoothstep(i, 0, 22)) * ended(i, 32), 0.22 * ended(i, 32)]), SIDE, true))
    }

    // What it stands on the nose with: a cushion on a wire, or a part of the frame.
    if (wire) {
      const [px, py, pz] = [1.41, min(level, 3.6) - 0.72, 10.28 + (o.out ?? 0) * 1.1]
      const arm = spot(side, PI + 0.12, wire.none ? 0.93 : 1, -0.05)
      made.add(metal, bar(through(24, arm, vector(side * (abs(arm.x) + 0.14), arm.y - 0.02, arm.z - 0.42), vector(side * (px + 0.34), lerp(arm.y, py, 0.5), pz + 0.12), vector(side * (px + 0.2), py, pz - 0.02), vector(side * (px + 0.08), py, pz)), UP, () => [0.07, 0.07]))
      const pad = new THREE.SphereGeometry(1, 20, 14).scale(0.1, 0.62, 0.34).rotateY(side * -0.52).rotateZ(side * 0.2).translate(side * px, py, pz)
      made.add(cushion, pad, { order: 1.8, casts: false })
    } else if (sort) {
      const pad = new THREE.SphereGeometry(1, 20, 14).scale(0.15, 0.6, 0.5).rotateY(side * -0.5).rotateZ(side * 0.2).translate(side * (apart - o.wide - 0.02), level - 0.8, front(1, level) - 0.36)
      made.add(frame, pictured(pad, SIDE, true), own)
    }
  }
  if (!flat) {
    const reach = apart - o.wide
    const half = reach + (wire?.none ? 0.3 : 0.14)
    const arch = (high: number, rise: number, far: number, size: [number, number]) => {
      const line = Array.from({ length: 25 }, (_, i) => {
        const x = (i / 12 - 1) * far
        const y = level + high + rise * (1 - (x / far) ** 2)
        return vector(x, y, front(x, y) + (wire?.none ? 0.08 * abs(i / 12 - 1) : 0))
      })
      made.add(metal, bar(line, UP, () => size))
    }
    // It ends on the rims, wherever those are so high.
    const at = (high: number) => {
      let angle = PI
      while (angle > PI / 2 && round(angle)[1] < high) angle -= 0.01
      return apart + round(angle)[0]
    }
    const low = o.half ? 0.1 : o.high * (wire?.double ? 0.12 : 0.3)
    arch(low, wire?.double ? 0.42 : 0.36, wire?.none ? half : at(low) + 0.02, [0.15, 0.15])
    if (wire?.double) arch(o.high * 0.86, 0.05, at(o.high * 0.86) + 0.02, [0.2, 0.12])
  }
  return made.done()
}

/** Soft and clear, as the cushions are. */
function silicone(): THREE.MeshPhysicalMaterial {
  return alive(new THREE.MeshPhysicalMaterial({ color: '#d9d3c6', roughness: 0.25, transparent: true, opacity: 0.55, envMapIntensity: 0.8 }), 'frame')
}
const edged = () => alive(new THREE.MeshPhysicalMaterial({ color: '#7fa396', roughness: 0.15, transparent: true, opacity: 0.6, envMapIntensity: 1.2 }), 'frame')

/** One pane from temple to temple that throws everything back, and rubber where it touches. */
function shield(): THREE.Object3D {
  const made = new Made()
  const [HALF, ROUND] = [6.9, 8.3]
  const face = (x: number, y: number) => 12.15 - ROUND + Math.sqrt(ROUND * ROUND - x * x) - 0.022 * (y - 3.6) ** 2 + (y - 4) * 0.06
  const above = (x: number) => 5.85 - 0.012 * x * x - 0.00035 * x ** 4 - 0.5 * smoothstep(abs(x), 3.4, HALF)
  // Cut out over the nose, and drawn up to the temples.
  const below = (x: number) => 0.72 + 2.35 * Math.exp(-((x / 1.02) ** 2)) + 0.0011 * x ** 4
  const spot = (x: number, y: number, out = 0) => vector(x, y, face(x, y) + out)
  // Over it a rim, which comes down round its ends to where the temples begin; and below it nothing but its own edge.
  const down = (x: number) => smoothstep(abs(x), 4.9, HALF)
  const over = (x: number) => lerp(above(x) - 0.06, (above(x) + below(x)) / 2, down(x))
  made.add(glass({ dark: 0.97, color: '#05070c', coat: '#ff8a2a', mirror: '#5a2cff' }), sheet(120, 24, (u, v, into) => {
    const x = HALF * (1 - 2 * u)
    into.copy(spot(x, lerp(below(x), over(x), v)))
  }), { order: 2.1 })
  const matt = alive(new THREE.MeshPhysicalMaterial({ color: '#101114', roughness: 0.5 }), 'frame')
  const rubber = alive(new THREE.MeshPhysicalMaterial({ color: '#24262a', roughness: 0.85 }), 'frame')
  const along = (far: number, line: (x: number) => number, out: number) => Array.from({ length: 101 }, (_, i) => { const x = lerp(-far, far, i / 100); return spot(x, line(x), out) })
  const rim = along(HALF + 0.12, over, -0.05)
  made.add(matt, bar(rim, UP, (i) => { const x = rim[i]!.x; return [lerp(0.44, 1.32, down(x)), 0.36] }))
  made.add(matt, bar(along(HALF - 0.2, below, 0), UP, () => [0.06, 0.12]))
  // On the nose.
  const saddle = through(40, vector(-1.55, 0.95, 10.75), vector(-1.32, 2.2, 10.85), vector(-0.75, 3.05, 11.3), vector(0, 3.3, 11.5), vector(0.75, 3.05, 11.3), vector(1.32, 2.2, 10.85), vector(1.55, 0.95, 10.75))
  made.add(rubber, bar(saddle, (i) => vector(saddle[i]!.x * 0.4, 0, 1), (i) => [0.62 * ended(i, 40), 0.24 * ended(i, 40)]))
  for (const side of [-1, 1]) {
    const from = rim[side < 0 ? 0 : 100]!
    const line = back(side, abs(from.x) - 0.04, from.y, from.z + 0.12)
    made.add(matt, bar(line, UP, (i) => [lerp(1.28, 0.7, smoothstep(i, 0, 44)) * ended(i + 4, 84), 0.32 * ended(i + 4, 84)]))
    made.add(rubber, bar(line.slice(44), UP, (i) => [0.8 * ended(i, 36), 0.38 * ended(i, 36)]))
  }
  return made.done()
}

export const glasses = (name: Name): THREE.Object3D => (name === 'sport' ? shield() : framed(FRAMES[name]))
