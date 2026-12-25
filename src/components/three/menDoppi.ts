import * as THREE from 'three'
import { TURN, felt, line, made, weave, type Hat } from './menFelt'
import { hills, own } from './menMath'
import { drawn, sheet, type Skull } from './menShape'

/** The skullcaps of `/men`, each drawn thread by thread: twice, as the thread is coloured and as it stands out of the cloth. */

const { lerp, smoothstep } = THREE.MathUtils
type Pen = CanvasRenderingContext2D

interface Shape {
  /** How high its band is, and how high the middle of it is. */
  tall: number
  top: number
  /** Between how the head goes round, 0, and a square with round corners, 1; and how deep it is folded between them. */
  square: number
  fold: number
}

/** A band round the head, and four sides that lean together over it. */
function shaped(skull: Skull, { tall, top, square, fold: deep }: Shape, [band, lid]: [THREE.Material, THREE.Material]): Hat {
  const edge = (z: number) => 9.0 + (z - 9) * 0.12
  const HIGH = 0.95
  const wall = (around: number, v: number, into: THREE.Vector3) => {
    skull.over(around, skull.crossing(around, HIGH, edge), HIGH, into)
    const [c, s] = [Math.cos(around), Math.sin(around)]
    const far = 7.9 / (Math.abs(c) ** 4 + Math.abs(s) ** 4) ** 0.25
    const k = smoothstep(v, 0.05, 1) * square
    into.x = lerp(into.x, s * far * 0.95, k)
    into.z = lerp(into.z, 1.3 + c * far * 1.08, k)
    into.y += tall * v
  }
  const rim = new THREE.Vector3()
  const round = sheet(160, 18, (u, v, into) => wall((u - 0.5) * TURN, v, into), true)
  const crown = sheet(160, 26, (u, v, into) => {
    const around = (u - 0.5) * TURN
    wall(around, 1, rim)
    // Four sides that sink a little between the folds that lead up from the corners.
    const fold = Math.abs(Math.sin(around * 2)) ** 3
    into.set(0, 0, 1.3)
    into.lerp(rim, 1 - v)
    into.y = rim.y + (top - rim.y) * Math.sin((v * Math.PI) / 2) ** 1.15 + deep * (0.25 * fold ** 2 - 0.55 * (1 - fold)) * Math.sin(v * Math.PI)
  }, true)
  // What is on the crown is drawn as it is seen from over it.
  const uv = crown.attributes.uv as THREE.BufferAttribute
  const at = crown.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + at.getX(i) / 20, 0.5 + (at.getZ(i) - 1.3) / 21)
  return { root: made([round, band], [crown, lid]), edge }
}

const flower = (pen: Pen, x: number, y: number, r: number) => {
  for (let k = 0; k < 8; k++) {
    pen.beginPath()
    pen.ellipse(x + Math.cos((k * TURN) / 8) * r * 0.62, y + Math.sin((k * TURN) / 8) * r * 0.62, r * 0.4, r * 0.17, (k * TURN) / 8, 0, TURN)
    pen.fill()
  }
}

/** Once as it is coloured and once as it is raised: `draw` has the pen set for thread. */
const twice = (width: number, height: number, ground: string, thread: string, draw: (pen: Pen, colour: boolean) => void) =>
  ([true, false] as const).map((colour) =>
    drawn(width, height, (pen) => {
      if (colour) {
        pen.fillStyle = ground
        pen.fillRect(0, 0, width, height)
      } else weave(pen, width, height, 6)
      pen.strokeStyle = pen.fillStyle = colour ? thread : '#e0e0e0'
      pen.lineCap = pen.lineJoin = 'round'
      pen.save()
      draw(pen, colour)
      pen.restore()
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

/** A drop whose tip is bent over: "qalampir". */
const almond = (pen: CanvasRenderingContext2D, size: number) => {
  pen.beginPath()
  pen.moveTo(size * 0.42, -size * 1.02)
  pen.bezierCurveTo(size * 0.02, -size * 0.98, -size * 0.62, -size * 0.35, -size * 0.6, size * 0.28)
  pen.bezierCurveTo(-size * 0.58, size * 0.86, size * 0.5, size * 0.95, size * 0.62, size * 0.3)
  pen.bezierCurveTo(size * 0.7, -size * 0.18, size * 0.12, -size * 0.35, size * 0.42, -size * 1.02)
  pen.closePath()
}

/** The skullcap of Chust: black, four-cornered, embroidered in white with an almond on each side of the crown and a row of arches round the band. */
export function doppi(skull: Skull): Hat {
  const thread = (width: number, height: number, draw: (pen: Pen) => void) => twice(width, height, '#0c0b0d', '#e9e4d8', draw)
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
  return shaped(skull, { tall: 4.7, top: 16, square: 0.85, fold: 1 }, [felt({ map: bandMap, bump: bandBump, deep: 1.6 }), felt({ map: lidMap, bump: lidBump, deep: 1.6 })])
}

/** Velvet, and flowers laid on it in thread that has gold wound about it: every petal with its own threads side by side. */
export function gold(skull: Skull): Hat {
  /** A leaf that begins there and goes that way: its threads lie across it, slantwise. */
  const leaf = (pen: Pen, x: number, y: number, long: number, wide: number, angle: number) => {
    pen.save()
    pen.translate(x, y)
    pen.rotate(angle)
    pen.beginPath()
    pen.moveTo(0, 0)
    pen.bezierCurveTo(long * 0.25, -wide * 0.75, long * 0.7, -wide * 0.6, long, 0)
    pen.bezierCurveTo(long * 0.7, wide * 0.6, long * 0.25, wide * 0.75, 0, 0)
    pen.fill()
    pen.clip()
    pen.strokeStyle = 'rgba(40,22,4,0.55)'
    pen.lineWidth = 1.2
    pen.beginPath()
    for (let k = -wide; k < long + wide; k += 3.6) line(pen, k, -wide, k + wide * 0.9, wide)
    // It is parted down the middle, as a leaf is.
    line(pen, 0, 0, long, 0)
    pen.stroke()
    pen.restore()
  }
  const rose = (pen: Pen, x: number, y: number, r: number, petals: number) => {
    for (let k = 0; k < petals; k++) leaf(pen, x + Math.cos((k * TURN) / petals) * r * 0.24, y + Math.sin((k * TURN) / petals) * r * 0.24, r * 0.78, r * (3.1 / petals), (k * TURN) / petals)
    pen.beginPath()
    pen.arc(x, y, r * 0.2, 0, TURN)
    pen.fill()
  }
  const vine = (pen: Pen, points: [number, number][], width: number) => {
    pen.lineWidth = width
    pen.beginPath()
    points.forEach(([x, y], i) => {
      const [fromX, fromY] = points[Math.max(0, i - 1)]!
      if (i) pen.quadraticCurveTo(fromX + (x - fromX) * 0.15, fromY + (y - fromY) * 0.9, x, y)
      else pen.moveTo(x, y)
    })
    pen.stroke()
  }
  const cords = (pen: Pen, width: number, y: number) => {
    // Two strands of cord twisted together.
    pen.lineWidth = 7
    for (const s of [-1, 1]) {
      pen.beginPath()
      for (let x = 0; x <= width; x += 4) pen[x ? 'lineTo' : 'moveTo'](x, y + s * 5 * Math.cos((x / 32) * TURN))
      pen.stroke()
    }
  }
  const [GROUND, THREAD] = ['#2b060e', '#c79a45']
  const [bandMap, bandBump] = twice(512, 512, GROUND, THREAD, (pen) => {
    for (const y of [26, 486]) cords(pen, 512, y)
    for (const y of [54, 458]) for (let x = 16; x < 512; x += 32) {
      pen.beginPath()
      pen.arc(x, y, 7, 0, TURN)
      pen.fill()
    }
    rose(pen, 256, 262, 128, 10)
    for (const s of [-1, 1]) {
      vine(pen, [[256 + s * 116, 300], [256 + s * 190, 350], [256 + s * 256, 262]], 7)
      vine(pen, [[256 + s * 116, 222], [256 + s * 190, 172], [256 + s * 256, 262]], 7)
      for (const [x, y, a] of [[150, 336, 0.5], [205, 344, 1.3], [150, 186, -0.5], [205, 178, -1.3], [226, 300, 0.2], [226, 222, -0.2]] as const) leaf(pen, 256 + s * x, y, 62, 30, s > 0 ? a : Math.PI - a)
      rose(pen, 256 + s * 256, 262, 60, 7)
      rose(pen, 256 + s * 256, 118, 36, 6)
      rose(pen, 256 + s * 256, 404, 36, 6)
    }
  })
  for (const texture of [bandMap, bandBump]) texture.repeat.set(10, 1)
  const S = 1024
  const [lidMap, lidBump] = twice(S, S, GROUND, THREAD, (pen) => {
    pen.translate(S / 2, S / 2)
    rose(pen, 0, 0, 150, 12)
    pen.lineWidth = 9
    for (const r of [176, 194]) {
      pen.beginPath()
      pen.arc(0, 0, r, 0, TURN)
      pen.stroke()
    }
    for (let k = 0; k < 4; k++) {
      pen.save()
      pen.rotate((k * TURN) / 4)
      rose(pen, 0, 300, 88, 9)
      for (const s of [-1, 1]) {
        vine(pen, [[s * 60, 226], [s * 130, 236], [s * 176, 300]], 7)
        for (const [x, y, a] of [[96, 236, 0.9], [138, 252, 0.2], [160, 292, 1.9], [84, 330, 0.6], [30, 214, 0.1]] as const) leaf(pen, s * x, y, 58, 27, s > 0 ? a : Math.PI - a)
        rose(pen, s * 214, 214, 44, 7)
        leaf(pen, s * 236, 236, 92, 40, s > 0 ? 0.785 : Math.PI - 0.785)
      }
      pen.restore()
    }
  })
  const velvet = { sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color('#5a1020') }
  return shaped(skull, { tall: 5, top: 15.9, square: 0.42, fold: 0.55 }, [felt({ map: bandMap, bump: bandBump, deep: 2, gold: true, look: velvet }), felt({ map: lidMap, bump: lidBump, deep: 2, gold: true, look: velvet })])
}

/** Every thread of the cloth crossed over in silk: "iroqi", all roses and leaves. */
export function iroqi(skull: Skull): Hat {
  const SILKS = { ground: '#0d1017', leaf: '#1e7a3c', shoot: '#7db13a', rose: '#c0132c', petal: '#e8557a', blush: '#f6b9c0', heart: '#f0b323', sky: '#2f7fc4', white: '#efe9dc' }
  type Silk = keyof typeof SILKS
  /** What is there of a rose with its leaves, so far from the middle of it, both counted in stitches. */
  const rose = (x: number, y: number, r: number): Silk | null => {
    const far = Math.hypot(x, y)
    const angle = Math.atan2(y, x)
    const petal = r * (0.78 + 0.22 * Math.abs(Math.cos(angle * 2.5)))
    if (far < r * 0.2) return 'heart'
    if (far < r * 0.34) return 'rose'
    if (far < petal) return Math.abs(Math.cos(angle * 2.5)) < 0.3 ? 'rose' : far > petal * 0.8 ? 'blush' : far > petal * 0.55 ? 'petal' : 'rose'
    // Leaves out of its four corners.
    const [a, b] = [(Math.abs(x) + Math.abs(y)) / Math.SQRT2, Math.abs(Math.abs(x) - Math.abs(y)) / Math.SQRT2]
    if (a < r * 1.75 && b < r * 0.3 * Math.sin(Math.PI * Math.min(1, a / (r * 1.75)))) return b < 0.8 ? 'shoot' : 'leaf'
    return null
  }
  const sewn = (wide: number, high: number, size: number, at: (i: number, j: number) => Silk) =>
    ([true, false] as const).map((colour) =>
      drawn(wide * size, high * size, (pen) => {
        pen.fillStyle = colour ? '#07080b' : '#4a4a4a'
        pen.fillRect(0, 0, wide * size, high * size)
        pen.lineCap = 'round'
        pen.lineWidth = size * 0.42
        // Two short threads, one over the other; and all of one silk and tone at once, for there are tens of thousands.
        for (const s of [-1, 1]) {
          const skeins = new Map<string, [i: number, j: number][]>()
          for (let j = 0; j < high; j++) {
            for (let i = 0; i < wide; i++) {
              const skein = colour ? `${SILKS[at(i, j)]} ${s < 0 ? 0.4 : Math.round(own(i * 31 + j, 3) * 4) / 4}` : `${s < 0 ? '#a8a8a8' : '#e2e2e2'} 1`
              if (!skeins.has(skein)) skeins.set(skein, [])
              skeins.get(skein)!.push([i, j])
            }
          }
          for (const [skein, all] of skeins) {
            const [silk, tone] = skein.split(' ') as [string, string]
            pen.strokeStyle = silk
            pen.globalAlpha = 0.74 + 0.26 * Number(tone)
            pen.beginPath()
            for (const [i, j] of all) line(pen, (i + 0.5 - s * 0.3) * size, (j + 0.2) * size, (i + 0.5 + s * 0.3) * size, (j + 0.8) * size)
            pen.stroke()
          }
        }
        pen.globalAlpha = 1
      }, colour),
    ) as [THREE.Texture, THREE.Texture]
  const [bandMap, bandBump] = sewn(30, 30, 16, (i, j) => {
    const edge = Math.min(j, 29 - j)
    if (edge === 0) return 'white'
    if (edge === 1) return i % 4 < 2 ? 'rose' : 'heart'
    if (edge === 2) return 'white'
    const other = rose(((i + 15) % 30) - 14.5, j - 14.5, 4.6)
    return rose(i - 14.5, j - 14.5, 8.4) ?? (other === 'petal' || other === 'blush' ? 'sky' : other) ?? 'ground'
  })
  for (const texture of [bandMap, bandBump]) texture.repeat.set(12, 1)
  const [lidMap, lidBump] = sewn(128, 128, 8, (i, j) => {
    const [x, y] = [i - 63.5, j - 63.5]
    const [a, b] = [Math.abs(x), Math.abs(y)]
    // A star over the middle, a big rose on each of the four sides, and small ones between them.
    const out = (a > b ? rose(a - 38, b, 13.5) : rose(b - 38, a, 13.5)) ?? rose(x, y, 12)
    const small = rose(a - 31, b - 31, 6)
    return out ?? (small === 'petal' || small === 'blush' ? 'sky' : small) ?? (hills(i * 0.31, j * 0.31, 0, 4) > 0.62 ? 'shoot' : (i * 7 + j * 11) % 37 === 0 ? 'heart' : 'ground')
  })
  return shaped(skull, { tall: 4.7, top: 16.4, square: 0.62, fold: 1 }, [felt({ map: bandMap, bump: bandBump, deep: 1.5, rough: 0.6 }), felt({ map: lidMap, bump: lidBump, deep: 1.5, rough: 0.6 })])
}
