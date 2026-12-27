import * as THREE from 'three'
import type { DeviceTier } from '@/hooks/useDeviceTier'
import { keptLook } from '@/lib/look'
import { FALLS, menBase, type MenChoice } from '@/lib/men'
import { menFiles, unzipped } from '@/lib/menFiles'
import type { Styled } from './menHair'
import { hire, type Hired } from './menHire'
import { SHADED, lamps } from './menLight'
import type { Vec } from './menMath'
import { MOVE, MOVE_GLSL, alive, fleshShade } from './menMove'
import { Skull, reachMap } from './menShape'
import { HAIR_DYE, HAT, Strands, type Dye } from './menStrands'

/**
 * The person of the `/men` page: a head, a jumper, two eyes and every hair,
 * out of two files made from twenty-three photographs (README → The /men page).
 * The first is numbers only, the second the skin's own colour with the light of
 * the room taken out of it, so that the lamps here can light it again.
 */

export interface Eye {
  center: Vec
  gaze: Vec
  upper: Vec[]
  lower: Vec[]
}

type Tuft = 'hair' | 'brows' | 'lashes'
export type Part = `${'head' | 'body'}${'Position' | 'Normal' | 'Uv' | 'Index'}` | 'headLook' | 'bodyOpen' | `${Tuft}${'Root' | 'Way'}`

/** One table of the file: `count` rows of `stride` numbers, without their last `shift` bits. No stride, and it is an index. */
interface Slice {
  at: number
  count: number
  stride?: number
  shift?: number
  /** Written as they are, not as steps from row to row. */
  plain?: 1
}

export interface Tables<Name extends string> {
  part: (name: Name) => Uint16Array<ArrayBuffer>
}

export interface HeadFile extends Tables<Part> {
  low: Vec
  /** The same for the jumper, which stands lower (tools/portrait/arms/stance.py). */
  bodyLow: Vec
  span: number
  eyes: Eye[]
  /** How many centimetres of knitting the jumper's `uv` runs over. */
  cm: number
}

/**
 * The file: the length of a JSON header, the header, then the tables it names.
 * Neighbours in a table are neighbours on the head, so what is written is the
 * step from one to the next, the low bytes of a column together and then its
 * high ones: that is what makes a megabyte of numbers pack into four tenths.
 */
export function readTables<File extends Tables<never>>(buffer: ArrayBuffer): File {
  const length = new DataView(buffer).getUint32(0, true)
  const { arrays, ...rest } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))) as { arrays: Record<string, Slice> }
  const part = (name: string) => {
    const slice = arrays[name]
    if (!slice) throw new Error(`no ${name} in the file`)
    const { at, count, stride = 1, shift = 0, plain } = slice
    const all = count * stride
    const bytes = new Uint8Array(buffer, 4 + length + at, all * 2)
    const out = new Uint16Array(all)
    if (!slice.stride) {
      // Corners are numbered as they are first met; written is how far each is behind the next new one.
      for (let i = 0, next = 0; i < all; i++) if ((out[i] = next - (bytes[i]! | (bytes[all + i]! << 8))) === next) next++
      return out
    }
    let i = 0
    for (let column = 0; column < stride; column++) {
      for (let row = 0, sum = 0; row < count; row++, i++) {
        const step = bytes[i]! | (bytes[all + i]! << 8)
        const signed = (step >>> 1) ^ -(step & 1)
        sum = plain ? signed : sum + signed
        out[row * stride + column] = sum << shift
      }
    }
    return out
  }
  return { ...rest, part } as unknown as File
}

export const readHead = readTables<HeadFile>

/** The same rows with room after each, up to the four numbers a graphics card reads at once. */
export function padded(rows: Uint16Array, stride: number): Uint16Array<ArrayBuffer> {
  const out = new Uint16Array((rows.length / stride) * 4)
  for (let i = 0, o = 0; i < rows.length; i += stride, o += 4) for (let k = 0; k < stride; k++) out[o + k] = rows[i + k]!
  return out
}

/** A direction is written as where it lands on a square: an octahedron unfolded. */
export function directions(square: Uint16Array): Int16Array<ArrayBuffer> {
  const out = new Int16Array(square.length * 2)
  for (let i = 0, o = 0; i < square.length; i += 2, o += 4) {
    let x = square[i]! / 32767.5 - 1
    let y = square[i + 1]! / 32767.5 - 1
    const z = 1 - Math.abs(x) - Math.abs(y)
    const over = Math.max(0, -z)
    x -= Math.sign(x) * over
    y -= Math.sign(y) * over
    const size = 32767 / Math.hypot(x, y, z)
    out.set([x * size, y * size, z * size], o)
  }
  return out
}

/** Every hair as three points, out of where it stands and how far it goes from there. */
export function tufts(file: HeadFile, name: Tuft): Uint16Array<ArrayBuffer> {
  const root = file.part(`${name}Root`)
  const way = file.part(`${name}Way`)
  const out = new Uint16Array(root.length * 3)
  for (let i = 0, o = 0; i < root.length; i += 3, o += 9) {
    for (let k = 0; k < 3; k++) {
      out[o + k] = root[i + k]!
      out[o + 3 + k] = root[i + k]! + way[i * 2 + k]!
      out[o + 6 + k] = root[i + k]! + way[i * 2 + 3 + k]!
    }
  }
  return out
}

export async function unpack<File extends Tables<never>>(file: Promise<Blob>): Promise<File> {
  return readTables<File>(await unzipped(await file))
}

/** Decoded off the page's own thread, which has a figure to put together meanwhile. */
export async function paint(file: Promise<Blob>, across?: number): Promise<THREE.Texture> {
  const texture = new THREE.Texture(await createImageBitmap(await file, across ? { resizeWidth: across, resizeQuality: 'high' } : undefined))
  // Browsers disagree on turning a bitmap over, so the file's coordinates are read from the top instead.
  texture.flipY = false
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

/** How much of the hair is drawn, beside a good card: strands, ribbons to a strand and bends to a ribbon; and how much wider each is for it. */
const HAIR: Record<DeviceTier | 'sparse', { share: number; children: number; bends: number; width: number }> = {
  high: { share: 1, children: 1, bends: 1, width: 0.0125 },
  medium: { share: 0.75, children: 0.6, bends: 0.75, width: 0.0175 },
  low: { share: 0.5, children: 0.6, bends: 0.6, width: 0.026 },
  sparse: { share: 0.22, children: 0.3, bends: 0.4, width: 0.065 },
}

/** The folds of three faces and the lines of a forehead side by side in one grey picture, and how much of each there is: none, until menLife.ts says. */
export const FOLDS = { folds: { value: null as THREE.Texture | null }, folded: { value: new THREE.Vector4(0, 0, 0, 0) } }

/** The skin of the lids as it is when they are shut, for most of it is folded away at rest; and how far they are, none until menLife.ts says. */
export const LIDS = { lids: { value: null as THREE.Texture | null }, shut: { value: 0 } }

/** What a visitor has dyed the clothes, and whether they have. */
export const DYED = { dye: { value: new THREE.Color() }, dyed: { value: 0 } }

/** Whether a collar stands round the neck, and shades it. */
export const COLLAR = { collar: { value: 1 } }

/** What the scalp looks like: 0 bare; 1 with the shade of hair cut short; 2 in the dark under more of it. And whether the hair in the photographs is taken off it. */
export const CROPPED = { cropped: { value: 0.8 }, bared: { value: 0 } }

/** What the skin's own colour is multiplied by; what the hair leaves on it where it is cut short, and where more of it lies; and how much lighter the brows are than in the photographs. */
export const TONE = { tone: { value: new THREE.Vector3(1, 1, 1) }, stubble: { value: new THREE.Color() }, thicket: { value: new THREE.Color() }, bearded: { value: new THREE.Color() }, browed: { value: new THREE.Color(0, 0, 0) } }

/** Where the sleeves end: how high at the middle of the body, and how much higher for each centimetre to a side and to the front. Above that the arms are in their shade. */
export const CUFF = { cuff: { value: new THREE.Vector3() } }

/**
 * `of` is the head, whose skin folds and has a collar round it; the foot of the
 * neck; or the arms, whose relief is a picture of its own: x and y of the
 * normal, and how much a place shines, which is what tells a nail from skin.
 */
export function skinMaterial(map: THREE.Texture, of: 'face' | 'neck' | 'arms', normalMap: THREE.Texture | null = null): THREE.MeshPhysicalMaterial {
  const [face, arms] = [of === 'face', of === 'arms']
  const material = new THREE.MeshPhysicalMaterial({ map, normalMap, roughness: 0.52, ior: 1.4, envMapIntensity: 0.75 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, FOLDS, LIDS, COLLAR, CROPPED, TONE, CUFF)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float collar;\nuniform vec3 cuff;\nattribute ${face ? 'vec3 look;\nattribute vec3 laid;\nattribute vec4 grown' : arms ? 'vec2 open' : 'float open'};\nvarying vec3 vLook;\nvarying float vGrown, vShorn, vBeard;${face ? '\nvarying float vBrow;\nvarying vec3 vLaid;' : arms ? '\nvarying vec2 vOpen;' : ''}`)
      .replace(
        '#include <begin_vertex>',
        face
          ? /* glsl */ `#include <begin_vertex>
        vec3 rest = (modelMatrix * vec4(position, 1.0)).xyz;
        float hem = -8.5 - rest.z * (0.3615 + 0.0343 * rest.z) - rest.y;
        vLook = vec3(clamp(look.x * (1.0 - 0.6 * collar * smoothstep(-0.9, 0.3, hem)) + shift.w, 0.0, 1.0), look.yz);
        vGrown = grown.x;
        vShorn = grown.y;
        vBeard = grown.z;
        vBrow = grown.w;
        vLaid = laid;`
          : arms
            ? /* glsl */ `#include <begin_vertex>
        // x: how open to the room a place is, y: how much of the inside of a hand it is, or of a nail.
        vec3 rest = (modelMatrix * vec4(position, 1.0)).xyz;
        vOpen = open;
        vOpen.x *= mix(1.0, 0.2, smoothstep(-2.0, 1.5, rest.y - dot(cuff, vec3(1.0, abs(rest.x), rest.z))));
        vLook = vec3(vOpen.x, 0.0, 0.0);
        vGrown = vShorn = vBeard = 0.0;`
            : /* glsl */ `#include <begin_vertex>
        vLook = vec3(open, 0.0, 0.15);
        vGrown = vShorn = vBeard = 0.0;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        // x: how open to the room a place is, y: how thin (the ears), z: how oily.
        varying vec3 vLook;
        // How much of what is seen there is hair, and how much of that has been left by whoever cut it.
        varying float vGrown, vShorn, vBeard;${face ? '\nvarying float vBrow;\n// Where in the picture of the shut lids, and how much of it is seen once they are.\nvarying vec3 vLaid;\nuniform sampler2D lids;\nuniform float shut;' : arms ? '\nvarying vec2 vOpen;' : ''}
        uniform float cropped, bared;
        uniform vec3 tone, stubble, thicket, bearded, browed;
        uniform sampler2D folds;
        uniform vec4 folded;`,
      )
      .replace(
        '#include <map_fragment>',
        !face
          ? // The inside of a hand is lighter than the back of it, in everybody the more the darker they are.
            `#include <map_fragment>\ndiffuseColor.rgb *= ${arms ? 'pow(tone, vec3(1.0 - 0.6 * vOpen.y))' : 'tone'};${arms ? '\nvec3 made = texture2D(normalMap, vNormalMapUv).xyz;' : ''}`
          : /* glsl */ `#include <map_fragment>
        float drawn = vLaid.z * smoothstep(0.1, 0.75, shut);
        if (drawn > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(lids, vLaid.xy).rgb, drawn);
        if (folded.x + folded.y + folded.z + folded.w > 0.002 && vMapUv.x < 0.8)
          diffuseColor.rgb *= exp(dot(vec4(fold(0.0), fold(1.0), fold(2.0), fold(3.0)), folded) * vec3(1.35, 1.6, 1.65));
        // The brows are in the photographs too: what is dark there is hair, and as much of it is there as it is dark.
        diffuseColor.rgb += browed * vBrow * clamp((0.2 - dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))) / 0.16, 0.0, 1.0);
        // Where hair grows there is hair in the photographs, and its shade on the top of the forehead, which is the upper edge of the face's part of the picture.
        // The skin under it is as that of the forehead below, and has what pores there are.
        if (bared > 0.0) {
          float shaded = vMapUv.x < 0.8 ? 1.0 - smoothstep(0.04, 0.09, vMapUv.y) : 0.0;
          vec3 fine = mix(clamp(diffuseColor.rgb / texture2D(map, vMapUv, 3.2).rgb, 0.92, 1.06), vec3(1.0), smoothstep(0.4, 0.9, vGrown));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.378, 0.222, 0.15) * fine, bared * max(smoothstep(0.0, 0.7, vGrown), shaded));
        }
        if (tone.r != 1.0) {
          // Lips have less of the brown in them than skin has.
          vec3 wide = texture2D(map, vMapUv, 3.2).rgb;
          float lip = (1.0 - smoothstep(0.46, 0.53, wide.g / wide.r)) * (1.0 - smoothstep(0.95, 1.15, length((vMapUv - vec2(0.403, 0.566)) / vec2(0.108, 0.092))));
          diffuseColor.rgb *= mix(tone, pow(tone, vec3(0.94, 0.86, 0.8)), lip);
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb, mix(stubble * sqrt(tone), thicket, max(0.0, cropped - 1.0))), vShorn * min(1.0, cropped));
        diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb, bearded * sqrt(tone)), vBeard);`,
      )
      .replace(
        '#include <map_pars_fragment>',
        /* glsl */ `#include <map_pars_fragment>
        // The face's part of the picture is a square, four fifths of its width; each of the four folds is laid on that.
        // The skin between two of them is lighter, but by no more than this: the photographs have the flash on it, and here it was a white scratch.
        float fold(float which) { return min(0.09, texture2D(folds, vec2((clamp(vMapUv.x * 1.25, 0.004, 0.996) + which) / 4.0, vMapUv.y)).r - 0.6275); }
        // Pores and fine lines are dark in the picture; what is darker than its surroundings is deeper.
        float relief(vec2 uv) {
          vec3 fine = texture2D(map, uv).rgb, wide = texture2D(map, uv, 3.2).rgb;
          return dot(fine - wide, vec3(0.35, 0.5, 0.15));
        }${face ? '\nfloat drawnRelief(vec2 uv) { return dot(texture2D(lids, uv).rgb - texture2D(lids, uv, 3.2).rgb, vec3(0.35, 0.5, 0.15)); }' : ''}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        arms
          ? /* glsl */ `
        vec3 smoothNormal = normal;
        vec2 leans = made.xy * 2.0 - 1.0;
        normal = normalize(tbn * vec3(leans, sqrt(max(0.05, 1.0 - dot(leans, leans)))));`
          : /* glsl */ `
        vec3 smoothNormal = normal;
        {
          vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv);
          float here = relief(vMapUv);
          vec2 slope = vec2(relief(vMapUv + dx) - here, relief(vMapUv + dy) - here);${
            face
              ? /* glsl */ `
          if (drawn > 0.0) {
            vec2 across = dFdx(vLaid.xy), down = dFdy(vLaid.xy);
            float there = drawnRelief(vLaid.xy);
            slope = mix(slope, vec2(drawnRelief(vLaid.xy + across) - there, drawnRelief(vLaid.xy + down) - there), drawn);
          }`
              : ''
          }
          normal = perturbNormalArb(-vViewPosition, normal, clamp(slope, -0.1, 0.1) * 0.12 * (1.0 - bared * vGrown), faceDirection);
        }`,
      )
      .replace(
        '#include <bumpmap_pars_fragment>',
        /* glsl */ `
        vec3 perturbNormalArb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
          vec3 vSigmaX = normalize(dFdx(surf_pos.xyz)) * length(dFdx(surf_pos.xyz));
          vec3 vSigmaY = dFdy(surf_pos.xyz);
          vec3 R1 = cross(vSigmaY, surf_norm), R2 = cross(surf_norm, vSigmaX);
          float fDet = dot(vSigmaX, R1) * faceDirection;
          vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
          return normalize(abs(fDet) * surf_norm - vGrad);
        }`,
      )
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = ${arms ? 'mix(0.68, 0.3, made.z)' : 'mix(mix(0.6, 0.36, vLook.z) + relief(vMapUv) * -0.5, 0.48, bared * vGrown)'};`)
      // Light goes into skin and comes out beside where it went in, the red of it furthest: past the edge of the
      // shade the red is still lit, and the relief is seen in what shines, hardly in what glows.
      .replace(
        '#include <lights_physical_pars_fragment>',
        THREE.ShaderChunk.lights_physical_pars_fragment.replace(
          'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );',
          /* glsl */ `
          vec3 soft = vec3(dot(mix(geometryNormal, softNormal, 0.75), directLight.direction), dot(mix(geometryNormal, softNormal, 0.4), directLight.direction), dot(geometryNormal, directLight.direction));
          const vec3 WRAP = vec3(0.21, 0.15, 0.12);
          soft = saturate((soft + WRAP) / (1.0 + WRAP));
          soft *= mix(vec3(1.0), soft, WRAP);
          float through = pow(saturate(dot(geometryViewDir, -directLight.direction)), 2.0) * thinness;
          reflectedLight.directDiffuse += directLight.color * (soft + through * vec3(0.26, 0.055, 0.03)) * BRDF_Lambert(material.diffuseContribution);`,
        ).replace('struct PhysicalMaterial {', 'vec3 softNormal = vec3(0.0);\nfloat thinness = 0.0;\nstruct PhysicalMaterial {'),
      )
      .replace('#include <lights_fragment_begin>', 'softNormal = smoothNormal;\nthinness = vLook.y;\nmaterial.specularF90 = 0.4;\n#include <lights_fragment_begin>')
      .replace(
        '#include <aomap_fragment>',
        /* glsl */ `
        // In a fold of skin the light that is left has been off skin once already.
        float open = vLook.x;
        reflectedLight.indirectDiffuse *= pow(vec3(open), vec3(0.72, 0.77, 0.79));
        reflectedLight.indirectSpecular *= open * open;
        reflectedLight.directSpecular *= smoothstep(0.1, 0.6, open);
        // Nor does the lamp behind the head gleam on a temple that has hair behind it.
        float under = (1.0 - 0.9 * vShorn * max(0.0, cropped - 1.0)) * (1.0 - vBeard) * (1.0 - 0.95 * bared * smoothstep(0.0, 0.5, vGrown) * smoothstep(0.3, 0.8, cropped));
        reflectedLight.directSpecular *= under;
        reflectedLight.indirectSpecular *= under;`,
      )
  }
  return material
}

/**
 * Knitted wool, drawn stitch by stitch: `uv` runs along the columns, over `cm`
 * centimetres; `open` is how much of the room a place sees, and whether the
 * stitches gather into ribs there. `faded`, it goes out of the light below the
 * chest: that is all there is of it until the rest has come (menWear.ts).
 */
export function wool(cm: number, faded: boolean): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({ color: '#0e1013', roughness: 0.95, side: THREE.DoubleSide, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color('#3a3d43'), specularIntensity: 0.35, envMapIntensity: 0.4, transparent: faded })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, DYED)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 open;\nvarying vec2 vKnit;\nvarying vec2 vOpen;\nvarying float vHeight;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvKnit = uv * ${cm.toFixed(2)};\nvOpen = open;\nvHeight = (modelMatrix * vec4(position, 1.0)).y;`)
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec2 vKnit;
        varying vec2 vOpen;
        varying float vHeight;
        uniform vec3 dye;
        uniform float dyed;
        // Stitches: columns of small Vs, and at the collar, the cuffs and the hem the ribs they gather into.
        const vec2 STITCH = vec2(3.1, 4.6);
        float knit(vec2 at) {
          float ribs = 0.5 + 0.5 * cos(at.x * 6.2831853 * 1.55);
          vec2 cell = at * STITCH;
          cell.y += abs(fract(cell.x) - 0.5) * 1.3;
          float stitch = (0.5 + 0.5 * cos(cell.y * 6.2831853)) * (0.5 - 0.5 * cos(cell.x * 6.2831853));
          return mix(stitch * 0.7, ribs * 1.5 + stitch * 0.25, vOpen.y);
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        {
          vec2 dx = dFdx(vKnit), dy = dFdy(vKnit);
          // Too far away to tell one stitch from the next, there is nothing to draw but noise.
          float far = smoothstep(0.55, 0.2, max(length(dx * STITCH), length(dy * STITCH)));
          float h = knit(vKnit);
          vec2 slope = vec2(knit(vKnit + dx) - h, knit(vKnit + dy) - h) * 0.035 * far;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          normal = normalize(abs(det) * normal - sign(det) * (slope.x * r1 + slope.y * r2));
          diffuseColor.rgb = mix(diffuseColor.rgb, dye, dyed) * mix(0.85, 0.55 + 0.6 * h, far);
        }`,
      )
      .replace('#include <aomap_fragment>', SHADED('vOpen.x'))
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>${faded ? '\ngl_FragColor.a *= smoothstep(-35.0, -23.0, vHeight);' : ''}`)
  }
  return material
}

/** Between the two eyes. */
export const EYES_AT = new THREE.Vector3(0, 4, 8)
/**
 * What the eyes looked at when they were photographed as they are in the file: the lens, level with them and at arm's
 * length. (A centimetre over it, so that the irises stand between the lids where they do in three of the photographs.)
 * Whoever comes to the page stands elsewhere, and is looked over the head of unless the eyes are told.
 */
export const LOOKED_AT = new THREE.Vector3(0.8, 5.7, 44.1)
/** Where the page is first seen from: as high as the eyes, for from lower a face seems to look up. */
export const VISITOR = new THREE.Vector3(0, 4, 58.9)

export const FORWARD = new THREE.Vector3(0, 0, 1)

/** How an eye is turned to look at a place: as it was when it was photographed, and from there as far as the place is from that one. */
export function lookAt({ center, gaze }: Eye, at: THREE.Vector3, into: THREE.Quaternion): THREE.Quaternion {
  const way = (x: number, y: number, z: number) => [Math.atan2(x, z), Math.atan2(y, Math.hypot(x, z))] as const
  const [yaw, pitch] = way(...gaze)
  const [wasYaw, wasPitch] = way(LOOKED_AT.x - center[0], LOOKED_AT.y - center[1], LOOKED_AT.z - center[2])
  const [isYaw, isPitch] = way(at.x - center[0], at.y - center[1], at.z - center[2])
  const y = yaw + isYaw - wasYaw
  const p = pitch + isPitch - wasPitch
  return into.setFromUnitVectors(FORWARD, new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)))
}

/** The white of the eye is a ball of this many centimetres, as the head was measured with. */
const BALL = 1.5
/** The iris is 11.7 mm across in nearly everybody, and here. */
const IRIS = 0.585

/** A ball looking along +z, with the clear dome over its iris. */
function eyeGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(BALL, 96, 72, 0, Math.PI * 2, 0, Math.PI * 0.62)
  geometry.rotateX(Math.PI / 2)
  const position = geometry.attributes.position as THREE.BufferAttribute
  const p = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    const r = Math.hypot(p.x, p.y)
    const over = Math.max(0, 1 - (r / (IRIS * 1.12)) ** 2)
    p.z += 0.17 * over ** 1.25
    position.setXYZ(i, p.x, p.y, p.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** Of the points of a lid, the eight its shade on the eye is drawn from. */
export const lidPoints = (points: number) => Array.from({ length: 8 }, (_, i) => Math.round((i / 7) * (points - 1)))

/** What the eye is told of the lids over it, in its own space, whichever way it is turned. */
export interface Lids {
  upper: { value: THREE.Vector3[] }
  lower: { value: THREE.Vector3[] }
  nose: { value: THREE.Vector3 }
}

function eyeMaterial(eye: Eye, turned: THREE.Quaternion): { material: THREE.MeshPhysicalMaterial; lids: Lids } {
  const material = new THREE.MeshPhysicalMaterial({ roughness: 0.06, ior: 1.376, envMapIntensity: 1 })
  const back = turned.clone().invert()
  const centre = new THREE.Vector3(...eye.center)
  const line = (points: Vec[]) => lidPoints(points.length).map((i) => new THREE.Vector3(...points[i]!).sub(centre).applyQuaternion(back))
  const nose = new THREE.Vector3(-Math.sign(eye.center[0]), -0.12, 0.35).applyQuaternion(back).normalize()
  const lids: Lids = { upper: { value: line(eye.upper) }, lower: { value: line(eye.lower) }, nose: { value: nose } }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, lids)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;\nvarying vec3 vFrom;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;\nvFrom = (inverse(nod * modelMatrix) * vec4(cameraPosition, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec3 vAt;
        varying vec3 vFrom;
        uniform vec3 upper[8];
        uniform vec3 lower[8];
        uniform vec3 nose;
        float grain(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float cloud(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x), mix(grain(i + vec2(0, 1)), grain(i + 1.0), f.x), f.y);
        }
        float away(vec3 p, vec3 a, vec3 b) { vec3 e = b - a; return length(p - a - e * clamp(dot(p - a, e) / dot(e, e), 0.0, 1.0)); }`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec3 into = normalize(vAt - vFrom);
        float r = length(vAt.xy);
        vec3 white = mix(vec3(0.56, 0.5, 0.45), vec3(0.62, 0.36, 0.29), smoothstep(0.25, 0.95, dot(normalize(vAt), nose)) * 0.75);
        float vein = smoothstep(0.80, 0.98, 1.0 - abs(cloud(vec2(atan(vAt.y, vAt.x) * 5.0, r * 2.5) + cloud(vAt.xy * 6.0)) - 0.5) * 2.0);
        white = mix(white, vec3(0.5, 0.16, 0.12), vein * 0.2 * smoothstep(0.75, 1.3, r));
        // Through the clear dome, bent as water bends it, down to the iris lying flat behind.
        vec3 bent = refract(into, normalize(vec3(vAt.xy * 0.85, 1.0)), 1.0 / 1.336);
        float level = ${(Math.sqrt(BALL * BALL - IRIS * IRIS) - 0.06).toFixed(3)};
        vec2 q = vAt.xy + bent.xy / min(bent.z, -0.2) * (level - vAt.z);
        float d = length(q) / ${IRIS.toFixed(3)};
        float angle = atan(q.y, q.x);
        float fibres = cloud(vec2(angle * 26.0, d * 3.0)) * 0.6 + cloud(vec2(angle * 61.0, d * 5.0)) * 0.4;
        vec3 brown = mix(vec3(0.026, 0.014, 0.0095), vec3(0.07, 0.04, 0.024), fibres * smoothstep(1.0, 0.45, d));
        brown = mix(brown, vec3(0.075, 0.036, 0.018), smoothstep(0.62, 0.42, d) * 0.5);
        brown *= mix(0.22, 1.0, smoothstep(1.02, 0.80, d));
        brown = mix(vec3(0.0025), brown, smoothstep(0.33, 0.37, d + fibres * 0.02));
        diffuseColor.rgb = mix(brown, white, smoothstep(${(IRIS * 0.93).toFixed(3)}, ${(IRIS * 1.07).toFixed(3)}, r));
        float nearUp = 9.0, nearLow = 9.0;
        for (int i = 0; i < 7; i++) { nearUp = min(nearUp, away(vAt, upper[i], upper[i + 1])); nearLow = min(nearLow, away(vAt, lower[i], lower[i + 1])); }
        float shade = mix(0.36, 1.0, smoothstep(0.0, 0.5, nearUp)) * mix(0.5, 1.0, smoothstep(0.0, 0.2, nearLow));
        diffuseColor.rgb *= vec3(pow(shade, 0.85), shade, shade);`,
      )
      .replace('#include <aomap_fragment>', '// The board under the chin is for the skin: seen in the eye it would cloud it.\nreflectedLight.indirectSpecular *= smoothstep(0.05, 0.42, nearUp) * smoothstep(-0.25, 0.1, reflect(-geometryViewDir, normal).y);\nreflectedLight.directSpecular *= smoothstep(0.02, 0.2, nearUp);')
  }
  return { material: alive(material, 'eye'), lids }
}

interface Short {
  bends: number
  width: number
  color: string
  shine: number
}

export const LASHES: Short = { bends: 5, width: 0.011, color: '#0f0b0a', shine: 0.015 }

/** A brow or the lashes: every hair a ribbon that faces whoever looks, thinning to its tip along a curve of three points; a short one is finer. */
export function strands(file: Pick<HeadFile, 'low' | 'span'>, points: Uint16Array<ArrayBuffer>, o: Short): THREE.Mesh {
  const each = 9
  const geometry = new THREE.InstancedBufferGeometry()
  const strip = new Float32Array((o.bends + 1) * 2 * 3)
  const index: number[] = []
  for (let i = 0; i <= o.bends; i++) {
    strip.set([-1, i / o.bends, 0, 1, i / o.bends, 0], i * 6)
    if (i < o.bends) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(strip, 3))
  geometry.setIndex(index)
  const buffer = new THREE.InstancedInterleavedBuffer(points, each)
  for (const [at, key] of ['root', 'bend', 'tip'].entries()) geometry.setAttribute(key, new THREE.InterleavedBufferAttribute(buffer, 3, at * 3, true))
  geometry.instanceCount = points.length / each
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...MOVE,
      ...lamps(),
      low: { value: new THREE.Vector3(...file.low) },
      span: { value: file.span },
      width: { value: o.width },
      pixel: { value: 0.01 },
      color: { value: new THREE.Color(o.color) },
      shine: { value: o.shine },
    },
    // Too few to need sorting, and of one colour, so that the order they are laid over each other in does not show.
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 root, bend, tip;
      uniform vec3 low;
      uniform float span, width, pixel;
      varying vec3 vAlong, vAt;
      varying float vOwn, vThin;
      ${MOVE_GLSL}
      float own(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
      void main() {
        float t = position.y;
        vec3 a = low + root * span, b = low + bend * span, c = low + tip * span;
        vec3 scalp = normalize(a - vec3(0.0, 1.5, -0.5));
        #ifndef AT_REST
          scalp = turned(scalp, a);
          a = moved(a); b = moved(b); c = moved(c);
        #endif
        vec3 at = mix(mix(a, b, t), mix(b, c, t), t);
        vec3 along = normalize(mix(b - a, c - b, t) + 1e-5);
        vec3 away = cameraPosition - at;
        vec3 side = normalize(cross(along, away));
        // Never drawn thinner than a pixel can show, or it breaks into dots: what is thinner than that is fainter instead.
        float thin = min(width, 0.02 * distance(a, c)) * (1.0 - 0.8 * t * t), wide = max(thin, pixel * length(away) * 0.9);
        // Those on the far side of the head would be drawn over the near ones along its edge.
        vThin = thin / wide * smoothstep(-0.5, -0.12, dot(scalp, normalize(away)));
        vAlong = along;
        vAt = at;
        vOwn = own(float(gl_InstanceID) * 1.7 + 3.1);
        gl_Position = projectionMatrix * viewMatrix * vec4(at + side * position.x * wide * 0.5, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color, key, fill, rim;
      uniform float shine;
      varying vec3 vAlong, vAt;
      varying float vOwn, vThin;
      // Kajiya and Kay: a hair is a thin cylinder, and shines in a cone about itself.
      vec3 lit(vec3 along, vec3 to, vec3 eye, vec3 lamp) {
        float tl = dot(along, to), th = dot(along, normalize(to + eye));
        float s = sqrt(max(0.0, 1.0 - th * th));
        return lamp * 0.7 * (color * sqrt(max(0.0, 1.0 - tl * tl)) + (pow(s, 110.0) * 0.55 + pow(s, 24.0) * 0.07) * shine);
      }
      void main() {
        vec3 eye = normalize(cameraPosition - vAt), along = normalize(vAlong);
        vec3 sum = color * 0.54 + lit(along, key, eye, vec3(2.3, 2.2, 2.05)) + lit(along, fill, eye, vec3(0.4, 0.42, 0.46)) + lit(along, rim, eye, vec3(1.5, 1.55, 1.7));
        gl_FragColor = vec4(sum * (0.72 + 0.56 * vOwn), vThin);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.castShadow = true
  // After the jumper, which is drawn with the transparent things too.
  mesh.renderOrder = 1
  const shadow = material.clone()
  shadow.defines.AT_REST = 1
  // In the shadow a hair is as wide as the shadow's own points, no wider.
  shadow.uniforms.pixel!.value = 0.004
  shadow.fragmentShader = 'void main() { gl_FragColor = vec4(1.0); }'
  mesh.customDepthMaterial = shadow
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    // How much of the world, a centimetre away, one pixel covers.
    if (camera instanceof THREE.PerspectiveCamera) material.uniforms.pixel!.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / Math.max(1, renderer.domElement.height)
  }
  return mesh
}

/** The wet edge where the lower lid meets the eye. */
function wetLine(eye: Eye): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(eye.lower.filter((_, i) => i % 2 === 0).map((p) => new THREE.Vector3(...p)))
  const material = alive(new THREE.MeshPhysicalMaterial({ color: '#8a5a4c', roughness: 0.08, transparent: true, opacity: 0.45 }), 'wet')
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.028, 6), material)
}

export interface Figure {
  root: THREE.Group
  file: HeadFile
  /** The skin, whose `shift` and `tilt` are there to be written (menMove.ts). */
  head: THREE.Mesh
  eyes: { ball: THREE.Mesh; lids: Lids; wet: THREE.Mesh }[]
  /** As much of the jumper as is seen from near, until the whole of what is worn has come. */
  bust: THREE.Mesh
  /** What grows on the skin, and goes where it goes. */
  tufts: Record<'brows' | 'lashes', Grown>
  /** The hair as it is, whoever does it another way, how to have that drawn, and what part of it is for this card. And what it is, if that is not as it is built. */
  hair: { now: Strands; barber: Hired; grow: (styled: Pick<Styled, 'groom' | 'ribbons'>, dye?: Dye, carry?: Float32Array<ArrayBuffer>) => Strands; share: number; first?: { cut: MenChoice['hair']; styled: Styled } }
  /** Made for whoever makes hats, the first time one is asked for. */
  skull: () => Skull
  /** Where every corner of the skin is at rest, in centimetres. */
  rest: () => Float32Array
  /** The skin as it is now, and what is seen of the mouth: menLife.ts puts its own here. */
  surfaces: () => Float32Array[]
  /** To be told when a face has changed. Returns how not to be. */
  onStir: (listener: () => void) => () => void
  stirred: () => void
  dispose: () => void
}

/** Hairs as they were written, three points of three numbers each, and the buffer they are drawn from. */
export interface Grown {
  points: Uint16Array<ArrayBuffer>
  mesh: THREE.Mesh
}

/** Room for a shape to change in, and nothing changed yet. */
export function still(geometry: THREE.BufferGeometry): void {
  const corners = geometry.attributes.position!.count
  for (const [name, size] of [['shift', 4], ['tilt', 3]] as const) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(corners * size), size).setUsage(THREE.DynamicDrawUsage))
}

/** What of it needs no card to draw with: the files read, and the barber at it. */
function begin(tier: keyof typeof HAIR) {
  const files = menFiles()
  const painted = paint(files.skin)
  const read = unpack<HeadFile>(files.head).then((file) => {
    const cm = (rows: Uint16Array) => Float32Array.from(rows, (v, i) => file.low[i % 3]! + (v / 65535) * file.span)
    return { file, skin: { rest: cm(file.part('headPosition')), index: file.part('headIndex'), own: cm(tufts(file, 'hair')) } }
  })
  const barber = hire(read.then(({ skin }) => skin))
  const { hair } = menBase()
  const cut = !keptLook() ? undefined : FALLS.has(hair) ? 'bald' : hair
  const styled = async () => barber.hair(cut ?? 'own', HAIR[tier].share, cut && cut !== 'bald' ? await keptLook()?.hair : null)
  const seen = Promise.all([barber.looks(), styled()])
  // Without its files there is no portrait, which is said by whoever puts it together.
  seen.catch(() => {})
  painted.catch(() => {})
  return { tier, painted, read, barber, seen, cut }
}

let begun: ReturnType<typeof begin> | null = null

/** To be called as soon as it is known for what kind of device: a card to draw with takes a few tenths of a second to come. */
export function beginFigure(tier: keyof typeof HAIR) {
  if (begun?.tier === tier) return begun
  begun?.barber.dismiss()
  return (begun = begin(tier))
}

export async function createFigure(tier: keyof typeof HAIR, anisotropy: number): Promise<Figure> {
  const all = beginFigure(tier)
  begun = null
  try {
    return await assemble(all, anisotropy)
  } catch (error) {
    // Nobody else knows of these.
    all.barber.dismiss()
    all.painted.then((skin) => (skin.image as ImageBitmap).close(), () => {})
    throw error
  }
}

async function assemble({ tier, painted, read, barber, seen, cut }: ReturnType<typeof begin>, anisotropy: number): Promise<Figure> {
  const { share, children, bends, width } = HAIR[tier]
  const {
    file,
    skin: { rest, own },
  } = await read
  const skin = await painted
  skin.anisotropy = Math.min(8, anisotropy)
  const root = new THREE.Group()

  const solid = (name: 'head' | 'body', material: THREE.Material) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(padded(file.part(`${name}Position`), 3), 4, true))
    geometry.setAttribute('normal', new THREE.BufferAttribute(directions(file.part(`${name}Normal`)), 4, true))
    geometry.setAttribute('uv', new THREE.BufferAttribute(file.part(`${name}Uv`), 2, true))
    if (name === 'head') {
      geometry.setAttribute('look', new THREE.BufferAttribute(padded(file.part('headLook'), 3), 4, true))
    } else geometry.setAttribute('open', new THREE.BufferAttribute(file.part('bodyOpen'), 2, true))
    geometry.setIndex(new THREE.BufferAttribute(file.part(`${name}Index`), 1))
    const mesh = new THREE.Mesh(geometry, material)
    // The file's 16 bits run over one cube around everything.
    mesh.scale.setScalar(file.span)
    mesh.position.set(...(name === 'body' ? file.bodyLow : file.low))
    mesh.castShadow = true
    mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  }
  const head = solid('head', alive(skinMaterial(skin, 'face'), 'skin', true))
  still(head.geometry)
  head.customDepthMaterial = fleshShade()
  const bust = solid('body', alive(wool(file.cm, true), 'bust'))

  const geometry = eyeGeometry()
  const eyes = file.eyes.map((eye) => {
    const turned = lookAt(eye, VISITOR, new THREE.Quaternion())
    const { material, lids } = eyeMaterial(eye, turned)
    const ball = new THREE.Mesh(geometry, material)
    ball.position.set(...eye.center)
    ball.quaternion.copy(turned)
    ball.receiveShadow = true
    const wet = wetLine(eye)
    root.add(ball, wet)
    return { ball, lids, wet }
  })

  const grown = (name: 'brows' | 'lashes', look: Short): Grown => {
    const points = tufts(file, name)
    const mesh = strands(file, points.slice(), look)
    root.add(mesh)
    return { points, mesh }
  }
  // Where the shut lids have their picture (menLife.ts). Here from the start: three does not hand the card what is added after a frame that drew shadows.
  head.geometry.setAttribute('laid', new THREE.BufferAttribute(new Float32Array(rest.length), 3))
  const [{ far, over }, mine] = await seen
  HAT.skull.value = reachMap(far)
  head.geometry.setAttribute('grown', new THREE.BufferAttribute(new Uint8Array(over.length * 4).map((_, i) => [over, mine.scalp][i % 4]?.[i >> 2] ?? 0), 4, true))
  const grow: Figure['hair']['grow'] = ({ groom, ribbons }, dye = HAIR_DYE, carry) => {
    const { children: many = 4, bends: smooth = 5, width: thin = HAIR.high.width, ...look } = ribbons
    return new Strands(groom, { spread: 0.16, shine: 0.05, dye, ...look, width: (thin * width) / HAIR.high.width, children: Math.max(1, Math.round(many * children)), bends: Math.max(2, Math.round(smooth * bends)) }, carry)
  }
  const hair = { barber, now: grow(mine), grow, share, ...(cut && { first: { cut, styled: mine } }) }
  root.add(hair.now.mesh)
  const listeners = new Set<() => void>()
  let skull: Skull | null = null

  return {
    root,
    file,
    head,
    eyes,
    bust,
    hair,
    skull: () => (skull ??= new Skull(rest, own.filter((_, i) => i % 9 < 3))),
    rest: () => rest,
    surfaces: () => [rest],
    onStir: (listener) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    stirred: () => listeners.forEach((tell) => tell()),
    tufts: {
      brows: grown('brows', { bends: 3, width: 0.0075, color: '#17110e', shine: 0.03 }),
      lashes: grown('lashes', LASHES),
    },
    dispose: () => {
      barber.dismiss()
      hair.now.dispose()
      ;(skin.image as ImageBitmap).close()
      skin.dispose()
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return
        ;(object.geometry as THREE.BufferGeometry).dispose()
        ;(object.material as THREE.Material).dispose()
        object.customDepthMaterial?.dispose()
      })
    },
  }
}
