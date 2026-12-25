import * as THREE from 'three'
import type { MenChoice } from '@/lib/men'
import { SHADED } from './menLight'
import { COVERS, edgeAt, own, type Covered } from './menMath'
import { Band, Front, mould, type Head, type Mould } from './menMould'
import { alive } from './menMove'
import { drawn, sheet, smooth } from './menShape'

/**
 * Masks of cloth for the face of `/men`, from the bridge of the nose to under
 * the chin: in three pleats, or of two halves that meet in the middle. They
 * have no shape of their own, but are drawn over whatever is under them, so
 * that a jaw that opens opens the pleats.
 */

type Name = Exclude<MenChoice['mask'], 'none' | Mould>

const ACROSS = 60
const DOWN = 46
const ROW = ACROSS + 1
/** How far it stands off the skin. */
const OFF = 0.16

interface Sort extends Covered {
  outside: string
  inside: string
  /** What stands off the face where its two halves meet: so high up, so far forward; and how round it is there. */
  ridge?: readonly (readonly [y: number, z: number])[]
  round?: number
  /** How much of the way it is pinched on to the nose by the wire in its upper edge. */
  pinch: number
}
const PLEATED = { pinch: 0.55, ...COVERS.pleated }
const SORTS: Record<Name, Sort> = {
  medical: { outside: '#789fb1', inside: '#dfe5e8', ...PLEATED },
  white: { outside: '#d3d8dc', inside: '#eceeef', ...PLEATED },
  black: { outside: '#17181b', inside: '#2a2b2f', ...PLEATED },
  ffp2: { outside: '#d9dcdb', inside: '#eceeee', pinch: 0.9, ...COVERS.folded, ridge: [[-10, 10.8], [-7.4, 13], [-4.6, 14.5], [-2.4, 14.85], [-1, 14.4], [0, 13.75], [1, 13], [2, 12.28], [3.2, 11.45]], round: 0 },
  adras: { outside: '#8c1730', inside: '#e9e2d2', pinch: 0.6, ...COVERS.sewn, ridge: [[-9.9, 10.9], [-7.4, 12.6], [-4.8, 13.7], [-2.2, 14.1], [-0.4, 13.9], [1.4, 12.8], [3, 11.5]], round: 0.45 },
}

const OUT = new THREE.Vector3(1, 0, 0)
const across = (u: number, half: number) => (half * Math.sin((1 - u * 2) * 1.3)) / Math.sin(1.3)
/** Cloth in pleats is wider than the way it has to go, and stands out in the middle. */
const SLACK = 0.0035

export class Mask {
  readonly root = new THREE.Group()
  private sheet: THREE.BufferGeometry
  private under = new Float32Array(ROW * (DOWN + 1))
  private far = new Float32Array(ROW * (DOWN + 1))
  private chin: number
  private readonly front: Front
  private readonly sort: Sort
  /** How far forward the middle of it is, all the way down. */
  private readonly ridge: Float32Array | null = null
  private readonly bands: Band[]
  /** How thick what grows under it was when those were tied, and where its corners were. */
  private tied = -1
  private corners: THREE.Vector3[][] = []

  constructor(
    name: Name,
    private readonly head: Head,
  ) {
    const rest = head.rest()
    this.front = new Front(rest, head.index)
    // The place on the chin whose going down draws the hem down with it.
    let least = Infinity
    this.chin = 0
    for (let i = 0; i < rest.length; i += 3) {
      const away = Math.hypot(rest[i]!, rest[i + 1]! + 9, rest[i + 2]! - 10.3)
      if (away < least) [least, this.chin] = [away, i]
    }
    const { outside, inside, half, top, hem, ridge } = (this.sort = SORTS[name])
    if (ridge) {
      const curve = new THREE.SplineCurve(ridge.map(([y, z]) => new THREE.Vector2(y, z))).getPoints(200)
      this.ridge = Float32Array.from({ length: DOWN + 1 }, (_, j) => {
        const y = THREE.MathUtils.lerp(top[0], hem[0], j / DOWN)
        return curve.reduce((best, p) => (Math.abs(p.x - y) < Math.abs(best.x - y) ? p : best)).y
      })
    }
    this.sheet = sheet(ACROSS, DOWN, (u, v, into) => into.set(across(u, half), -v, 0))
    const string = alive(new THREE.MeshPhysicalMaterial({ color: inside, roughness: 0.9, envMapIntensity: 0.8 }), 'frame')
    this.bands = [-1, 1].map(() => new Band(string))
    this.follow()
    const material = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.92, side: THREE.DoubleSide, sheen: 0.3, sheenRoughness: 0.7, specularIntensity: 0.35, envMapIntensity: 0.85, ...(name === 'ffp2' ? welded(this.sort) : name === 'adras' ? sewn(this.sort) : pleated(outside)) })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.lining = { value: new THREE.Color(inside) }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 lining;')
        .replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = lining;')
        .replace('#include <aomap_fragment>', `float open = faceDirection > 0.0 ? 1.0 : 0.4;\n${SHADED('open')}`)
    }
    const cloth = new THREE.Mesh(this.sheet, alive(material, 'mask'))
    cloth.frustumCulled = false
    cloth.castShadow = cloth.receiveShadow = true
    this.root.add(cloth, ...this.bands.map(({ mesh }) => mesh))
  }

  /** Where its bands begin and end, on both sides. */
  private ends = () => [ACROSS, 0].map((column) => [2, DOWN - 2].map((row) => new THREE.Vector3().fromBufferAttribute(this.sheet.attributes.position as THREE.BufferAttribute, row * ROW + column)))

  /** The bands that hold it, over the ears and round behind them. */
  private tie(skin: Float32Array) {
    this.corners = this.ends()
    this.bands.forEach((band, n) => {
      const side = n ? 1 : -1
      const [first, last] = this.corners[n]!.map((p) => p.clone().add(new THREE.Vector3(-side * 0.3, 0, 0.06)))
      const line = new THREE.CatmullRomCurve3([
        first!,
        new THREE.Vector3(side * 7.85, 2.7, 4.6),
        new THREE.Vector3(side * 8.22, 3.95, 1.5),
        new THREE.Vector3(side * 8.25, 3.5, -0.9),
        new THREE.Vector3(side * 8.1, 1.2, -2.3),
        new THREE.Vector3(side * 7.75, -1.6, -1.6),
        new THREE.Vector3(side * 7.55, -3.55, 0.8),
        new THREE.Vector3(side * 7.35, -4.5, 3),
        last!,
      ]).getPoints(90)
      // Before the ear it lies on the cheek, however far down it comes from.
      for (const p of line.slice(1)) {
        if (p.z < 2.4) continue
        let [sum, all] = [0, 0]
        for (let i = 0; i < skin.length; i += 3) {
          const much = 0.36 - (skin[i + 1]! - p.y) ** 2 - (skin[i + 2]! - p.z) ** 2
          if (much > 0 && side * skin[i]! > 4) [sum, all] = [sum + side * skin[i]! * much, all + much]
        }
        if (all) p.x = side * Math.max(side * p.x, sum / all + 0.1)
      }
      for (let pass = 0; pass < 12; pass++) for (let i = 1; i < 90; i++) line[i]!.x = side * Math.max(side * line[i]!.x, (side * (line[i - 1]!.x + line[i + 1]!.x)) / 2)
      // Flat against the head all the way.
      const flat = (i: number) => new THREE.Vector3().subVectors(line[Math.min(90, i + 1)]!, line[Math.max(0, i - 1)]!).cross(OUT)
      band.tie(line, flat, [0.26, 0.07], skin)
    })
  }

  /** Lays it over what is there now. */
  follow = () => {
    const { under, far, chin } = this
    const [rest, surfaces] = [this.head.rest(), this.head.surfaces()]
    const front = this.front.measure(surfaces)
    const beard = this.head.under()
    const position = this.sheet.attributes.position as THREE.BufferAttribute
    const place = position.array as Float32Array
    const drop = Math.min(0, surfaces[0]![chin + 1]! - rest[chin + 1]!)
    const { sort, ridge } = this
    const { half } = sort
    const columns = Array.from({ length: ROW }, (_, k) => {
      const x = across(k / ACROSS, half)
      return { x, top: edgeAt(sort.top, x / half), hem: edgeAt(sort.hem, x / half) + drop * (1 - (x / half) ** 2) }
    })
    for (let i = 0; i < under.length; i++) {
      const { x, top, hem } = columns[i % ROW]!
      const y = THREE.MathUtils.lerp(top, hem, Math.floor(i / ROW) / DOWN)
      // So far off it square to the skin, which is much farther forward where that turns away.
      const steep = Math.hypot(front.at(x + 0.25, y) - front.at(x - 0.25, y), front.at(x, y + 0.25) - front.at(x, y - 0.25)) * 2
      // Whatever grows under it holds it off.
      const off = OFF + beard * THREE.MathUtils.smoothstep(-y, 0.2, 1.4)
      under[i] = front.at(x, y) + off * Math.hypot(1, Math.min(3, steep))
    }
    far.set(under)
    if (ridge) {
      const { round = 0 } = sort
      for (let i = 0; i < under.length; i++) {
        if (i % ROW === 0 || i % ROW === ACROSS) continue
        const x = Math.abs(columns[i % ROW]!.x)
        const z = ridge[Math.floor(i / ROW)]!
        if (x < 1e-6 || x < round * 2.2) under[i] = Math.max(under[i]!, z - (round ? (x * x) / 2 / (round * 2.2) : 0))
        // Nearly there already, so that so many times are enough.
        if (x < 4.4) far[i] = Math.max(under[i]!, z - 0.75 * x)
      }
    }
    // Drawn tight: everywhere either on what is under it, or in the middle of what is beside it. Its own edges only along themselves.
    const lift = ridge ? 0.0012 : SLACK
    const LAST = ROW * DOWN
    const along = (i: number, by: number) => void (far[i] = Math.max(under[i]!, (far[i - by]! + far[i + by]!) / 2))
    for (let pass = 0; pass < 70; pass++) {
      for (let k = 1; k < ACROSS; k++) along(k, 1)
      for (let j = ROW; j < LAST; j += ROW) {
        along(j, ROW)
        for (let i = j + 1; i < j + ACROSS; i++) {
          const to = far[i]! + 1.7 * ((far[i - 1]! + far[i + 1]! + far[i - ROW]! + far[i + ROW]!) / 4 + lift - far[i]!)
          far[i] = to > under[i]! ? to : under[i]!
        }
        along(j + ACROSS, ROW)
      }
      for (let k = 1; k < ACROSS; k++) along(LAST + k, 1)
    }
    for (let j = 0, i = 0; j <= DOWN; j++) {
      for (let k = 0; k <= ACROSS; k++, i++) {
        const { x, top, hem } = columns[k]!
        const y = THREE.MathUtils.lerp(top, hem, j / DOWN)
        place[i * 3] = x
        place[i * 3 + 1] = y
        place[i * 3 + 2] = THREE.MathUtils.lerp(far[i]!, under[i]!, sort.pinch * THREE.MathUtils.smoothstep(y, 0.6, 2.2))
      }
    }
    position.needsUpdate = true
    smooth(this.sheet)
    if (this.tied !== beard) this.tie(surfaces[0]!)
    this.tied = beard
    this.ends().forEach((now, n) => this.bands[n]!.follow(surfaces[0]!, ...(now.map((p, k) => p.sub(this.corners[n]![k]!)) as [THREE.Vector3, THREE.Vector3])))
  }
}

const [W, H] = [1024, 768]
/** Pressed fleece in three pleats. */
function pleated(color: string) {
  const PLEATS = [0.3, 0.5, 0.7]
  const hems = (pen: CanvasRenderingContext2D, tone: string) => {
    pen.strokeStyle = tone
    pen.lineWidth = 3
    pen.setLineDash([5, 6])
    for (const y of [18, 30, H - 18, H - 30]) pen.strokeRect(-9, y, W + 18, 0.01)
    for (const x of [16, 28, W - 16, W - 28]) pen.strokeRect(x, -9, 0.01, H + 18)
    pen.setLineDash([])
  }
  const map = drawn(W, H, (pen) => {
    pen.fillStyle = color
    pen.fillRect(0, 0, W, H)
    for (const v of PLEATS) {
      // Each pleat lies over the next, and shades it.
      const shade = pen.createLinearGradient(0, v * H, 0, v * H + 34)
      shade.addColorStop(0, 'rgba(0,0,0,0.42)')
      shade.addColorStop(0.18, 'rgba(0,0,0,0.16)')
      shade.addColorStop(1, 'rgba(0,0,0,0)')
      pen.fillStyle = shade
      pen.fillRect(0, v * H, W, 34)
    }
    hems(pen, 'rgba(0,0,0,0.16)')
  }, true)
  const bumpMap = drawn(W, H, (pen) => {
    pen.fillStyle = '#6a6a6a'
    pen.fillRect(0, 0, W, H)
    for (const v of PLEATS) {
      const step = pen.createLinearGradient(0, v * H - 120, 0, v * H)
      step.addColorStop(0, 'rgba(255,255,255,0)')
      step.addColorStop(1, 'rgba(255,255,255,0.5)')
      pen.fillStyle = step
      pen.fillRect(0, v * H - 120, W, 120)
    }
    fleece(pen, 0.07)
    hems(pen, 'rgba(0,0,0,0.35)')
  }, false)
  map.flipY = bumpMap.flipY = false
  return { map, bumpMap, bumpScale: 2.2 }
}

/** Where on a picture of the sheet a place is: so far aside, and so far under its upper edge or, less than nothing, over its lower. */
function spotOn({ top, hem, half }: Sort) {
  return (x: number, y: number): [number, number] => {
    const s = THREE.MathUtils.clamp(x / half, -1, 1)
    const long = edgeAt(top, s) - edgeAt(hem, s)
    return [((1 - Math.asin(s * Math.sin(1.3)) / 1.3) / 2) * W, ((y < 0 ? long + y : y) / long) * H]
  }
}
function lined(pen: CanvasRenderingContext2D, sort: Sort, wide: number, from: number, to: number, y: number) {
  const spot = spotOn(sort)
  pen.lineWidth = wide
  pen.beginPath()
  for (let i = 0; i <= 60; i++) pen.lineTo(...spot(THREE.MathUtils.lerp(from, to, i / 60), y))
  pen.stroke()
}

/** Two halves of fleece welded together: dots along every edge, and a strip of metal over the nose. */
function welded(sort: Sort) {
  const spot = spotOn(sort)
  const dots = (pen: CanvasRenderingContext2D, ink: string, size: number) => {
    pen.fillStyle = ink
    const dot = (x: number, y: number) => {
      const [u, v] = spot(x, y)
      pen.beginPath()
      pen.ellipse(u, v, size, size * 0.9, 0, 0, 7)
      pen.fill()
    }
    for (let x = -sort.half; x < sort.half; x += 0.17) for (const y of [0.3, 0.5, -0.3, -0.5]) dot(x, y)
    // Down the middle, on both sides of where they meet; and down the ends, where the bands are.
    for (let y = 0.7; y < 12.6; y += 0.17) for (const x of [-0.16, 0.16]) dot(x, y)
    for (let y = 0.2; y < 2.3; y += 0.17) for (const x of [0.12, 0.3]) for (const side of [-1, 1]) dot(side * (sort.half - x), y)
  }
  const map = drawn(W, H, (pen) => {
    pen.fillStyle = sort.outside
    pen.fillRect(0, 0, W, H)
    pen.strokeStyle = 'rgba(70,78,84,0.3)'
    lined(pen, sort, 36, -3.7, 3.7, 1.05)
    pen.strokeStyle = 'rgba(214,217,218,1)'
    lined(pen, sort, 32, -3.65, 3.65, 1.05)
    dots(pen, 'rgba(90,100,108,0.34)', 2.1)
    pen.fillStyle = 'rgba(90,100,108,0.2)'
    pen.fillRect(W / 2 - 1.5, 0, 3, H)
  }, true)
  const bumpMap = drawn(W, H, (pen) => {
    pen.fillStyle = '#808080'
    pen.fillRect(0, 0, W, H)
    fleece(pen, 0.05)
    pen.strokeStyle = 'rgba(255,255,255,0.55)'
    lined(pen, sort, 32, -3.65, 3.65, 1.05)
    dots(pen, 'rgba(0,0,0,0.6)', 2.6)
  }, false)
  map.flipY = bumpMap.flipY = false
  return { map, bumpMap, bumpScale: 1.6 }
}

/** Threads laid every way and pressed: neither woven nor knitted. */
function fleece(pen: CanvasRenderingContext2D, much: number) {
  for (let i = 0; i < 9000; i++) {
    pen.fillStyle = own(i, 1) < 0.5 ? `rgba(255,255,255,${much})` : `rgba(0,0,0,${much})`
    pen.fillRect(own(i, 2) * W, own(i, 3) * H, 4 + own(i, 4) * 8, 2)
  }
}

/** Silk whose threads were dyed before they were woven, a bundle at a time, so that every shape runs along them: what adras is. */
function adras(): HTMLCanvasElement {
  const SIZE = 1024
  const flat = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE })
  const pen = flat.getContext('2d')!
  const cm = SIZE / 16
  pen.fillStyle = '#93132c'
  pen.fillRect(0, 0, SIZE, SIZE)
  pen.scale(cm, cm)
  /** A shape within a shape within a shape. */
  const nested = (x: number, y: number, wide: number, high: number, inks: string[], path: (w: number, h: number) => void) =>
    inks.forEach((ink, i) => {
      const much = 1 - i / inks.length
      pen.save()
      pen.translate(x, y)
      pen.fillStyle = ink
      pen.beginPath()
      path((wide * much) / 2, (high * much) / 2)
      pen.fill()
      pen.restore()
    })
  const almond = (w: number, h: number) => {
    pen.moveTo(0, -h)
    pen.bezierCurveTo(w * 0.5, -h * 0.7, w * 1.25, -h * 0.15, w, h * 0.35)
    pen.bezierCurveTo(w * 0.75, h * 0.95, w * 0.2, h, 0, h)
    pen.bezierCurveTo(-w * 0.2, h, -w * 0.75, h * 0.95, -w, h * 0.35)
    pen.bezierCurveTo(-w * 1.25, -h * 0.15, -w * 0.5, -h * 0.7, 0, -h)
  }
  const comb = (w: number, h: number) => {
    for (let i = -3; i <= 3; i++) pen.rect((i / 3.5) * w - w * 0.09, -h * (1 - 0.09 * i * i), w * 0.18, 2 * h * (1 - 0.09 * i * i))
    pen.rect(-w, -h * 0.16, 2 * w, h * 0.32)
  }
  const [CREAM, NIGHT, GOLD, LEAF, RED] = ['#efe3c8', '#14183a', '#e2a02a', '#1d6b58', '#a5162f']
  for (let y = -1; y < 18; y += 6.6) {
    for (const x of [0, 8, 16]) {
      nested(x, y + 2, 4.6, 5.9, [CREAM, NIGHT, GOLD, RED, CREAM, LEAF], almond)
      nested(x, y + 5.3, 2.4, 1, [CREAM, NIGHT], comb)
    }
    for (const x of [4, 12]) {
      nested(x, y + 5.3, 3.6, 5, [GOLD, LEAF, CREAM, NIGHT, RED], almond)
      nested(x, y + 2, 2.6, 1.5, [CREAM, NIGHT], comb)
    }
  }
  // Each bundle of threads slips a little on the loom.
  const cloth = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE })
  const out = cloth.getContext('2d')!
  for (let x = 0; x < SIZE; x += 3) {
    const slip = 13 * (own(x, 1) - 0.5) + 16 * (own(Math.floor(x / 12), 2) - 0.5)
    for (const by of [-SIZE, 0, SIZE]) out.drawImage(flat, x, 0, 3, SIZE, x, slip + by, 3, SIZE)
    out.fillStyle = `rgba(${own(x, 3) < 0.5 ? '0,0,0' : '255,255,255'},${0.09 * own(x, 4)})`
    out.fillRect(x, 0, 3, SIZE)
  }
  return cloth
}

/** Two halves of that, sewn together down the middle and hemmed all round. */
function sewn(sort: Sort) {
  const spot = spotOn(sort)
  const stitches = (pen: CanvasRenderingContext2D, ink: string) => {
    pen.strokeStyle = ink
    pen.setLineDash([7, 5])
    for (const y of [0.32, -0.32]) lined(pen, sort, 2.4, -sort.half, sort.half, y)
    for (const x of [-0.17, 0.17, 0.2 - sort.half, sort.half - 0.2]) {
      pen.beginPath()
      const u = spot(x, 0)[0]
      pen.moveTo(u, 0)
      pen.lineTo(u, H)
      pen.stroke()
    }
    pen.setLineDash([])
  }
  const map = drawn(W, H, (pen) => {
    const cloth = adras()
    const cm = cloth.width / 16
    // Each half has the picture as it was woven, however the sheet is drawn together at the ears.
    for (let u = 0; u < W; u += 2) {
      const x = across(u / W, sort.half)
      const [a, b] = [edgeAt(sort.top, x / sort.half), edgeAt(sort.hem, x / sort.half)]
      pen.drawImage(cloth, (8 - Math.abs(x)) * cm, (4 - a) * cm, Math.max(1, Math.abs(across((u + 2) / W, sort.half) - x) * cm), (a - b) * cm, u, 0, 2, H)
    }
    const shade = pen.createLinearGradient(W / 2 - 12, 0, W / 2 + 12, 0)
    shade.addColorStop(0, 'rgba(0,0,0,0)')
    shade.addColorStop(0.5, 'rgba(0,0,0,0.5)')
    shade.addColorStop(1, 'rgba(0,0,0,0)')
    pen.fillStyle = shade
    pen.fillRect(W / 2 - 12, 0, 24, H)
    stitches(pen, 'rgba(240,228,204,0.55)')
  }, true)
  const bumpMap = drawn(W, H, (pen) => {
    for (let x = 0; x < W; x++) {
      pen.fillStyle = x % 3 ? '#8a8a8a' : '#6c6c6c'
      pen.fillRect(x, 0, 1, H)
    }
    for (let y = 0; y < H; y += 5) {
      pen.fillStyle = 'rgba(0,0,0,0.16)'
      pen.fillRect(0, y, W, 1.6)
    }
    pen.fillStyle = 'rgba(0,0,0,0.8)'
    pen.fillRect(W / 2 - 2, 0, 4, H)
    stitches(pen, 'rgba(0,0,0,0.6)')
  }, false)
  map.flipY = bumpMap.flipY = false
  return { map, bumpMap, bumpScale: 1.5 }
}

/** Whatever goes over the face, and what has it follow that. */
export function mask(name: Exclude<MenChoice['mask'], 'none'>, head: Head): { root: THREE.Object3D; follow: () => void } {
  if (!(name in SORTS)) return mould(name as Mould, head)
  return new Mask(name as Name, head)
}
