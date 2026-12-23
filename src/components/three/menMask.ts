import * as THREE from 'three'
import type { MenChoice } from '@/lib/men'
import { SHADED } from './menFigure'
import { alive } from './menMove'
import { bar, drawn, sheet, smooth } from './menShape'

/**
 * The mask of `/men`: three pleats of cloth from the bridge of the nose to
 * under the chin. It has no shape of its own, but is drawn over whatever is
 * under it, so that a jaw that opens opens the pleats.
 */

const ACROSS = 60
const DOWN = 46
const ROW = ACROSS + 1
const HALF = 7.1
/** How far it stands off the skin. */
const OFF = 0.16
const TINT: Record<Exclude<MenChoice['mask'], 'none'>, [string, string]> = { medical: ['#789fb1', '#dfe5e8'], black: ['#17181b', '#2a2b2f'] }

const OUT = new THREE.Vector3(1, 0, 0)
const across = (u: number) => (HALF * Math.sin((1 - u * 2) * 1.3)) / Math.sin(1.3)
/** Cloth in pleats is wider than the way it has to go, and stands out in the middle. */
const SLACK = 0.0035

export class Mask {
  readonly root = new THREE.Group()
  private sheet: THREE.BufferGeometry
  private under = new Float32Array(ROW * (DOWN + 1))
  private far = new Float32Array(ROW * (DOWN + 1))
  private chin: number

  constructor(
    name: keyof typeof TINT,
    private rest: Float32Array,
    surfaces: Float32Array[],
  ) {
    // The place on the chin whose going down draws the hem down with it.
    let least = Infinity
    this.chin = 0
    for (let i = 0; i < rest.length; i += 3) {
      const away = Math.hypot(rest[i]!, rest[i + 1]! + 9, rest[i + 2]! - 10.3)
      if (away < least) [least, this.chin] = [away, i]
    }
    this.sheet = sheet(ACROSS, DOWN, (u, v, into) => into.set(across(u), -v, 0))
    this.follow(surfaces)
    const [outside, inside] = TINT[name]
    const material = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.92, side: THREE.DoubleSide, sheen: 0.3, sheenRoughness: 0.7, specularIntensity: 0.35, envMapIntensity: 0.85, ...this.pictures(outside) })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.lining = { value: new THREE.Color(inside) }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 lining;')
        .replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = lining;')
        .replace('#include <aomap_fragment>', `float open = faceDirection > 0.0 ? 1.0 : 0.4;\n${SHADED('open')}`)
    }
    const cloth = new THREE.Mesh(this.sheet, alive(material, 'mask'))
    cloth.castShadow = cloth.receiveShadow = true
    cloth.frustumCulled = false
    this.root.add(cloth, ...this.loops(inside))
  }

  private pictures(color: string) {
    const [W, H] = [1024, 768]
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
      // Pressed fleece: neither woven nor knitted.
      let seed = 7
      const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      for (let i = 0; i < 9000; i++) {
        pen.fillStyle = next() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)'
        pen.fillRect(next() * W, next() * H, 4 + next() * 8, 2)
      }
      hems(pen, 'rgba(0,0,0,0.35)')
    }, false)
    map.flipY = bumpMap.flipY = false
    return { map, bumpMap, bumpScale: 2.2 }
  }

  /** The bands that hold it, over the ears and round behind them. */
  private loops(color: string): THREE.Mesh[] {
    const material = alive(new THREE.MeshPhysicalMaterial({ color, roughness: 0.9, envMapIntensity: 0.8 }), 'frame')
    const at = this.sheet.attributes.position as THREE.BufferAttribute
    return [-1, 1].map((side) => {
      const column = side > 0 ? 0 : ACROSS
      const corner = (row: number) => new THREE.Vector3().fromBufferAttribute(at, row * ROW + column).add(new THREE.Vector3(-side * 0.12, 0, 0.03))
      const line = new THREE.CatmullRomCurve3([
        corner(2),
        new THREE.Vector3(side * 7.85, 2.7, 4.6),
        new THREE.Vector3(side * 8.22, 3.95, 1.5),
        new THREE.Vector3(side * 8.25, 3.5, -0.9),
        new THREE.Vector3(side * 8.1, 1.2, -2.3),
        new THREE.Vector3(side * 7.75, -1.6, -1.6),
        new THREE.Vector3(side * 7.55, -3.55, 0.8),
        new THREE.Vector3(side * 7.35, -4.5, 3),
        corner(DOWN - 2),
      ]).getPoints(90)
      // Flat against the head all the way.
      const flat = (i: number) => new THREE.Vector3().subVectors(line[Math.min(90, i + 1)]!, line[Math.max(0, i - 1)]!).cross(OUT)
      const mesh = new THREE.Mesh(bar(line, flat, () => [0.26, 0.07]), material)
      mesh.castShadow = mesh.receiveShadow = true
      return mesh
    })
  }

  /** Lays it over what is there now: tables of places, three numbers to each. */
  follow(surfaces: Float32Array[]) {
    const { under, far, rest, chin } = this
    const position = this.sheet.attributes.position as THREE.BufferAttribute
    const place = position.array as Float32Array
    const drop = Math.min(0, surfaces[0]![chin + 1]! - rest[chin + 1]!)
    const top = (s: number) => 2.75 - 1.7 * Math.abs(s) ** 1.5
    const hem = (s: number) => -10.1 + 5.2 * Math.abs(s) ** 2.4 + drop * (1 - s * s)
    under.fill(-Infinity)
    for (const table of surfaces) {
      for (let i = 0; i < table.length; i += 3) {
        const x = table[i]!
        const y = table[i + 1]!
        const z = table[i + 2]!
        if (z < 0 || Math.abs(x) > HALF + 0.2 || y > 3.2 || y < -14) continue
        const s = x / HALF
        const u = (1 - Math.asin(THREE.MathUtils.clamp(s, -1, 1) * Math.sin(1.3)) / 1.3) / 2
        const [a, b] = [top(s), hem(s)]
        const v = (a - y) / (a - b)
        if (v < -0.03 || v > 1.03) continue
        const col = u * ACROSS
        const row = THREE.MathUtils.clamp(v, 0, 1) * DOWN
        for (const j of [Math.floor(row), Math.ceil(row)]) for (const k of [Math.floor(col), Math.ceil(col)]) if (under[j * ROW + k]! < z + OFF) under[j * ROW + k] = z + OFF
      }
    }
    // Where no corner of the skin fell, it is as far out as beside it.
    for (let pass = 0; pass < 6; pass++) {
      for (let i = 0; i < under.length; i++) {
        if (under[i] !== -Infinity) continue
        const col = i % ROW
        let [sum, count] = [0, 0]
        for (const k of [col ? i - 1 : -1, col < ACROSS ? i + 1 : -1, i - ROW, i + ROW]) if (k >= 0 && k < under.length && under[k]! > -Infinity) [sum, count] = [sum + under[k]!, count + 1]
        if (count) far[i] = sum / count
        else far[i] = -Infinity
      }
      for (let i = 0; i < under.length; i++) if (under[i] === -Infinity) under[i] = far[i]!
    }
    for (let i = 0; i < under.length; i++) if (!Number.isFinite(under[i])) under[i] = 4
    far.set(under)
    // Drawn tight: everywhere either on what is under it, or in the middle of what is beside it. Its own edges only along themselves.
    for (let pass = 0; pass < 70; pass++) {
      for (let j = 0, i = 0; j <= DOWN; j++) {
        for (let k = 0; k <= ACROSS; k++, i++) {
          const side = k === 0 || k === ACROSS
          const end = j === 0 || j === DOWN
          if (side && end) continue
          const level = side ? (far[i - ROW]! + far[i + ROW]!) / 2 : end ? (far[i - 1]! + far[i + 1]!) / 2 : (far[i - 1]! + far[i + 1]! + far[i - ROW]! + far[i + ROW]!) / 4 + SLACK
          far[i] = Math.max(under[i]!, far[i]! + (level - far[i]!) * (side || end ? 1 : 1.7))
        }
      }
    }
    for (let j = 0, i = 0; j <= DOWN; j++) {
      for (let k = 0; k <= ACROSS; k++, i++) {
        const x = across(k / ACROSS)
        const s = x / HALF
        place[i * 3] = x
        place[i * 3 + 1] = THREE.MathUtils.lerp(top(s), hem(s), j / DOWN)
        place[i * 3 + 2] = far[i]!
      }
    }
    position.needsUpdate = true
    smooth(this.sheet)
  }
}
