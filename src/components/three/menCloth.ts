import * as THREE from 'three'
import { DYED } from './menFigure'
import { SHADED } from './menLight'
import { drawn } from './menShape'

/**
 * What the clothes of `/men` are made of. A garment's own picture has five to
 * eleven points to the centimetre; from as near as a face is looked at, that is
 * a blur. So the cloth itself is drawn here, by the metre: a small tile of each
 * weave, repeated over the garment by how many centimetres it is across. Some
 * garments have a picture as well, with their seams and their wear, and some
 * nothing but the weave and a colour.
 */

/** One place in a tile, from 0 to 1 both ways: how high the thread is, how much of the colour it gives back, and how much of it is chalk. */
type Draw = (x: number, y: number) => [height: number, shade: number, chalk?: number]

interface Weave {
  /** How many centimetres the tile is across. */
  cm: number
  /** How many centimetres there are between its lowest thread and its highest. */
  deep: number
  draw: Draw
  look?: THREE.MeshPhysicalMaterialParameters
}

const wave = (x: number) => 0.5 + 0.5 * Math.cos(x * Math.PI * 2)
const fract = (x: number) => x - Math.floor(x)
/** The same at the same place every time, and nothing like the next. */
const chance = (x: number, y: number, seed: number) => fract(Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453)
/** Clouds, `cells` to the tile, that go on where the next tile begins. */
function cloud(x: number, y: number, cells: number, seed: number): number {
  const at = (i: number, j: number) => chance(i % cells, j % cells, seed)
  const i = Math.floor(x * cells)
  const j = Math.floor(y * cells)
  const ease = (t: number) => t * t * (3 - 2 * t)
  const a = ease(x * cells - i)
  const b = ease(y * cells - j)
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
}
/** Fibres that lie anyhow: clouds of three sizes. */
const fuzz = (x: number, y: number, seed: number) => 0.5 * cloud(x, y, 24, seed) + 0.3 * cloud(x, y, 53, seed + 1) + 0.2 * cloud(x, y, 101, seed + 2)

/** Threads over two and under two, each row one further, so that ribs go across: `ribs` to the tile, some of them thicker. */
const twilled =
  (ribs: number, uneven: number): Draw =>
  (x, y) => {
    const rib = wave((x + y) * ribs)
    return [rib * (0.72 + 0.28 * wave(y * ribs * 2)), 0.8 + 0.2 * rib + uneven * (cloud(x, y, 9, 4) - 0.5)]
  }

/** One over, one under. */
const plaited =
  (threads: number, uneven: number): Draw =>
  (x, y) => {
    const [i, j] = [Math.floor(x * threads), Math.floor(y * threads)]
    const [u, v] = [Math.sin(Math.PI * fract(x * threads)), Math.sin(Math.PI * fract(y * threads))]
    const over = (i + j) % 2 === 0
    const high = over ? 0.55 + 0.45 * u * Math.sqrt(v) : 0.1 + 0.35 * v * Math.sqrt(u)
    return [high, 0.86 + 0.14 * high + uneven * (chance(over ? i : -1, over ? -1 : j, 5) - 0.5)]
  }

/** Small Vs in columns, as all that is knitted has them. */
const looped =
  (columns: number, rows: number): Draw =>
  (x, y) => {
    const u = fract(x * columns)
    const off = Math.abs(u - 0.5)
    const high = (0.45 + 0.55 * wave(y * rows + off * 1.1)) * Math.min(1, 1.6 * Math.sin(Math.PI * u)) * (1 - off)
    return [high, 0.78 + 0.22 * high]
  }

const jersey = looped(24, 32)
const thick = looped(28, 36)
const serge = twilled(20, 0)
const jeans = twilled(14, 0.12)

const flannel: Draw = (x, y) => {
  const [rib] = serge(x, y)
  return [0.7 * rib + 0.3 * fuzz(x, y, 30), 0.88 + 0.08 * rib + 0.1 * fuzz(x, y, 31)]
}

const grey = (sheen: number, sheenRoughness = 0.55, color = '#8b8f98') => ({ sheen, sheenRoughness, sheenColor: new THREE.Color(color) })

const WEAVES = {
  plain: { cm: 4, deep: 0, draw: () => [0.5, 1] },
  metal: { cm: 4, deep: 0, draw: () => [0.5, 1], look: { metalness: 1, envMapIntensity: 1.2 } },
  /** The right side of a T-shirt. */
  jersey: { cm: 2, deep: 0.012, draw: jersey },
  /** The right side of a hoodie: coarser, and a little fluffy. */
  fleece: {
    cm: 3.2,
    deep: 0.022,
    draw: (x, y) => {
      const [high, shade] = thick(x, y)
      return [0.75 * high + 0.25 * fuzz(x, y, 1), shade * (0.92 + 0.16 * fuzz(x, y, 7))]
    },
    look: grey(0.4),
  },
  rib: {
    cm: 3,
    deep: 0.09,
    draw: (x, y) => {
      const rib = wave(x * 9)
      const [knit] = looped(27, 24)(x, y)
      return [rib * (0.8 + 0.2 * knit), 0.5 + 0.42 * rib + 0.08 * knit]
    },
    look: grey(0.3),
  },
  /** Small hollows in rows, each row half a hollow on. */
  pique: {
    cm: 2,
    deep: 0.022,
    draw: (x, y) => {
      const row = Math.floor(y * 14)
      const hollow = Math.max(0, 1 - 9 * ((fract(x * 14 + (row % 2) / 2) - 0.5) ** 2 + (fract(y * 14) - 0.5) ** 2))
      return [1 - hollow, 1 - 0.26 * hollow]
    },
  },
  /** Woven so tight that little shows but the shine, and it is never quite flat. */
  nylon: {
    cm: 9,
    deep: 0.09,
    draw: (x, y) => [0.56 * cloud(x, y, 5, 11) + 0.28 * cloud(x, y, 11, 12) + 0.1 * cloud(x, y, 23, 13) + 0.06 * wave(x * 90) * wave(y * 90), 1],
    look: { ...grey(0.35, 0.35, '#aab4c4'), envMapIntensity: 1 },
  },
  felt: { cm: 6, deep: 0.05, draw: (x, y) => [0.7 * fuzz(x, y, 20) + 0.3 * wave((x + y) * 30), 0.84 + 0.26 * fuzz(x, y, 23)], look: grey(0.8) },
  /** Smooth wool, as suits are made of: a fine twill under a little fluff. */
  wool: { cm: 2, deep: 0.01, draw: flannel, look: grey(0.3) },
  /** The same, and a line of chalk down every two centimetres. */
  chalk: { cm: 2, deep: 0.01, draw: (x, y) => [...(flannel(x, y) as [number, number]), Math.max(0, 1 - Math.abs(x - 0.5) * 48) * (0.35 + 0.65 * wave(y * 20))], look: grey(0.3) },
  twill: { cm: 2, deep: 0.016, draw: twilled(16, 0.1) },
  /** Between its blue ribs the white thread shows. */
  denim: {
    cm: 2,
    deep: 0.02,
    draw: (x, y) => {
      const [high, shade] = jeans(x, y)
      return [high, shade + (high < 0.3 ? 0.12 : 0) + 0.1 * (cloud(x, y, 48, 3) - 0.5)]
    },
  },
  poplin: { cm: 1.6, deep: 0.007, draw: plaited(48, 0.05) },
  linen: { cm: 3, deep: 0.02, draw: plaited(36, 0.2) },
  velvet: { cm: 5, deep: 0.02, draw: (x, y) => [fuzz(x, y, 40), 0.8 + 0.2 * cloud(x, y, 6, 41)], look: { ...grey(1, 0.3, '#c9c4d6'), specularIntensity: 0.15 } },
  satin: { cm: 2, deep: 0.004, draw: (x, y) => [wave(x * 64), 0.96 + 0.04 * cloud(x, y, 8, 50)], look: { envMapIntensity: 1.1 } },
  leather: {
    cm: 4,
    deep: 0.05,
    draw: (x, y) => {
      const crease = Math.min(1, 3 * Math.abs(cloud(x, y, 22, 60) - cloud(x, y, 29, 61)))
      return [crease, 0.88 + 0.12 * crease]
    },
    look: { clearcoat: 0.25, clearcoatRoughness: 0.45, envMapIntensity: 1 },
  },
  /** Silk down and cotton across, so that it is ribbed across its stripes. */
  bekasab: {
    cm: 1.6,
    deep: 0.02,
    draw: (x, y) => {
      const rib = Math.sin(Math.PI * fract(y * 18))
      return [rib, 0.8 + 0.2 * rib + 0.05 * (chance(Math.floor(x * 60), 1, 6) - 0.5)]
    },
    look: { envMapIntensity: 1 },
  },
} satisfies Record<string, Weave>

export type WeaveName = keyof typeof WEAVES

/** The stripes of a chapan, each so many centimetres broad. */
const STRIPES: readonly [color: string, cm: number][] = [
  ['#1f4a3a', 1.5],
  ['#e9dcc0', 0.18],
  ['#5a2350', 1.1],
  ['#e9dcc0', 0.18],
  ['#1f4a3a', 0.9],
  ['#b3852f', 0.35],
  ['#1d2f55', 1.4],
  ['#d8c9a5', 0.15],
  ['#7c1f2b', 0.8],
  ['#d8c9a5', 0.15],
  ['#1d2f55', 0.7],
  ['#2d6b55', 0.9],
]
const REPEAT = STRIPES.reduce((sum, [, cm]) => sum + cm, 0)

let stripes: THREE.Texture | undefined
/** The coloured threads of a weave that has more than one colour, over so many centimetres. */
function printed(weave: WeaveName | undefined, cm: number): THREE.Texture | null {
  if (weave !== 'bekasab') return null
  stripes ??= drawn(
    1024,
    4,
    (pen) => {
      let from = 0
      for (const [color, wide] of STRIPES) {
        pen.fillStyle = color
        pen.fillRect((from / REPEAT) * 1024, 0, (wide / REPEAT) * 1024 + 1, 4)
        from += wide
      }
    },
    true,
  )
  // A copy has the same picture on the card, and a measure of its own.
  const map = stripes.clone()
  map.repeat.set(cm / REPEAT, 1)
  return map
}

/** Points along the side of a tile. */
const SIDE = 256
/** The colour a thread gives back is written as a part of this, for some give back more than the cloth does as a whole. */
const MOST = 1.2
const tiles = new Map<WeaveName, THREE.DataTexture>()

/** The tile of a weave: which way it slopes, how light it is, and its chalk. Drawn when it is first worn, and kept. */
export function tileOf(name: WeaveName): THREE.DataTexture {
  const had = tiles.get(name)
  if (had) return had
  const { cm, deep, draw }: Weave = WEAVES[name]
  const high = new Float32Array(SIDE * SIDE)
  const data = new Uint8Array(SIDE * SIDE * 4)
  for (let j = 0, i = 0; j < SIDE; j++) {
    for (let k = 0; k < SIDE; k++, i++) {
      const [height, shade, chalk = 0] = draw((k + 0.5) / SIDE, (j + 0.5) / SIDE)
      high[i] = height
      data[i * 4 + 2] = Math.min(255, (shade / MOST) * 255)
      data[i * 4 + 3] = chalk * 255
    }
  }
  const steep = (deep * SIDE) / cm / 2
  for (let j = 0, i = 0; j < SIDE; j++) {
    for (let k = 0; k < SIDE; k++, i++) {
      const at = (x: number, y: number) => high[((y + SIDE) % SIDE) * SIDE + ((x + SIDE) % SIDE)]!
      data[i * 4] = 127.5 + 127.5 * Math.max(-1, Math.min(1, (at(k - 1, j) - at(k + 1, j)) * steep))
      data[i * 4 + 1] = 127.5 + 127.5 * Math.max(-1, Math.min(1, (at(k, j - 1) - at(k, j + 1)) * steep))
    }
  }
  const tile = new THREE.DataTexture(data, SIDE, SIDE)
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping
  tile.magFilter = THREE.LinearFilter
  tile.minFilter = THREE.LinearMipmapLinearFilter
  tile.generateMipmaps = true
  tile.anisotropy = 8
  tile.needsUpdate = true
  tiles.set(name, tile)
  return tile
}

/** One stuff that a garment is made of, as `tools/portrait/wear/export.py` writes it. */
export interface Stuff {
  color?: string
  rough?: number
  /** How many centimetres of cloth its places are across. */
  cm?: number
  weave?: WeaveName
  /** Whether it can be dyed; and how light its picture is on the whole, or the part of it that takes the colour. */
  dye?: 1
  mid?: number
}

const LUMA = /* glsl */ `dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))`

export function cloth({ color = '#ffffff', rough = 0.85, cm = 100, weave, dye, mid }: Stuff, picture: THREE.Texture | null, normalMap: THREE.Texture | null): THREE.MeshPhysicalMaterial {
  const made: Weave | undefined = weave && WEAVES[weave]
  const map = picture ?? printed(weave, cm)
  const material = new THREE.MeshPhysicalMaterial({ map, normalMap, color, roughness: rough, side: THREE.DoubleSide, specularIntensity: 0.5, envMapIntensity: 0.75, ...made?.look })
  // The pictures are read from the top (`paint`), so that what is up in this one is down.
  material.normalScale.set(1, -1)
  // Two that differ in these are two programs: three tells them apart by them.
  material.defines = { ...material.defines, ...(made && { WOVEN: '' }), ...(dye && { TAKES_DYE: '' }) }
  const { r, g, b } = material.color
  const uniforms = {
    ...DYED,
    // The stripes are about as light as this on the whole.
    mid: { value: mid ?? (map ? 0.05 : 0.2126 * r + 0.7152 * g + 0.0722 * b) },
    ...(made && { weave: { value: tileOf(weave!) }, tiles: { value: cm / made.cm } }),
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float open;\nvarying float vOpen;\nuniform float tiles;\nvarying vec2 vWoven;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOpen = open;\nvWoven = uv * tiles;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vOpen;\nvarying vec2 vWoven;\nuniform sampler2D weave;\nuniform vec3 dye;\nuniform float dyed, mid;')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
        #ifdef TAKES_DYE
          // As light and as dark as it was, here and there, about another colour.
          diffuseColor.rgb = mix(diffuseColor.rgb, min(dye * pow(${LUMA} / mid, 0.8), vec3(0.92)), dyed);
        #endif
        #ifdef WOVEN
          vec4 thread = texture2D(weave, vWoven);
          diffuseColor.rgb = mix(diffuseColor.rgb * thread.b * ${MOST.toFixed(1)}, vec3(0.42), thread.a * 0.8);
        #endif`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
        #ifdef WOVEN
        {
          // The way the tile runs over the cloth here, as three has it for its own pictures of relief.
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec2 ux = dFdx(vWoven), uy = dFdy(vWoven);
          vec3 q1 = cross(sy, normal), q0 = cross(normal, sx);
          vec3 along = q1 * ux.x + q0 * uy.x, over = q1 * ux.y + q0 * uy.y;
          float size = max(dot(along, along), dot(over, over));
          vec2 slope = (thread.rg * 2.0 - 1.0) * faceDirection;
          normal = normalize(normal + (along * slope.x + over * slope.y) * (size > 0.0 ? inversesqrt(size) : 0.0));
        }
        #endif`,
      )
      .replace('#include <aomap_fragment>', SHADED('vOpen'))
  }
  return material
}
