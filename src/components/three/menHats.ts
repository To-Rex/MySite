import * as THREE from 'three'
import type { MenChoice } from '@/lib/men'
import { wool } from './menFigure'
import { SHADED } from './menLight'
import { alive } from './menMove'
import { drawn, sheet, toward, type Skull } from './menShape'

/** What the person of `/men` can have on their head: cut to the skull under it, and drawn here to the last stitch. */

type Name = Exclude<MenChoice['headwear'], 'none'>

export interface Hat {
  root: THREE.Object3D
  /** How high its edge is at each depth: no hair grows over that. */
  edge: (z: number) => number
}

const { lerp, smoothstep } = THREE.MathUtils
const TURN = Math.PI * 2

/** Cloth of a hat, with a picture of its own or one colour, and what is raised on it. */
function felt(o: { color?: string; map?: THREE.Texture; bump: THREE.Texture; deep: number; rough?: number }): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({ color: o.color ?? '#ffffff', map: o.map ?? null, bumpMap: o.bump, bumpScale: o.deep, roughness: o.rough ?? 0.9, side: THREE.DoubleSide, specularIntensity: 0.4, envMapIntensity: 0.7, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color('#5a6070') })
  material.onBeforeCompile = (shader) => {
    // What is seen of its inside lies in the dark of it.
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `float open = faceDirection > 0.0 ? 1.0 : 0.16;\n${SHADED('open')}`)
  }
  return alive(material, 'hat')
}

function made(...parts: [THREE.BufferGeometry, THREE.Material][]): THREE.Group {
  const root = new THREE.Group()
  for (const [geometry, material] of parts) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  }
  return root
}

const line = (pen: CanvasRenderingContext2D, x: number, y: number, toX: number, toY: number) => {
  pen.moveTo(x, y)
  pen.lineTo(toX, toY)
}

/** A weave so fine that it is only seen from near. */
function weave(pen: CanvasRenderingContext2D, width: number, height: number, step: number) {
  pen.fillStyle = '#808080'
  pen.fillRect(0, 0, width, height)
  pen.lineWidth = step * 0.45
  pen.strokeStyle = '#8d8d8d'
  pen.beginPath()
  for (let x = -height; x < width; x += step) line(pen, x, height, x + height, 0)
  pen.stroke()
}

/** Rows of stitches: short strokes along a line. */
function stitches(pen: CanvasRenderingContext2D, line: [number, number][], length: number, width: number, color: string) {
  pen.strokeStyle = color
  pen.lineWidth = width
  pen.lineCap = 'round'
  pen.setLineDash([length, length * 0.75])
  pen.beginPath()
  line.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)))
  pen.stroke()
  pen.setLineDash([])
}

function beanie(skull: Skull): Hat {
  const edge = (z: number) => 7.7 + (z - 9) * 0.26
  const CM = 60
  const knit = (geometry: THREE.BufferGeometry, tall: number, rib: (v: number) => number) => {
    const uv = geometry.attributes.uv as THREE.BufferAttribute
    const open = new Float32Array(uv.count * 2)
    for (let i = 0; i < uv.count; i++) {
      open.set([1, rib(uv.getY(i))], i * 2)
      uv.setXY(i, (uv.getX(i) * 54.8) / CM, (uv.getY(i) * tall) / CM)
    }
    geometry.setAttribute('open', new THREE.BufferAttribute(open, 2))
    return geometry
  }
  const material = alive(wool(CM, false), 'beanie')
  material.color.set('#2b3440')
  material.sheenColor.set('#6d7887')
  const crown = sheet(120, 40, (u, v, into) => {
    const around = (u - 0.5) * TURN
    const from = skull.crossing(around, 0.8, edge) + 0.1
    // Under what is turned up it is held to the head; over that it is loose, stands off, and leans back.
    const above = v * (Math.PI / 2 - from)
    const loose = smoothstep(v, 0.4, 0.9)
    skull.over(around, from + above, 0.8 + 0.9 * smoothstep(above, 0.42, 0.75) + 0.6 * loose, into)
    into.z -= 0.7 * loose
    const fold = Math.sin(around * 5 + 1) * 0.12 + Math.sin(around * 9) * 0.06
    into.addScaledVector(toward(around, 0.3, P), fold * smoothstep(v, 0.3, 0.6) * (1 - smoothstep(v, 0.75, 1)))
  }, true)
  // Turned up once: up the inside, over the edge below, and up again outside.
  const TALL = 4.6
  const cuff = sheet(120, 22, (u, v, into) => {
    const around = (u - 0.5) * TURN
    const from = skull.crossing(around, 0.8, edge)
    const s = v * (TALL + 1.6) - 0.8
    const up = Math.min(TALL, Math.max(0, s))
    const round = s < 0 ? -s / 0.8 : s > TALL ? (s - TALL) / 0.8 : 0
    skull.over(around, from + up / 9.6, 0.92 + 0.62 * (up / TALL) + 0.1 * Math.sin((up / TALL) * Math.PI) - 0.65 * (1 - Math.sqrt(1 - Math.min(1, round) ** 2)), into)
  }, true)
  return { root: made([knit(crown, 22, () => 0.55), material], [knit(cuff, TALL + 1.6, () => 1), material]), edge: (z) => edge(z) + 0.4 }
}

const P = new THREE.Vector3()

function cap(skull: Skull): Hat {
  const edge = (z: number) => 7.5 + (z - 10) * 0.2
  const HIGH = 0.75
  const crownAt = (around: number, v: number, into: THREE.Vector3) => {
    const from = skull.crossing(around, HIGH, edge)
    // The two panels in front are stiffened, and stand up before they go back.
    const front = Math.exp(-((around / 0.75) ** 2)) * Math.sin(Math.PI * Math.min(1, v * 1.25)) ** 0.8 * (v < 0.8 ? 1 : 0)
    skull.over(around, lerp(from, Math.PI / 2, v), HIGH + 0.7 * smoothstep(v, 0, 0.9) + 0.75 * front, into)
  }
  const crown = sheet(120, 40, (u, v, into) => crownAt((u - 0.5) * TURN, v, into), true)
  const [W, H] = [1536, 512]
  const PANEL = W / 6
  // Six panels, sewn together under a tape with a row of stitches on each side, and a hole for air in each.
  const seams = (pen: CanvasRenderingContext2D, stitch: string, seam: string | null) => {
    for (let k = 0; k <= 6; k++) {
      const x = k * PANEL
      if (seam) {
        pen.fillStyle = seam
        pen.fillRect(x - 1.5, 0, 3, H)
      }
      for (const s of [-1, 1]) stitches(pen, [[x + s * 9, H], [x + s * 9, H * 0.5], [x + s * 26, 0]], 7, 2.4, stitch)
      pen.fillStyle = seam ? '#202020' : '#0a0c10'
      pen.beginPath()
      pen.ellipse(x + PANEL / 2, H * 0.4, 5, 3.4, 0, 0, TURN)
      pen.fill()
    }
    for (const y of [10, 22]) stitches(pen, [[0, H - y], [W, H - y]], 7, 2.4, stitch)
  }
  const bump = drawn(W, H, (pen) => (weave(pen, W, H, 5), seams(pen, '#d0d0d0', '#303030')), false)
  const map = drawn(W, H, (pen) => {
    pen.fillStyle = '#1b2233'
    pen.fillRect(0, 0, W, H)
    seams(pen, '#2f3a52', null)
  }, true)
  const material = felt({ map, bump, deep: 1.2 })

  // The visor: out of the edge in front, over it and back under, bent down at both sides.
  const HALF = 1.08
  const visor = sheet(64, 34, (u, v, into) => {
    const side = 1 - u * 2
    const around = side * HALF
    skull.over(around, skull.crossing(around, HIGH, edge), HIGH - 0.12, into)
    const t = v < 0.5 ? v * 2 : 2 - v * 2
    const long = 7.3 * (1 - Math.abs(side) ** 2.7) ** 0.62
    const out = Math.sin((t * Math.PI) / 2) ** 0.9
    into.z += long * out
    into.x += side * 0.9 * out * (1 - side * side)
    into.y -= out * (long / 7.3) * (1.9 + 0.045 * into.x * into.x)
    // As thick as the board in it, and rounded where the cloth goes about its edge.
    into.y += (v < 0.5 ? 1 : -1) * 0.13 * Math.sqrt(Math.max(0, 1 - out ** 14))
  })
  const [VW, VH] = [1024, 1024]
  const rows = (pen: CanvasRenderingContext2D, color: string) => {
    for (let k = 1; k <= 6; k++) for (const y of [k * 74, VH - k * 74]) stitches(pen, [[0, y], [VW, y]], 8, 2.6, color)
  }
  const board = felt({
    map: drawn(VW, VH, (pen) => {
      pen.fillStyle = '#1b2233'
      pen.fillRect(0, 0, VW, VH)
      rows(pen, '#2f3a52')
    }, true),
    bump: drawn(VW, VH, (pen) => (weave(pen, VW, VH, 5), rows(pen, '#d8d8d8')), false),
    deep: 1.2,
  })
  const button = sheet(24, 8, (u, v, into) => {
    crownAt(0, 1, P)
    toward(u * TURN, (v * Math.PI) / 2, into).multiply(new THREE.Vector3(0.75, 0.42, 0.75)).add(P)
  }, true)
  return { root: made([crown, material], [visor, board], [button, felt({ color: '#1b2233', bump, deep: 0.3 })]), edge }
}

/**
 * The skullcap of Chust: black, four-cornered, embroidered in white with an
 * almond ("qalampir") on each side of the crown and a row of arches round the band.
 */
function doppi(skull: Skull): Hat {
  const edge = (z: number) => 9.0 + (z - 9) * 0.12
  const TALL = 4.7
  const HIGH = 0.95
  // Between how the head goes round and a square with round corners.
  const wall = (around: number, v: number, into: THREE.Vector3) => {
    skull.over(around, skull.crossing(around, HIGH, edge), HIGH, into)
    const [c, s] = [Math.cos(around), Math.sin(around)]
    const square = 7.9 / (Math.abs(c) ** 4 + Math.abs(s) ** 4) ** 0.25
    const k = smoothstep(v, 0.05, 1) * 0.85
    into.x = lerp(into.x, s * square * 0.95, k)
    into.z = lerp(into.z, 1.3 + c * square * 1.08, k)
    into.y += TALL * v
  }
  const rim = new THREE.Vector3()
  const band = sheet(160, 18, (u, v, into) => wall((u - 0.5) * TURN, v, into), true)
  const lid = sheet(160, 26, (u, v, into) => {
    const around = (u - 0.5) * TURN
    wall(around, 1, rim)
    // Four sides that sink a little between the folds that lead up from the corners.
    const fold = Math.abs(Math.sin(around * 2)) ** 3
    into.set(0, 0, 1.3)
    into.lerp(rim, 1 - v)
    into.y = rim.y + (15.6 + 0.4 - rim.y) * Math.sin((v * Math.PI) / 2) ** 1.15 - (1 - fold) * 0.55 * Math.sin(v * Math.PI) + (fold ** 2) * 0.25 * Math.sin(v * Math.PI)
  }, true)

  const almond = (pen: CanvasRenderingContext2D, size: number) => {
    // A drop whose tip is bent over.
    pen.beginPath()
    pen.moveTo(size * 0.42, -size * 1.02)
    pen.bezierCurveTo(size * 0.02, -size * 0.98, -size * 0.62, -size * 0.35, -size * 0.6, size * 0.28)
    pen.bezierCurveTo(-size * 0.58, size * 0.86, size * 0.5, size * 0.95, size * 0.62, size * 0.3)
    pen.bezierCurveTo(size * 0.7, -size * 0.18, size * 0.12, -size * 0.35, size * 0.42, -size * 1.02)
    pen.closePath()
  }
  const flower = (pen: CanvasRenderingContext2D, x: number, y: number, r: number) => {
    for (let k = 0; k < 8; k++) {
      pen.beginPath()
      pen.ellipse(x + Math.cos((k * TURN) / 8) * r * 0.62, y + Math.sin((k * TURN) / 8) * r * 0.62, r * 0.4, r * 0.17, (k * TURN) / 8, 0, TURN)
      pen.fill()
    }
  }
  /** Drawn twice: as the thread is white, and as it stands out of the cloth. */
  const thread = (width: number, height: number, draw: (pen: CanvasRenderingContext2D) => void) =>
    ([true, false] as const).map((colour) =>
      drawn(width, height, (pen) => {
        if (colour) {
          pen.fillStyle = '#0c0b0d'
          pen.fillRect(0, 0, width, height)
        } else weave(pen, width, height, 6)
        pen.strokeStyle = pen.fillStyle = colour ? '#e9e4d8' : '#e0e0e0'
        pen.lineCap = pen.lineJoin = 'round'
        draw(pen)
        // Each thread for itself: thin dark lines across all that is embroidered.
        pen.globalCompositeOperation = colour ? 'multiply' : 'darken'
        pen.strokeStyle = colour ? 'rgba(120,112,100,0.35)' : 'rgba(120,120,120,0.55)'
        pen.lineWidth = 1.1
        pen.beginPath()
        for (let x = -height; x < width; x += 4.5) line(pen, x, 0, x + height * 0.6, height)
        pen.stroke()
        pen.globalCompositeOperation = 'source-over'
      }, colour),
    ) as [THREE.Texture, THREE.Texture]

  // The band: sixteen arches, four to a side, a flower in each, between two borders.
  const [bandMap, bandBump] = thread(256, 384, (pen) => {
    pen.lineWidth = 9
    for (const y of [16, 366]) {
      pen.beginPath()
      pen.moveTo(0, y)
      pen.lineTo(256, y)
      pen.stroke()
    }
    pen.lineWidth = 5
    pen.beginPath()
    for (let x = 0; x < 256; x += 32) {
      line(pen, x, 350, x + 16, 332)
      pen.lineTo(x + 32, 350)
    }
    pen.stroke()
    pen.lineWidth = 11
    pen.beginPath()
    pen.moveTo(14, 318)
    pen.lineTo(14, 190)
    pen.bezierCurveTo(14, 110, 100, 100, 128, 44)
    pen.bezierCurveTo(156, 100, 242, 110, 242, 190)
    pen.lineTo(242, 318)
    pen.stroke()
    pen.lineWidth = 4.5
    pen.beginPath()
    pen.moveTo(38, 318)
    pen.lineTo(38, 198)
    pen.bezierCurveTo(38, 140, 108, 126, 128, 88)
    pen.bezierCurveTo(148, 126, 218, 140, 218, 198)
    pen.lineTo(218, 318)
    pen.stroke()
    flower(pen, 128, 214, 46)
    pen.beginPath()
    pen.moveTo(128, 256)
    pen.lineTo(128, 318)
    pen.moveTo(128, 300)
    pen.quadraticCurveTo(92, 296, 84, 268)
    pen.moveTo(128, 300)
    pen.quadraticCurveTo(164, 296, 172, 268)
    pen.stroke()
    flower(pen, 0, 66, 24)
    flower(pen, 256, 66, 24)
  })
  for (const texture of [bandMap, bandBump]) texture.repeat.set(16, 1)
  // The crown, seen from over it.
  const S = 1024
  const [lidMap, lidBump] = thread(S, S, (pen) => {
    pen.translate(S / 2, S / 2)
    for (let k = 0; k < 4; k++) {
      pen.save()
      pen.rotate((k * TURN) / 4)
      pen.lineWidth = 6
      pen.beginPath()
      pen.moveTo(0, 0)
      pen.lineTo(S * 0.42, S * 0.42)
      pen.stroke()
      pen.translate(0, S * 0.27)
      pen.rotate(Math.PI)
      pen.lineWidth = 13
      almond(pen, 112)
      pen.stroke()
      pen.lineWidth = 5
      almond(pen, 84)
      pen.stroke()
      flower(pen, 0, 26, 46)
      flower(pen, 6, -44, 18)
      for (const s of [-1, 1]) flower(pen, s * 128, -66, 22)
      pen.restore()
    }
    flower(pen, 0, 0, 34)
  })
  const uv = lid.attributes.uv as THREE.BufferAttribute
  const at = lid.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + at.getX(i) / 20, 0.5 + (at.getZ(i) - 1.3) / 21)
  return { root: made([band, felt({ map: bandMap, bump: bandBump, deep: 1.6 })], [lid, felt({ map: lidMap, bump: lidBump, deep: 1.6 })]), edge }
}

/** A hat of felt: a crown pinched in front and sunk on top, a ribbon round it, and a brim that dips over the eyes. */
function fedora(skull: Skull): Hat {
  const edge = (z: number) => 7.9 + (z - 10) * 0.16
  const [HIGH, RIM] = [0.95, 0.74]
  const foot = (around: number, off: number, into: THREE.Vector3) => skull.over(around, skull.crossing(around, HIGH, edge), HIGH + off, into)
  const wall = (around: number, much: number, off: number, into: THREE.Vector3) => {
    foot(around, off, into)
    const pinch = Math.exp(-(((Math.abs(around) - 0.62) / 0.3) ** 2)) * smoothstep(much, 0.3, 1) * 1.15
    const narrow = 1 - 0.13 * much ** 1.5
    into.x = into.x * narrow - Math.sin(around) * pinch
    into.z = 1.3 + (into.z - 1.3) * narrow - Math.cos(around) * pinch
    into.y += much * (9.15 - 1.05 * Math.cos(around))
  }
  const crown = sheet(144, 48, (u, v, into) => {
    const around = (u - 0.5) * TURN
    wall(around, Math.min(1, v / RIM), 0, into)
    if (v <= RIM) return
    // Over the shoulder of it, and down into the crease from front to back.
    const t = (v - RIM) / (1 - RIM)
    const y = into.y
    into.x *= 1 - t ** 1.25
    into.z = lerp(into.z, 1.3 + (into.z - 1.3) * 0.25, t ** 1.6)
    into.y = y + 0.75 * Math.sin(Math.min(1, t * 2.4) * Math.PI) ** 0.8 * (t < 0.42 ? 1 : 0) - 2.3 * smoothstep(t, 0.15, 1)
    skull.clear(into, 0.65)
  }, true)
  const brim = sheet(144, 24, (u, v, into) => {
    const around = -(u - 0.5) * TURN
    const t = v < 0.5 ? v * 2 : 2 - v * 2
    foot(around, -0.15, into)
    const ahead = Math.cos(around)
    into.x += Math.sin(around) * 5.6 * t
    into.z += ahead * 6 * t
    into.y += ahead > 0 ? lerp(1.0, -1.5, ahead ** 1.5) * t ** 1.4 : lerp(1.0, 1.9, -ahead) * t ** 1.4
    into.y += (v < 0.5 ? 1 : -1) * 0.13 * Math.sqrt(Math.max(0, 1 - t ** 14))
  }, true)
  const ribbon = sheet(144, 6, (u, v, into) => wall((u - 0.5) * TURN, 0.02 + v * 0.4, 0.07 * Math.sin(Math.PI * Math.min(1, Math.max(0.02, v))) ** 0.2, into), true)
  // The bow it is tied with, on the person's left.
  const bow = sheet(16, 24, (u, v, into) => {
    wall(1.62 + (u - 0.5) * 0.5, 0.04 + v * 0.36, 0.16 + 0.26 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), into)
  })
  // Pressed wool has a nap and no threads.
  const nap = drawn(256, 256, (pen) => {
    pen.fillStyle = '#808080'
    pen.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 5000; i++) {
      pen.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'
      pen.fillRect((i * 97.13) % 256, (i * 57.71) % 256, 3, 1.5)
    }
  }, false)
  nap.repeat.set(24, 8)
  const wool = felt({ color: '#2f2c2b', bump: nap, deep: 0.8, rough: 0.96 })
  const satin = felt({ color: '#0d0d0f', bump: nap, deep: 0.15, rough: 0.55 })
  return { root: made([crown, wool], [brim, wool], [ribbon, satin], [bow, satin]), edge }
}

const HATS: Record<Name, (skull: Skull) => Hat> = { doppi, cap, beanie, hat: fedora }
export const hat = (name: Name, skull: Skull): Hat => HATS[name](skull)
