import * as THREE from 'three'
import type { DeviceTier } from '@/hooks/useDeviceTier'
import { menFiles } from '@/lib/menFiles'

/**
 * The person of the `/men` page: a head, a jumper, two eyes and every hair,
 * out of two files made from twenty-three photographs (README → The /men page).
 * The first is numbers only, the second the skin's own colour with the light of
 * the room taken out of it, so that the lamps here can light it again.
 */

type Vec = [number, number, number]

interface Eye {
  center: Vec
  gaze: Vec
  upper: Vec[]
  lower: Vec[]
}

type Tuft = 'hair' | 'brows' | 'lashes'
type Part = `${'head' | 'body'}${'Position' | 'Normal' | 'Uv' | 'Index'}` | 'headLook' | `${Tuft}${'Root' | 'Way'}`

/** One table of the file: `count` rows of `stride` numbers, without their last `shift` bits. No stride, and it is an index. */
interface Slice {
  at: number
  count: number
  stride?: number
  shift?: number
  /** Written as they are, not as steps from row to row. */
  plain?: 1
}

export interface HeadFile {
  low: Vec
  span: number
  eyes: Eye[]
  part: (name: Part) => Uint16Array<ArrayBuffer>
}

/**
 * The file: the length of a JSON header, the header, then the tables it names.
 * Neighbours in a table are neighbours on the head, so what is written is the
 * step from one to the next, the low bytes of a column together and then its
 * high ones: that is what makes a megabyte of numbers pack into four tenths.
 */
export function readHead(buffer: ArrayBuffer): HeadFile {
  const length = new DataView(buffer).getUint32(0, true)
  const { arrays, ...rest } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))) as Omit<HeadFile, 'part'> & { arrays: Record<Part, Slice> }
  const part = (name: Part) => {
    const { at, count, stride = 1, shift = 0, plain } = arrays[name]
    const all = count * stride
    const bytes = new Uint8Array(buffer, 4 + length + at, all * 2)
    const out = new Uint16Array(all)
    if (!arrays[name].stride) {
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
  return { ...rest, part }
}

/** The same rows with room after each, up to the four numbers a graphics card reads at once. */
function padded(rows: Uint16Array, stride: number): Uint16Array<ArrayBuffer> {
  const out = new Uint16Array((rows.length / stride) * 4)
  for (let i = 0, o = 0; i < rows.length; i += stride, o += 4) for (let k = 0; k < stride; k++) out[o + k] = rows[i + k]!
  return out
}

/** A direction is written as where it lands on a square: an octahedron unfolded. */
function directions(square: Uint16Array): Int16Array<ArrayBuffer> {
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

async function unpack(file: Promise<Blob>): Promise<HeadFile> {
  const blob = await file
  // A server may have unpacked it on the way: gzip gives itself away by its first two bytes.
  const [first, second] = new Uint8Array(await blob.slice(0, 2).arrayBuffer())
  if (first !== 0x1f || second !== 0x8b) return readHead(await blob.arrayBuffer())
  return readHead(await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}

/** Decoded off the page's own thread, which has a figure to put together meanwhile. */
async function paint(file: Promise<Blob>): Promise<THREE.Texture> {
  const texture = new THREE.Texture(await createImageBitmap(await file))
  // Browsers disagree on turning a bitmap over, so the file's coordinates are read from the top instead.
  texture.flipY = false
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

/** How much of the hair is drawn, and how smoothly each one bends. */
const HAIR: Record<DeviceTier | 'sparse', { every: number; children: number; bends: number; width: number }> = {
  high: { every: 1, children: 4, bends: 5, width: 0.0125 },
  medium: { every: 1, children: 2, bends: 4, width: 0.0175 },
  low: { every: 2, children: 2, bends: 3, width: 0.026 },
  sparse: { every: 3, children: 1, bends: 2, width: 0.05 },
}

/** Where the key lamp stands. */
export const KEY = new THREE.Vector3(22, 22, 52)
const UP = new THREE.Vector3(0, 1, 0)
/** The same lamp, carried round the head with whoever looks: seen from the side, the side is lit. */
export const carried = (azimuth: number, into: THREE.Vector3): THREE.Vector3 => into.copy(KEY).applyAxisAngle(UP, azimuth)
const FILL = new THREE.Vector3(-40, 6, 30)
const RIM = new THREE.Vector3(-22, 26, -40)

function skinMaterial(map: THREE.Texture): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({ map, roughness: 0.52, ior: 1.4, envMapIntensity: 0.75 })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 look;\nvarying vec3 vLook;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLook = look;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        // x: how open to the room a place is, y: how thin (the ears), z: how oily.
        varying vec3 vLook;`,
      )
      .replace(
        '#include <map_pars_fragment>',
        /* glsl */ `#include <map_pars_fragment>
        // Pores and fine lines are dark in the picture; what is darker than its surroundings is deeper.
        float relief(vec2 uv) {
          vec3 fine = texture2D(map, uv).rgb, wide = texture2D(map, uv, 3.2).rgb;
          return dot(fine - wide, vec3(0.35, 0.5, 0.15));
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        vec3 smoothNormal = normal;
        {
          vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv);
          float here = relief(vMapUv);
          vec2 slope = vec2(relief(vMapUv + dx) - here, relief(vMapUv + dy) - here);
          normal = perturbNormalArb(-vViewPosition, normal, clamp(slope, -0.1, 0.1) * 0.12, faceDirection);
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
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.6, 0.36, vLook.z) + relief(vMapUv) * -0.5;')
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
        reflectedLight.directSpecular *= smoothstep(0.1, 0.6, open);`,
      )
  }
  return material
}

function wool(): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({ color: '#0b0c0e', roughness: 0.95, side: THREE.DoubleSide, sheen: 0.3, sheenRoughness: 0.55, sheenColor: new THREE.Color('#2e3034'), specularIntensity: 0.35, envMapIntensity: 0.4, transparent: true })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vKnit;\nvarying float vHeight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKnit = uv;\nvHeight = (modelMatrix * vec4(position, 1.0)).y;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying vec2 vKnit;
        varying float vHeight;
        // Stitches: columns of small Vs, and on the collar the ribs they gather into.
        float knit(vec2 uv) {
          float collar = 1.0 - smoothstep(0.17, 0.19, uv.y);
          float ribs = 0.5 + 0.5 * cos(uv.x * 6.2831853 * 92.0);
          vec2 cell = vec2(uv.x * 340.0, uv.y * 330.0);
          cell.y += abs(fract(cell.x) - 0.5) * 1.3;
          float stitch = (0.5 + 0.5 * cos(cell.y * 6.2831853)) * (0.5 - 0.5 * cos(cell.x * 6.2831853));
          return mix(stitch * 0.7, ribs * 1.5 + stitch * 0.25, collar);
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        {
          vec2 dx = dFdx(vKnit), dy = dFdy(vKnit);
          // Too far away to tell one stitch from the next, there is nothing to draw but noise.
          float far = smoothstep(0.55, 0.2, max(length(dx * vec2(340.0, 330.0)), length(dy * vec2(340.0, 330.0))));
          float h = knit(vKnit);
          vec2 slope = vec2(knit(vKnit + dx) - h, knit(vKnit + dy) - h) * 0.035 * far;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          normal = normalize(abs(det) * normal - sign(det) * (slope.x * r1 + slope.y * r2));
          diffuseColor.rgb *= mix(1.0, 0.55 + 0.6 * h, far);
        }`,
      )
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= smoothstep(-35.0, -23.0, vHeight);')
  }
  return material
}

/** The white of the eye is a ball of this many centimetres, as the head was measured with. */
const BALL = 1.24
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
    p.z += 0.13 * over ** 1.25
    position.setXYZ(i, p.x, p.y, p.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

function eyeMaterial(eye: Eye, turned: THREE.Quaternion): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({ roughness: 0.06, ior: 1.376, envMapIntensity: 1 })
  const back = turned.clone().invert()
  const centre = new THREE.Vector3(...eye.center)
  const line = (points: Vec[]) => {
    // Eight points of the lid, in the eye's own space, are enough to shade under it.
    const out: THREE.Vector3[] = []
    for (let i = 0; i < 8; i++) out.push(new THREE.Vector3(...points[Math.round((i / 7) * (points.length - 1))]!).sub(centre).applyQuaternion(back))
    return out
  }
  const nose = new THREE.Vector3(-Math.sign(eye.center[0]), -0.12, 0.35).applyQuaternion(back).normalize()
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { upper: { value: line(eye.upper) }, lower: { value: line(eye.lower) }, nose: { value: nose } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;\nvarying vec3 vFrom;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;\nvFrom = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;')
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
        vec3 white = mix(vec3(0.45, 0.425, 0.39), vec3(0.54, 0.33, 0.27), smoothstep(0.45, 1.0, dot(normalize(vAt), nose)) * 0.35);
        float vein = smoothstep(0.80, 0.98, 1.0 - abs(cloud(vec2(atan(vAt.y, vAt.x) * 5.0, r * 2.5) + cloud(vAt.xy * 6.0)) - 0.5) * 2.0);
        white = mix(white, vec3(0.5, 0.16, 0.12), vein * 0.2 * smoothstep(0.62, 1.08, r));
        // Through the clear dome, bent as water bends it, down to the iris lying flat behind.
        vec3 bent = refract(into, normalize(vec3(vAt.xy * 0.85, 1.0)), 1.0 / 1.336);
        float level = ${(Math.sqrt(BALL * BALL - IRIS * IRIS) - 0.06).toFixed(3)};
        vec2 q = vAt.xy + bent.xy / min(bent.z, -0.2) * (level - vAt.z);
        float d = length(q) / ${IRIS.toFixed(3)};
        float angle = atan(q.y, q.x);
        float fibres = cloud(vec2(angle * 26.0, d * 3.0)) * 0.6 + cloud(vec2(angle * 61.0, d * 5.0)) * 0.4;
        vec3 brown = mix(vec3(0.02, 0.0115, 0.008), vec3(0.052, 0.03, 0.019), fibres * smoothstep(1.0, 0.45, d));
        brown = mix(brown, vec3(0.056, 0.028, 0.015), smoothstep(0.62, 0.42, d) * 0.5);
        brown *= mix(0.22, 1.0, smoothstep(1.02, 0.80, d));
        brown = mix(vec3(0.0025), brown, smoothstep(0.33, 0.37, d + fibres * 0.02));
        diffuseColor.rgb = mix(brown, white, smoothstep(${(IRIS * 0.93).toFixed(3)}, ${(IRIS * 1.07).toFixed(3)}, r));
        float nearUp = 9.0, nearLow = 9.0;
        for (int i = 0; i < 7; i++) { nearUp = min(nearUp, away(vAt, upper[i], upper[i + 1])); nearLow = min(nearLow, away(vAt, lower[i], lower[i + 1])); }
        float shade = mix(0.2, 1.0, smoothstep(0.0, 0.55, nearUp)) * mix(0.5, 1.0, smoothstep(0.0, 0.2, nearLow));
        diffuseColor.rgb *= vec3(pow(shade, 0.85), shade, shade);`,
      )
      .replace('#include <aomap_fragment>', '// The board under the chin is for the skin: seen in the eye it would cloud it.\nreflectedLight.indirectSpecular *= smoothstep(0.05, 0.42, nearUp) * smoothstep(-0.25, 0.1, reflect(-geometryViewDir, normal).y);\nreflectedLight.directSpecular *= smoothstep(0.02, 0.2, nearUp);')
  }
  return material
}

interface Strands {
  every?: number
  children?: number
  bends: number
  width: number
  spread?: number
  color: string
  shine: number
  /** Whether the light on it depends on the scalp under it. */
  scalp: boolean
}

/** Every hair is a ribbon that faces whoever looks, thinning to its tip along a curve of three points; a short one is finer. */
function strands(file: HeadFile, name: Tuft, o: Strands): THREE.Mesh {
  const all = tufts(file, name)
  const each = 9
  const every = o.every ?? 1
  const count = Math.floor(all.length / each / every)
  const points = every === 1 ? all : new Uint16Array(count * each)
  if (every > 1) for (let i = 0; i < count; i++) points.set(all.subarray(i * every * each, i * every * each + each), i * each)
  const children = o.children ?? 1
  const geometry = new THREE.InstancedBufferGeometry()
  const strip = new Float32Array((o.bends + 1) * 2 * 3)
  const index: number[] = []
  for (let i = 0; i <= o.bends; i++) {
    strip.set([-1, i / o.bends, 0, 1, i / o.bends, 0], i * 6)
    if (i < o.bends) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(strip, 3))
  geometry.setIndex(index)
  const buffer = new THREE.InstancedInterleavedBuffer(points, each, children)
  for (const [at, key] of ['root', 'bend', 'tip'].entries()) geometry.setAttribute(key, new THREE.InterleavedBufferAttribute(buffer, 3, at * 3, true))
  geometry.instanceCount = count * children
  const color = new THREE.Color(o.color)
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      low: { value: new THREE.Vector3(...file.low) },
      span: { value: file.span },
      width: { value: o.width },
      spread: { value: o.spread ?? 0 },
      pixel: { value: 0.01 },
      color: { value: color },
      shine: { value: o.shine },
      key: { value: KEY.clone().normalize() },
      fill: { value: FILL.clone().normalize() },
      rim: { value: RIM.clone().normalize() },
    },
    // Too many to sort, and of one colour, so that the order they are laid over each other in does not show.
    transparent: true,
    depthWrite: false,
    defines: { CHILDREN: children, ...(o.scalp ? { SCALP: 1 } : {}) },
    vertexShader: /* glsl */ `
      attribute vec3 root, bend, tip;
      uniform vec3 low;
      uniform float span, width, spread, pixel;
      varying vec3 vAlong, vAt, vScalp;
      varying float vUp, vOwn, vThin;
      float own(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
      void main() {
        float t = position.y;
        float id = float(gl_InstanceID);
        vec3 a = low + root * span, b = low + bend * span, c = low + tip * span;
        // The hairs beside the one that was measured: each from its own root, meeting it a little at the tip.
        vec3 aside = vec3(own(id), own(id + 0.37), own(id + 0.71)) * 2.0 - 1.0;
        if (gl_InstanceID % CHILDREN > 0) { a += aside * spread; b += aside * spread * 1.1; c += aside.zxy * spread * 1.5; }
        vec3 at = mix(mix(a, b, t), mix(b, c, t), t);
        vec3 along = normalize(mix(b - a, c - b, t) + 1e-5);
        vec3 away = cameraPosition - at;
        vec3 side = normalize(cross(along, away));
        // Never drawn thinner than a pixel can show, or it breaks into dots: what is thinner than that is fainter instead.
        float thin = min(width, 0.02 * distance(a, c)) * (1.0 - 0.8 * t * t), wide = max(thin, pixel * length(away) * 0.9);
        vThin = thin / wide;
        vAlong = along;
        vAt = at;
        vScalp = normalize(a - vec3(0.0, 1.5, -0.5));
        vUp = t;
        vOwn = own(id * 1.7 + 3.1);
        gl_Position = projectionMatrix * viewMatrix * vec4(at + side * position.x * wide * 0.5, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color, key, fill, rim;
      uniform float shine;
      varying vec3 vAlong, vAt, vScalp;
      varying float vUp, vOwn, vThin;
      // Kajiya and Kay: a hair is a thin cylinder, and shines in a cone about itself.
      vec3 lit(vec3 along, vec3 to, vec3 eye, vec3 lamp) {
        float tl = dot(along, to);
        vec3 h = normalize(to + eye);
        float th = dot(along + vScalp * (vOwn - 0.5) * 0.22, h);
        float gleam = pow(sqrt(max(0.0, 1.0 - th * th)), 110.0) * 0.55 + pow(sqrt(max(0.0, 1.0 - th * th)), 24.0) * 0.07;
        #ifdef SCALP
          float open = smoothstep(-0.25, 0.75, dot(vScalp, to));
        #else
          float open = 0.7;
        #endif
        return lamp * open * (color * sqrt(max(0.0, 1.0 - tl * tl)) + gleam * shine);
      }
      void main() {
        vec3 eye = normalize(cameraPosition - vAt), along = normalize(vAlong);
        #ifdef SCALP
          float deep = mix(0.3, 1.0, smoothstep(0.0, 0.8, vUp));
          vec3 room = mix(vec3(0.28, 0.26, 0.25), vec3(0.85, 0.88, 0.95), vScalp.y * 0.5 + 0.5);
        #else
          float deep = 1.0;
          vec3 room = vec3(0.6);
        #endif
        vec3 sum = color * room * 0.9 + lit(along, key, eye, vec3(2.3, 2.2, 2.05)) + lit(along, fill, eye, vec3(0.4, 0.42, 0.46)) + lit(along, rim, eye, vec3(1.5, 1.55, 1.7));
        gl_FragColor = vec4(sum * deep * (0.72 + 0.56 * vOwn), vThin);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.castShadow = true
  // After the jumper, which is drawn with the transparent things too.
  mesh.renderOrder = 1
  const shade = material.clone()
  // In the shadow a hair is as wide as the shadow's own points, no wider.
  shade.uniforms.pixel!.value = 0.004
  shade.fragmentShader = 'void main() { gl_FragColor = vec4(1.0); }'
  mesh.customDepthMaterial = shade
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    // How much of the world, a centimetre away, one pixel covers.
    if (o.scalp) carried(Math.atan2(camera.position.x, camera.position.z), material.uniforms.key!.value as THREE.Vector3).normalize()
    if (camera instanceof THREE.PerspectiveCamera) material.uniforms.pixel!.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / Math.max(1, renderer.domElement.height)
  }
  return mesh
}

/** An edge of the lids, from the corner by the nose, whichever way it was written: 0 to 1 along its length. */
function edge(points: Vec[]): (t: number) => THREE.Vector3 {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  const flip = Math.abs(points[0]![0]) > Math.abs(points[points.length - 1]![0])
  return (t) => curve.getPointAt(flip ? 1 - t : t)
}

/**
 * What fills the two corners, where the lids meet and the ball does not reach: by the nose a little pink mound, the
 * fold beside it, and then the white, by the temple a lining. A sheet from lid to lid, which the ball comes out of.
 */
function corners(eye: Eye): THREE.Mesh {
  const upper = edge(eye.upper)
  const lower = edge(eye.lower)
  const { smoothstep } = THREE.MathUtils
  const white = new THREE.Color(0.475, 0.4, 0.36)
  const pink = new THREE.Color(0.385, 0.19, 0.157)
  const fold = new THREE.Color(0.34, 0.155, 0.125)
  const tint = new THREE.Color()
  const centre = new THREE.Vector3(...eye.center)
  const normal = new THREE.Vector3()
  const position: number[] = []
  const color: number[] = []
  const round: number[] = []
  const ball = new THREE.Vector3()
  const index: number[] = []
  const along = 40
  const across = 14
  for (const [from, to] of [
    [0, 0.45],
    [1, 0.8],
  ] as const) {
    const first = position.length / 3
    // Whichever way it runs, it faces out.
    const right = (from === 0) === eye.center[0] > 0
    for (let i = 0; i <= along; i++) {
      const t = from + (to - from) * (i / along)
      const above = upper(t)
      const below = lower(t)
      const open = above.distanceTo(below)
      for (let j = 0; j <= across; j++) {
        const v = j / across
        const p = below.clone().lerp(above, v)
        const mound = from === 0 ? Math.exp(-(((t - 0.065) / 0.045) ** 2)) * Math.sin(Math.PI * v) : 0
        // Uneven, as it is, so that the lamps catch it in several places.
        p.z += 0.07 * mound - 0.03 + 0.007 * mound * Math.sin(t * 190 + v * 7) * Math.sin(v * 17 + t * 60)
        position.push(p.x, p.y, p.z)
        if (from === 0) tint.copy(pink).lerp(fold, smoothstep(t, 0.09, 0.135)).lerp(white, smoothstep(t, 0.135, 0.2))
        else tint.copy(pink).lerp(white, smoothstep(1 - t, 0.02, 0.07))
        // In the shade of the lids, as the ball is (eyeMaterial).
        const lids = (0.2 + 0.8 * smoothstep(open * (1 - v), 0, 0.55)) * (0.5 + 0.5 * smoothstep(open * v, 0, 0.2))
        // All of the ball's own, and little of it on what stands out between them.
        const own = from === 0 ? smoothstep(t, 0.1, 0.22) : 1 - 0.5 * smoothstep(t, 0.93, 1)
        const shade = 0.75 + (lids - 0.75) * own
        normal.copy(p).sub(centre).normalize()
        round.push(normal.x, normal.y, normal.z, from === 0 ? smoothstep(t, 0.1, 0.32) : 1)
        color.push(tint.r * shade ** 0.85, tint.g * shade, tint.b * shade)
        if (i < along && j < across) {
          const a = first + i * (across + 1) + j
          const b = a + across + 1
          if (right) index.push(a, b, a + 1, a + 1, b, b + 1)
          else index.push(a, a + 1, b, a + 1, b + 1, b)
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  // It takes the light as the ball does where it goes over into it, so that no line shows between them.
  const normals = geometry.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < normals.count; i++) {
    normal.fromBufferAttribute(normals, i)
    const [x, y, z, much] = round.slice(i * 4, i * 4 + 4) as [number, number, number, number]
    normal.multiplyScalar(1 - much).add(ball.set(x, y, z).multiplyScalar(much)).normalize()
    normals.setXYZ(i, normal.x, normal.y, normal.z)
  }
  const mesh = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, ior: 1.376 }))
  mesh.receiveShadow = true
  return mesh
}

/** The wet edge where the lower lid meets the eye. */
function wetLine(eye: Eye): THREE.Mesh {
  const lower = edge(eye.lower)
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => lower(0.12 + 0.86 * (i / 12))))
  const material = new THREE.MeshPhysicalMaterial({ color: '#8a5a4c', roughness: 0.08, transparent: true, opacity: 0.45 })
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.028, 6), material)
}

export interface Figure {
  root: THREE.Group
  dispose: () => void
}

export async function createFigure(tier: keyof typeof HAIR, anisotropy: number): Promise<Figure> {
  const files = menFiles()
  const [file, skin] = await Promise.all([unpack(files.head), paint(files.skin)])
  skin.anisotropy = Math.min(8, anisotropy)
  const root = new THREE.Group()

  const solid = (name: 'head' | 'body', material: THREE.Material) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(padded(file.part(`${name}Position`), 3), 4, true))
    geometry.setAttribute('normal', new THREE.BufferAttribute(directions(file.part(`${name}Normal`)), 4, true))
    geometry.setAttribute('uv', new THREE.BufferAttribute(file.part(`${name}Uv`), 2, true))
    if (name === 'head') geometry.setAttribute('look', new THREE.BufferAttribute(padded(file.part('headLook'), 3), 4, true))
    geometry.setIndex(new THREE.BufferAttribute(file.part(`${name}Index`), 1))
    const mesh = new THREE.Mesh(geometry, material)
    // The file's 16 bits run over one cube around everything.
    mesh.scale.setScalar(file.span)
    mesh.position.set(...file.low)
    mesh.castShadow = true
    mesh.receiveShadow = true
    root.add(mesh)
  }
  solid('head', skinMaterial(skin))
  solid('body', wool())

  const ball = eyeGeometry()
  for (const eye of file.eyes) {
    const turned = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...eye.gaze))
    const mesh = new THREE.Mesh(ball, eyeMaterial(eye, turned))
    mesh.position.set(...eye.center)
    mesh.quaternion.copy(turned)
    mesh.receiveShadow = true
    root.add(mesh, corners(eye), wetLine(eye))
  }

  const hair = HAIR[tier]
  root.add(
    strands(file, 'hair', { ...hair, spread: 0.16, color: '#0d0b0b', shine: 0.05, scalp: true }),
    strands(file, 'brows', { bends: 3, width: 0.0075, color: '#17110e', shine: 0.03, scalp: false }),
    strands(file, 'lashes', { bends: 5, width: 0.0085, color: '#0f0b0a', shine: 0.015, scalp: false }),
  )

  return {
    root,
    dispose: () => {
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
