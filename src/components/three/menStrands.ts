import * as THREE from 'three'
import { carried, lamps } from './menLight'
import { MIDDLE } from './menMath'
import { MOVE, MOVE_GLSL } from './menMove'

/**
 * How the hair and the beard of `/men` are drawn. A strand is a line of points,
 * as many as its shape needs, kept in a table on the graphics card; every hair
 * beside it is a ribbon that faces whoever looks. The farthest are drawn first,
 * so that light hair lies over dark and not through it.
 */

export interface Groom {
  /** So many points to a strand, the first of them where it grows. */
  knots: number
  /** Centimetres, three numbers to a point, one strand after another. */
  at: Float32Array<ArrayBuffer>
  /** How much hair lies over each point: 0 none, 1 so much that no light gets there. */
  deep: Float32Array<ArrayBuffer>
  /** And how much on whichever side there is least, for what is solid: 1 is seen from nowhere. */
  shut?: Float32Array<ArrayBuffer>
}

/** What a dye does to hair. The numbers are on the card, so that it is dyed without being drawn anew. */
export interface Dye {
  /** What comes back out of a lock of it. */
  color: { value: THREE.Color }
  /** The coloured gleam under the white one: what light brings with it that has been through a hair. */
  glint: { value: THREE.Color }
  /** How many of the hairs have gone white. */
  white: { value: number }
}
export const dye = (): Dye => ({ color: { value: new THREE.Color('#0d0b0b') }, glint: { value: new THREE.Color(0, 0, 0) }, white: { value: 0 } })

export const HAIR_DYE = dye()
export const BEARD_DYE = dye()

/** What is on the head, over the hair: all of it above a plane (its normal, and how far that way it is) lies flat on the skull. */
export const HAT = { skull: { value: null as THREE.Texture | null }, crown: { value: new THREE.Vector4(0, 1, 0, 0) }, covered: { value: 0 } }

export interface Ribbons {
  /** Ribbons to a strand: itself, and some beside it. */
  children: number
  /** How many times one bends. */
  bends: number
  width: number
  /** How far beside it the others grow. */
  spread: number
  /** They do not go beside it but round it, felted into a rope: so far from its middle as `spread` says. */
  rope?: boolean
  /** How much nearer to it they are at the tip. */
  gather?: number
  /** How far they wander on the way there. */
  stray?: number
  /** How much shorter than the longest a hair may be. */
  uneven?: number
  shine: number
  /** How much of the room is seen in it, beside its lamps: long hair is not black where no lamp gleams. */
  sheen?: number
  /** Whether it is so thick that what is inside is not seen: then that is one dark body, and no hair is drawn that is behind it. */
  solid?: boolean
  dye: Dye
}

/** The table and the order are as wide as every card allows. */
const ACROSS = 2048
const STEPS = 65535

/** So deep in the hair that nobody sees it. */
const HIDDEN = 0.4

export class Strands {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  /** What casts its shadow; and, if it is solid, the body of it. */
  private core: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  readonly count: number
  private table: THREE.DataTexture
  private order: THREE.DataTexture
  private carry?: { from: Float32Array<ArrayBuffer>; texture: THREE.DataTexture }
  private perRow: number
  /** Ribbons to a strand, points to a strand, and strands to a row of the table. */
  private many = new THREE.Vector3()
  private low = new THREE.Vector3()
  private step: number
  private middles: Float32Array
  /** How hidden the least hidden part of each strand is. */
  private hidden: Float32Array
  private seenFrom = new THREE.Vector3(Infinity, 0, 0)
  /** What part of the strands is drawn: from far off fewer do, each of them broader. */
  private part = 1

  constructor(
    readonly groom: Groom,
    private look: Ribbons,
    /** Eight numbers to a strand that grows on what moves: how far its root has gone, and how it has turned (a quaternion). */
    carry?: Float32Array<ArrayBuffer>,
  ) {
    const o = look
    const { knots, at } = groom
    this.count = at.length / 3 / knots
    this.perRow = Math.floor(ACROSS / knots)
    this.middles = new Float32Array(this.count * 3)
    this.hidden = new Float32Array(this.count)
    let [least, most] = [Infinity, -Infinity]
    const low = [Infinity, Infinity, Infinity]
    for (let i = 0; i < at.length; i++) if (at[i]! < low[i % 3]!) low[i % 3] = at[i]!
    for (let i = 0; i < at.length; i++) {
      const v = at[i]! - low[i % 3]!
      least = Math.min(least, v)
      most = Math.max(most, v)
    }
    // Room for it to be combed elsewhere.
    this.low.fromArray(low).subScalar(6)
    this.step = (most - least + 12) / STEPS
    const rows = Math.ceil(this.count / this.perRow)
    this.table = new THREE.DataTexture(new Uint16Array(ACROSS * rows * 4), ACROSS, rows, THREE.RGBAIntegerFormat, THREE.UnsignedShortType)
    this.order = new THREE.DataTexture(new Uint16Array(ACROSS * Math.ceil(this.count / ACROSS)), ACROSS, Math.ceil(this.count / ACROSS), THREE.RedIntegerFormat, THREE.UnsignedShortType)
    for (let i = 0; i < this.count; i++) this.write(i)
    this.table.needsUpdate = true

    const uniforms = {
      ...MOVE,
      ...lamps(),
      ...o.dye,
      ...HAT,
      table: { value: this.table },
      order: { value: this.order },
      low: { value: this.low },
      unit: { value: this.step },
      width: { value: o.width },
      pixel: { value: 0.01 },
      beside: { value: new THREE.Vector4(o.spread, o.gather ?? 1, o.stray ?? 0, o.uneven ?? 0) },
      shine: { value: o.shine },
      sheen: { value: o.sheen ?? 0 },
      carry: { value: null as THREE.Texture | null },
      // Not written into the program, which is one for every haircut then.
      many: { value: this.many.set(o.children, knots, this.perRow) },
    }
    if (carry) {
      const rows = Math.ceil((this.count * 2) / ACROSS)
      const room = new Float32Array(ACROSS * rows * 4)
      this.carry = { from: carry, texture: new THREE.DataTexture(room, ACROSS, rows, THREE.RGBAFormat, THREE.FloatType) }
      uniforms.carry.value = this.carry.texture
      this.carried()
    }
    const defines = { ACROSS, ...(o.solid && { SOLID: 1 }), ...(o.rope && { ROPE: 1 }), ...(carry && { CARRIED: 1 }) }
    this.mesh = new THREE.Mesh(ribbon(o.bends, 0), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms, defines, vertexShader: VERTEX, fragmentShader: FRAGMENT }))
    // After the brows and the lashes, which it can hang over.
    this.mesh.renderOrder = 1.5
    this.core = new THREE.Mesh(ribbon(o.rope ? knots : Math.min(o.bends, knots), this.count), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms, defines: { ...defines, CORE: 1 }, vertexShader: VERTEX, fragmentShader: FRAGMENT }))
    this.core.customDepthMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms, defines: { ...defines, AT_REST: 1 }, vertexShader: VERTEX, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' })
    this.core.castShadow = true
    this.core.material.colorWrite = this.core.material.depthWrite = Boolean(o.solid)
    this.core.onBeforeShadow = () => void (this.core.geometry.instanceCount = this.count)
    this.mesh.add(this.core)
    this.mesh.frustumCulled = this.core.frustumCulled = false
    this.core.onBeforeRender = (renderer, _scene, camera) => {
      carried(Math.atan2(camera.position.x, camera.position.z), uniforms.key.value).normalize()
      if (!(camera instanceof THREE.PerspectiveCamera)) return
      // How much of the world, a centimetre away, one pixel covers.
      uniforms.pixel.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / Math.max(1, renderer.domElement.height)
      // Hairs much thinner than a pixel are many times the work of one that is not, and look like it.
      const part = Math.max(0.1, Math.min(1, (2.3 * o.width) / uniforms.pixel.value / camera.position.length()))
      this.sort(camera.position, Math.abs(part / this.part - 1) > 0.2 ? part : this.part)
      uniforms.width.value = o.width / this.part
      // Drawn for its shadow only, where it is no body.
      if (!o.solid) this.core.geometry.instanceCount = 0
    }
    this.sort(new THREE.Vector3(0, 4, 58), 1)
  }

  /** Puts a strand on the card as `groom` has it now; `sent` then says that something was. */
  write(strand: number) {
    const { knots, at, deep, shut } = this.groom
    const { x, y, z } = this.low
    const out = this.table.image.data as Uint16Array
    let o = (Math.floor(strand / this.perRow) * ACROSS + (strand % this.perRow) * knots) * 4
    for (let k = strand * knots; k < (strand + 1) * knots; k++, o += 4) {
      out[o] = (at[k * 3]! - x) / this.step
      out[o + 1] = (at[k * 3 + 1]! - y) / this.step
      out[o + 2] = (at[k * 3 + 2]! - z) / this.step
      // Two numbers in one, a byte each.
      out[o + 3] = Math.round(deep[k]! * 255) + Math.round((shut?.[k] ?? 0) * 255) * 256
    }
    let least = 1
    for (let k = 1; k < knots; k++) least = Math.min(least, shut?.[strand * knots + k] ?? 0)
    this.hidden[strand] = least
    const middle = (strand * knots + (knots >> 1)) * 3
    for (let c = 0; c < 3; c++) this.middles[strand * 3 + c] = at[middle + c]!
  }

  /** What it grows on has moved. */
  carried() {
    if (!this.carry) return
    ;(this.carry.texture.image.data as Float32Array).set(this.carry.from)
    this.carry.texture.needsUpdate = true
  }

  sent() {
    this.table.needsUpdate = true
    this.seenFrom.setX(Infinity)
  }

  /** The farthest first. Hair turns with the head, so it is where the head would see whoever looks that counts. */
  private sort(eye: THREE.Vector3, part: number) {
    const from = EYE.copy(eye).applyMatrix4(BACK.copy(MOVE.nod.value).invert())
    // Two degrees are not enough to tell.
    if (part === this.part && this.seenFrom.distanceTo(from) < from.length() * 0.035) return
    this.seenFrom.copy(from)
    this.part = part
    const { middles, hidden, look } = this
    const seen: number[] = []
    const far: number[] = []
    let [least, most] = [Infinity, 0]
    for (let i = 0; i < this.count; i++) {
      // Of a rope there are fewer hairs from far off, and not of a head fewer ropes.
      if ((look.solid && hidden[i]! > HIDDEN) || (!look.rope && (i * 0.618034) % 1 > part)) continue
      const v = Math.hypot(middles[i * 3]! - from.x, middles[i * 3 + 1]! - from.y, middles[i * 3 + 2]! - from.z)
      seen.push(i)
      far.push(v)
      if (v < least) least = v
      if (v > most) most = v
    }
    const bin = (n: number) => Math.floor(((most - far[n]!) / (most - least + 1e-3)) * BINS)
    const starts = new Uint32Array(BINS + 1)
    for (let n = 0; n < seen.length; n++) starts[bin(n) + 1]!++
    for (let b = 0; b < BINS; b++) starts[b + 1]! += starts[b]!
    const out = this.order.image.data as Uint16Array
    for (let n = 0; n < seen.length; n++) out[starts[bin(n)]!++] = seen[n]!
    this.order.needsUpdate = true
    if (look.rope) this.many.setX(Math.ceil(look.children * part))
    this.mesh.geometry.instanceCount = seen.length * this.many.x
  }

  dispose() {
    for (const { geometry, material } of [this.mesh, this.core]) {
      geometry.dispose()
      material.dispose()
    }
    this.core.customDepthMaterial?.dispose()
    this.table.dispose()
    this.order.dispose()
    this.carry?.texture.dispose()
  }
}

/** A strip that bends so many times, to be drawn so often. */
function ribbon(bends: number, count: number): THREE.InstancedBufferGeometry {
  const strip = new Float32Array((bends + 1) * 2 * 3)
  const index: number[] = []
  for (let i = 0; i <= bends; i++) {
    strip.set([-1, i / bends, 0, 1, i / bends, 0], i * 6)
    if (i < bends) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
  }
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(strip, 3))
  geometry.setIndex(index)
  geometry.instanceCount = count
  return geometry
}

const EYE = new THREE.Vector3()
const BACK = new THREE.Matrix4()
const BINS = 4096

const VERTEX = /* glsl */ `
  uniform highp usampler2D table, order;
  uniform highp sampler2D carry;
  // Ribbons to a strand, points to a strand, and strands to a row of the table.
  uniform ivec3 many;
  uniform sampler2D skull;
  uniform vec4 crown;
  uniform float covered;
  uniform vec3 low;
  uniform float unit, width, pixel;
  // How far beside it the others grow, how much nearer they are at the tip, how far they wander, how much shorter one may be.
  uniform vec4 beside;
  varying vec3 vAlong, vAt, vScalp;
  varying float vUp, vOwn, vThin, vDeep, vLot;
  varying vec2 vRope;
  ${MOVE_GLSL}
  float own(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  ivec2 foot;
  // Where a point is, how deep in the hair, and how shut in by it from every side.
  vec3 knot(int i, out vec2 deep) {
    uvec4 v = texelFetch(table, foot + ivec2(clamp(i, 0, many.y - 1), 0), 0);
    deep = vec2(v.w & 255u, v.w >> 8) / 255.0;
    return low + vec3(v.xyz) * unit;
  }
  void main() {
    #if defined(CORE) || defined(AT_REST)
      int strand = gl_InstanceID, child = 0;
    #else
      int n = gl_InstanceID / many.x, child = gl_InstanceID % many.x;
      int strand = int(texelFetch(order, ivec2(n % ACROSS, n / ACROSS), 0).r);
    #endif
    foot = ivec2((strand % many.z) * many.y, strand / many.z);
    float id = float(strand * many.x + child);
    vOwn = own(id * 1.7 + 3.1);
    vLot = own(id * 0.61 + 7.7);
    #if !defined(ROPE)
      // It bends most where it leaves the head.
      float t = pow(position.y, 1.3) * (1.0 - beside.w * own(id + 0.53));
    #elif defined(CORE) || defined(AT_REST)
      float t = position.y;
    #else
      // A hair goes with the rope for a part of its way.
      float t = 0.82 * own(id + 0.53) + 0.18 * position.y;
    #endif

    // Through all of its points, and as smoothly as they allow.
    float s = t * float(many.y - 1);
    int i = min(int(s), many.y - 2);
    float f = s - float(i);
    vec2 no, from, to;
    vec3 a = knot(i - 1, no), b = knot(i, from), c = knot(i + 1, to), d = knot(i + 2, no);
    vec3 u = c - a, v = 2.0 * a - 5.0 * b + 4.0 * c - d, w = 3.0 * (b - c) + d - a;
    vec3 at = b + 0.5 * f * (u + f * (v + f * w));
    vec3 along = 0.5 * (u + f * (2.0 * v + 3.0 * f * w));
    vDeep = mix(from.x, to.x, f);
    float shut = mix(from.y, to.y, f);

    // The hairs beside the one that was combed: each from its own root.
    #ifndef ROPE
    if (child > 0) {
      vec3 aside = vec3(own(id), own(id + 0.37), own(id + 0.71)) * 2.0 - 1.0;
      float far = beside.x * mix(1.0, beside.y, t);
      at += mix(aside, aside.zxy * 1.5, t) * far + sin(aside.yzx * 9.0 + t * (4.0 + 3.0 * aside)) * t * beside.z;
    }
    #endif
    float under = 0.0;
    #ifndef CARRIED
      // Under a hat it lies flat, and from its edge down it goes no farther out than hair that comes from under one can.
      float over = dot(vec4(at, -1.0), crown), slack = 1.1 * max(0.0, -0.4 - over);
      if (covered > 0.0 && slack < 9.0) {
        under = covered * smoothstep(-0.65, -0.15, over);
        const vec3 MIDDLE = vec3(${MIDDLE.map((v) => v.toFixed(1)).join(', ')});
        vec3 out0 = at - MIDDLE;
        float far = length(out0);
        out0 /= far;
        float most = 0.4 + slack + textureLod(skull, vec2(atan(out0.x, out0.z) / 6.2831853 + 0.5 + 0.5 / 72.0, (asin(out0.y) / 3.14159265 * 36.0 + 18.5) / 37.0), 0.0).r;
        if (far > most) {
          at = MIDDLE + out0 * mix(far, most, covered);
          along -= out0 * (dot(out0, along) + (slack > 0.0 ? 1.1 * dot(along, crown.xyz) : 0.0)) * covered;
        }
      }
    #endif
    // Out of the head, and lower down out of what hangs from it.
    vScalp = normalize(at - vec3(0.0, min(1.5, at.y + 3.0), -0.5));
    #ifdef ROPE
      // No two inches of it are as thick, and it is round at the end.
      float one = float(strand), go = t * length(along) * float(many.y - 1);
      float thick = beside.x * (0.84 + 0.3 * own(one + 0.2)) * (1.0 + 0.09 * sin(go * 1.9 + one) + 0.06 * sin(go * 4.3 + one * 2.0)) * mix(1.25, 1.0, smoothstep(0.0, 1.2, go)) * (1.0 - 0.6 * under);
      vRope.y = go;
      #if defined(CORE) || defined(AT_REST)
        thick *= sqrt(max(0.0, 1.0 - pow(max(0.0, t - 0.86) / 0.14, 2.0)));
      #else
        thick *= 1.0 - 0.5 * smoothstep(0.9, 1.0, t);
        vec3 run = normalize(along), out1 = normalize(vScalp - run * dot(vScalp, run) + 1e-4), out2 = cross(run, out1);
        float wind = (own(id + 0.71) - 0.5) * 4.0, wave = 6.2831853 * own(id + 0.11);
        float angle = 6.2831853 * own(id + 0.37) + wind * position.y + 0.4 * sin(position.y * 9.0 + wave);
        vec3 off = out1 * cos(angle) + out2 * sin(angle);
        // Here and there one stands off it.
        float far = thick * (0.97 + 0.08 * own(id + 0.19)) + 0.42 * pow(own(id + 0.83), 8.0) * sin(3.14159265 * position.y);
        at += off * far;
        along = run * length(along) * float(many.y - 1) * 0.18 + cross(run, off) * far * (wind + 3.6 * cos(position.y * 9.0 + wave));
        vScalp = normalize(off + 0.3 * vScalp);
      #endif
    #endif
    #ifdef CARRIED
      // It grows on what moves: from its root it goes and turns with the skin there, a long one less and less.
      ivec2 seat = ivec2((strand % (ACROSS / 2)) * 2, strand / (ACROSS / 2));
      vec3 root = knot(0, no), off = at - root;
      vec4 q = texelFetch(carry, seat + ivec2(1, 0), 0);
      q = normalize(mix(vec4(0.0, 0.0, 0.0, 1.0), q, 1.0 - smoothstep(1.5, 5.0, length(off))));
      off += 2.0 * cross(q.xyz, cross(q.xyz, off) + q.w * off);
      along += 2.0 * cross(q.xyz, cross(q.xyz, along) + q.w * along);
      root += texelFetch(carry, seat, 0).xyz;
      at = root + off;
    #endif
    #ifndef AT_REST
      #ifdef CARRIED
        // And with the head as its root does, wherever its end is; but it hangs down whichever way the head is tilted.
        float held = ofHead(root);
        vec2 yaw = normalize(nod[2].xz);
        vec3 hung = vec3(off.x * yaw.y + off.z * yaw.x, off.y, off.z * yaw.y - off.x * yaw.x);
        off = mix(off, mix(mat3(nod) * off, hung, smoothstep(2.0, 6.0, length(off))), held);
        along = normalize(mix(along, mat3(nod) * along, held));
        vScalp = normalize(mix(vScalp, mat3(nod) * vScalp, held));
        at = moved(root) + off;
      #else
        vScalp = turned(vScalp, at);
        along = turned(along, at);
        at = moved(at);
      #endif
      float room = pixel;
    #else
      // In the shadow there is one for all of those beside it, as wide as the shadow's own points.
      float room = 0.006;
    #endif
    vec3 away = cameraPosition - at;
    vec3 side = normalize(cross(along, away) + 1e-6);
    // Never drawn thinner than a pixel can show, or it breaks into dots: what is thinner than that is fainter instead.
    float thin = width * (1.0 - 0.8 * position.y * position.y), wide = max(thin, room * length(away) * 0.9);
    vThin = thin / wide;
    vRope.x = position.x;
    #if defined(ROPE) && (defined(CORE) || defined(AT_REST))
      wide = 2.0 * thick;
      vThin = 1.0;
    #elif defined(CORE)
      // Only what is inside, and as broad as it takes for nothing to be seen through it; and the ends are hairs, not it.
      wide = 0.17 * smoothstep(0.18, 0.32, shut) * (1.0 - smoothstep(0.7, 0.98, position.y));
      vThin = 1.0;
    #elif defined(SOLID)
      // And of what is behind that nothing.
      wide *= 1.0 - smoothstep(0.34, 0.4, shut);
    #endif
    vAlong = along;
    vAt = at;
    vUp = position.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(at + side * position.x * wide * 0.5, 1.0);
  }`

const FRAGMENT = /* glsl */ `
  uniform vec3 color, glint, key, fill, rim;
  uniform float shine, sheen, white;
  varying vec3 vAlong, vAt, vScalp;
  varying float vUp, vOwn, vThin, vDeep, vLot;
  varying vec2 vRope;
  const vec3 OLD = vec3(0.075, 0.074, 0.073);
  vec3 tone, ember, scalp;
  float lot;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  // Kajiya and Kay: a hair is a thin cylinder, and shines in a cone about itself.
  vec3 lit(vec3 along, vec3 to, vec3 eye) {
    float tl = dot(along, to);
    vec3 h = normalize(to + eye);
    // Hairs lie side by side: their gleam would be one sheet, but that no two lie quite alike.
    float th = dot(along + scalp * (lot - 0.5) * 0.4, h);
    float s = max(1e-4, 1.0 - th * th), s4 = s * s * s * s, s12 = s4 * s4 * s4;
    // Of the powers of a sine these are the 110th and the 24th.
    float gleam = s12 * s12 * s12 * s12 * s4 * s * s * s * 0.55 + s12 * 0.07;
    vec3 sum = tone * sqrt(max(0.0, 1.0 - tl * tl)) + gleam * shine;
    if (glint.r > 0.0) {
      // What went in, and out again on the same side, leaves nearer to the root and has the colour of the hair.
      float te = dot(along - scalp * 0.16, h), e = max(0.0, 1.0 - te * te), e4 = e * e * e * e;
      sum += e4 * e4 * e4 * e * e * e * ember;
    }
    return smoothstep(-0.25, 0.75, dot(scalp, to)) * sum;
  }
  void main() {
    vec3 eye = normalize(cameraPosition - vAt), along = normalize(vAlong);
    bool old = vLot < white;
    tone = old ? OLD : color;
    ember = old ? vec3(0.008) : glint;
    float deep = mix(1.0, 0.16, vDeep);
    scalp = vScalp;
    lot = vOwn;
    #if defined(CORE) && !defined(ROPE)
      // The body of it is hairs too, a band of them side by side, each a little in the shade of the next.
      float hair = (vRope.x + 1.0) * 4.0 + vOwn * 40.0;
      lot = hash(vec2(floor(hair), vLot));
      old = hash(vec2(vLot, floor(hair))) < white;
      tone = old ? OLD : color;
      deep *= 0.85 - 0.45 * abs(fract(hair) * 2.0 - 1.0);
    #endif
    #ifdef ROPE
      #ifdef CORE
        // The rope itself is round, and all hairs: these wind to one side and to the other.
        vec3 side = normalize(cross(along, eye));
        scalp = normalize(side * vRope.x + eye * sqrt(max(0.0, 1.0 - vRope.x * vRope.x)) + 0.25 * vScalp);
        float lean = sin(vRope.y * 1.3 + vOwn * 40.0) + 0.6 * sin(vRope.y * 2.9 + vOwn * 90.0);
        vec2 at = vec2(asin(clamp(vRope.x, -1.0, 1.0)) * 9.0 + lean * 1.6 + vOwn * 50.0, vRope.y * 1.5), cell = floor(at), f = smoothstep(0.0, 1.0, at - cell);
        lot = mix(mix(hash(cell), hash(cell + vec2(1, 0)), f.x), mix(hash(cell + vec2(0, 1)), hash(cell + 1.0), f.x), f.y);
        old = hash(vec2(cell.x, vOwn)) < white;
        tone = old ? OLD : color;
        along = normalize(along + side * cos(vRope.y * 1.3 + vOwn * 40.0) * 0.4);
      #endif
      // Where one lies against the next no light gets in.
      deep *= mix(0.22, 1.0, smoothstep(0.0, 0.85, dot(scalp, eye)));
    #endif
    vec3 room = mix(vec3(0.28, 0.26, 0.25), vec3(0.85, 0.88, 0.95), scalp.y * 0.5 + 0.5);
    float tf = dot(along, fill);
    vec3 sum = (tone * 0.9 + sheen) * room + lit(along, key, eye) * vec3(2.3, 2.2, 2.05) + lit(along, rim, eye) * vec3(1.5, 1.55, 1.7)
      + tone * sqrt(max(0.0, 1.0 - tf * tf)) * smoothstep(-0.25, 0.75, dot(scalp, fill)) * vec3(0.4, 0.42, 0.46);
    gl_FragColor = vec4(sum * deep * (0.72 + 0.56 * lot), vThin);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
