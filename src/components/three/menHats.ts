import * as THREE from 'three'
import type { MenChoice } from '@/lib/men'
import { bowler, bucket, cowboy, fedora, panama } from './menBrims'
import { doppi, gold, iroqi } from './menDoppi'
import { TURN, felt, line, made, stitches, weave, type Hat } from './menFelt'
import { wool } from './menFigure'
import { chugurma, karakul, pompon, telpak, trim, ushanka, type Grow } from './menFur'
import { hills, own } from './menMath'
import { alive } from './menMove'
import { bar, drawn, sheet, toward, type Skull } from './menShape'

/** What the person of `/men` can have on their head: cut to the skull under it, and drawn here to the last stitch. */

type Name = Exclude<MenChoice['headwear'], 'none'>

const { clamp, lerp, smoothstep } = THREE.MathUtils
const P = new THREE.Vector3()
const LOW = new THREE.Vector3()

/** Knitted: of one colour, or in stripes and with a ball of wool on it. */
function knitted(skull: Skull, [ground, sheen]: [string, string], striped?: { grow: Grow; stripe: string }): Hat {
  const edge = (z: number) => 7.7 + (z - 9) * 0.26
  const CM = 60
  const [dark, light] = [new THREE.Color(ground), new THREE.Color(striped?.stripe ?? ground)]
  const knit = (geometry: THREE.BufferGeometry, tall: number, rib: (v: number) => number, stripe: (v: number) => boolean) => {
    const uv = geometry.attributes.uv as THREE.BufferAttribute
    const open = new Float32Array(uv.count * 2)
    const color = new Float32Array(uv.count * 3)
    for (let i = 0; i < uv.count; i++) {
      open.set([1, rib(uv.getY(i))], i * 2)
      ;(stripe(uv.getY(i)) ? light : dark).toArray(color, i * 3)
      uv.setXY(i, (uv.getX(i) * 54.8) / CM, (uv.getY(i) * tall) / CM)
    }
    geometry.setAttribute('open', new THREE.BufferAttribute(open, 2))
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
    return geometry
  }
  const material = alive(wool(CM, false), 'beanie')
  material.color.set('#ffffff')
  material.vertexColors = true
  material.sheenColor.set(sheen)
  const crown = sheet(120, striped ? 96 : 40, (u, v, into) => {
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
  const rows = (v: number) => Boolean(striped) && v > 0.3 && v < 0.86 && ((v - 0.3) / 0.14) % 1 < 0.4
  const root = made([knit(crown, 22, () => 0.55, rows), material], [knit(cuff, TALL + 1.6, () => 1, () => false), material])
  if (striped) {
    const top = new THREE.Box3().setFromBufferAttribute(crown.attributes.position as THREE.BufferAttribute).max.y
    root.add(pompon(striped.grow, new THREE.Vector3(0, top + 1.9, 0.4), 3, { color: '#8a8172', glint: '#4a4234', hide: '#6d6658', yarn: true }))
  }
  return { root, edge: (z) => edge(z) + 0.4 }
}
const beanie = (skull: Skull) => knitted(skull, ['#2b3440', '#6d7887'])
const bobble = (skull: Skull, grow: Grow) => knitted(skull, ['#4d1219', '#8a5a5c'], { grow, stripe: '#b9ae98' })

interface Look {
  cloth: string
  thread: string
  /** Worn back to front: the hole over its strap is on the forehead then. */
  back?: boolean
}

/** A baseball cap. */
function peaked(skull: Skull, { cloth, thread, back = false }: Look): Hat {
  const edge = (z: number) => (back ? 8.3 + (z - 10) * 0.08 : 7.5 + (z - 10) * 0.2)
  /** From how far round the cap to how far round the head. */
  const whole = back ? Math.PI : 0
  const HIGH = 0.75
  const crownAt = (around: number, v: number, into: THREE.Vector3) => {
    const from = skull.crossing(around + whole, HIGH, edge)
    // The two panels in front are stiffened, and stand up before they go back.
    const front = Math.exp(-((around / 0.75) ** 2)) * Math.sin(Math.PI * Math.min(1, v * 1.25)) ** 0.8 * (v < 0.8 ? 1 : 0)
    skull.over(around + whole, lerp(from, Math.PI / 2, v), HIGH + 0.7 * smoothstep(v, 0, 0.9) + (back ? 0.45 : 0.75) * front, into)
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
    pen.fillStyle = cloth
    pen.fillRect(0, 0, W, H)
    seams(pen, thread, null)
    if (!back) return
    // Half an oval is cut out over the strap, and bound: the middle of the back is where its picture begins and ends.
    for (const x of [0, W]) {
      pen.fillStyle = thread
      pen.beginPath()
      pen.ellipse(x, H - 62, 112, 128, 0, Math.PI, TURN)
      pen.fill()
      pen.globalCompositeOperation = 'destination-out'
      pen.beginPath()
      pen.ellipse(x, H - 62, 103, 119, 0, Math.PI, TURN)
      pen.fill()
      pen.globalCompositeOperation = 'source-over'
    }
  }, true)
  const material = felt({ map, bump, deep: 1.2, look: back ? { alphaTest: 0.5 } : {} })

  // The visor: out of the edge in front, over it and back under, bent down at both sides.
  const HALF = 1.08
  const visor = sheet(64, 34, (u, v, into) => {
    const side = 1 - u * 2
    const around = side * HALF
    skull.over(around + whole, skull.crossing(around + whole, HIGH, edge), HIGH - 0.12, into)
    const t = v < 0.5 ? v * 2 : 2 - v * 2
    const long = 7.3 * (1 - Math.abs(side) ** 2.7) ** 0.62
    const out = Math.sin((t * Math.PI) / 2) ** 0.9
    const ahead = back ? -1 : 1
    into.z += ahead * long * out
    into.x += ahead * side * 0.9 * out * (1 - side * side)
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
      pen.fillStyle = cloth
      pen.fillRect(0, 0, VW, VH)
      rows(pen, thread)
    }, true),
    bump: drawn(VW, VH, (pen) => (weave(pen, VW, VH, 5), rows(pen, '#d8d8d8')), false),
    deep: 1.2,
  })
  const button = sheet(24, 8, (u, v, into) => {
    crownAt(0, 1, P)
    toward(u * TURN, (v * Math.PI) / 2, into).multiply(new THREE.Vector3(0.75, 0.42, 0.75)).add(P)
  }, true)
  return { root: made([crown, material], [visor, board], [button, felt({ color: cloth, bump, deep: 0.3 })]), edge }
}
const cap = (skull: Skull) => peaked(skull, { cloth: '#1b2233', thread: '#2f3a52' })
const capback = (skull: Skull) => peaked(skull, { cloth: '#6d1518', thread: '#8d2f31', back: true })

/** Sewn of tweed, and pulled forward until it lies on its own peak. */
function flat(skull: Skull): Hat {
  const edge = (z: number) => 7.9 + (z - 10) * 0.17
  const HIGH = 0.75
  const crown = sheet(144, 48, (u, v, into) => {
    const around = (u - 0.5) * TURN
    const from = skull.crossing(around, HIGH, edge)
    skull.over(around, lerp(from, Math.PI / 2, v), HIGH + 0.7 * smoothstep(v, 0.03, 0.45) * (1 - 0.3 * smoothstep(v, 0.6, 1)), into)
    // In front it goes out over the peak at once, and from there in one long slope up to the crown.
    const ahead = Math.max(0, Math.cos(around)) ** 1.4
    if (ahead > 0) {
      const FOLD = 0.2
      skull.over(around, from, HIGH, LOW)
      LOW.z += 4.2 * ahead
      LOW.y += 1.25 - 0.55 * ahead
      skull.over(0, Math.PI / 2, HIGH + 0.5, P)
      const t = Math.max(0, (v - FOLD) / (1 - FOLD))
      const slope = LOW.clone().lerp(P, t)
      slope.y += 1.5 * Math.sin(Math.PI * t) * (1 - 0.35 * t)
      if (v < FOLD) skull.over(around, from, HIGH, slope).lerp(LOW, Math.sin(((v / FOLD) * Math.PI) / 2) ** 0.8)
      into.lerp(slope, smoothstep(ahead, 0, 0.55))
      skull.clear(into, HIGH)
    }
    // It is wider than the head, and hangs over its edge a little at the sides.
    const side = Math.sin(Math.PI * clamp(v * 1.5, 0, 1)) * Math.sin(around) ** 2
    into.x += Math.sign(into.x) * 0.85 * side
    into.y -= 0.7 * side
    const slack = 0.1 * hills(into.x * 0.35, into.y * 0.35, into.z * 0.35, 3) * Math.sin(Math.PI * v)
    into.addScaledVector(toward(around, 0.6, P), slack)
  }, true)
  const HALF = 0.98
  const peak = sheet(64, 34, (u, v, into) => {
    const side = 1 - u * 2
    const around = side * HALF
    skull.over(around, skull.crossing(around, HIGH, edge), HIGH - 0.05, into)
    const t = v < 0.5 ? v * 2 : 2 - v * 2
    const long = 5.1 * (1 - Math.abs(side) ** 2.6) ** 0.6
    const out = Math.sin((t * Math.PI) / 2) ** 0.9
    into.z += long * out
    into.y -= out * (long / 5.1) * (1.6 + 0.036 * into.x * into.x)
    into.y += (v < 0.5 ? 1 : -1) * 0.16 * Math.sqrt(Math.max(0, 1 - out ** 14))
  })
  // Herringbone: threads that go up to one side and down to the other, a light one beside every dark one, and flecks of other wool among them.
  const S = 512
  const bone = (colour: boolean) => {
    const map = drawn(S, S, (pen) => {
      pen.fillStyle = colour ? '#25221e' : '#6c6c6c'
      pen.fillRect(0, 0, S, S)
      pen.lineWidth = 3.4
      for (let k = 0; k < 8; k++) {
        const [from, wide] = [k * 64, 64]
        for (let y = -wide; y < S + wide; y += 8) {
          pen.strokeStyle = colour ? `hsl(${30 + 10 * own(y + k, 1)} ${9 + 9 * own(y + k, 2)}% ${36 + 12 * own(y * 3 + k, 3)}%)` : '#b4b4b4'
          pen.beginPath()
          if (k % 2) line(pen, from, y, from + wide, y + wide)
          else line(pen, from, y + wide, from + wide, y)
          pen.stroke()
        }
      }
      if (!colour) return
      for (let i = 0; i < 520; i++) {
        pen.fillStyle = ['#7a4a2a', '#1a1815', '#9b8d74', '#4c5a3e'][i % 4]!
        pen.globalAlpha = 0.65
        pen.fillRect(own(i, 5) * S, own(i, 6) * S, 3 + 4 * own(i, 7), 3)
      }
      pen.globalAlpha = 1
    }, colour)
    return map
  }
  const tweed = (around: number, up: number) => {
    const [map, bump] = [bone(true), bone(false)]
    for (const picture of [map, bump]) picture.repeat.set(around, up)
    return felt({ map, bump, deep: 1.5, rough: 1, look: { sheen: 0.5, sheenColor: new THREE.Color('#6f675a') } })
  }
  const button = sheet(20, 6, (u, v, into) => {
    P.set(0, 0, 0)
    skull.over(0, Math.PI / 2, HIGH + 0.63, P)
    toward(u * TURN, (v * Math.PI) / 2, into).multiply(new THREE.Vector3(0.7, 0.35, 0.7)).add(P)
  }, true)
  return { root: made([crown, tweed(12, 4)], [peak, tweed(4.4, 2.4)], [button, tweed(0.6, 0.2)]), edge }
}

/** One round piece of felted wool, drawn together to a band and pulled to one side. */
function beret(skull: Skull): Hat {
  const edge = (z: number) => 8.6 + (z - 9) * 0.1
  const foot = (around: number, up: number, off: number, into: THREE.Vector3) => skull.over(around, skull.crossing(around, 0.7, edge) + up, off, into)
  const band = sheet(144, 6, (u, v, into) => foot((u - 0.5) * TURN, v * 0.14, 0.72 + 0.12 * Math.sin(Math.PI * v), into), true)
  const crown = sheet(144, 48, (u, v, into) => {
    const around = (u - 0.5) * TURN
    foot(around, 0.11, 0.72, into)
    const [x, y, z] = [into.x, into.y, into.z - 1.3]
    // Out of the band, over its fold, and back to the middle: to the person's right and behind far out, on the other side hardly.
    const RIM = 0.34
    const out = v < RIM ? Math.sin(((v / RIM) * Math.PI) / 2) : 1
    const back = v < RIM ? 0 : (v - RIM) / (1 - RIM)
    const over = 1.5 - 2.5 * Math.min(0, Math.sin(around)) + 0.9 * Math.max(0, -Math.cos(around)) + 0.35 * Math.sin(around * 4 + 0.6) + 0.25 * Math.sin(around * 7 + 2)
    const far = Math.hypot(x, z)
    const k = v < RIM ? 1 + (over * out) / far : (1 + over / far) * (1 - back ** 1.35)
    // It hangs where it is wide: there its rim is lower than its band.
    const rim = 2.5 - 0.95 * over
    const y1 = v < RIM ? y + rim * (v / RIM) ** 1.6 - 0.35 * Math.sin((Math.PI * v) / RIM) : lerp(y + rim, 15.3 - 0.06 * x * k, Math.sin((back * Math.PI) / 2) ** 0.85)
    into.set(x * k - 0.9 * back * (1 - back) * 4 * 0.5, y1, 1.3 + z * k)
    skull.clear(into, 0.62)
  }, true)
  const felted = drawn(256, 256, (pen) => {
    pen.fillStyle = '#808080'
    pen.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 6000; i++) {
      pen.strokeStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)'
      const [px, py, turn] = [own(i, 1) * 256, own(i, 2) * 256, own(i, 3) * 7]
      pen.beginPath()
      line(pen, px, py, px + Math.cos(turn) * 6, py + Math.sin(turn) * 6)
      pen.stroke()
    }
  }, false)
  felted.repeat.set(14, 5)
  const wooled = felt({ color: '#141b2b', bump: felted, deep: 0.9, rough: 1, look: { sheen: 0.6, sheenColor: new THREE.Color('#4a5878') } })
  // The tail in the middle, where it was cast on.
  const top = new THREE.Vector3().fromBufferAttribute(crown.attributes.position as THREE.BufferAttribute, 145 * 48)
  const tail = bar([0, 0.35, 0.7, 1.05].map((h) => new THREE.Vector3(top.x + 0.12 * h * h, top.y - 0.1 + h, top.z)), () => new THREE.Vector3(1, 0, 0), (i) => [0.34 - 0.03 * i, 0.34 - 0.03 * i])
  return { root: made([crown, wooled], [band, felt({ color: '#0b0d12', bump: felted, deep: 0.3, rough: 0.6 })], [tail, wooled]), edge }
}

/** A builder's: a shell that stands off the head, with ridges over it and a lip all round. */
function helmet(skull: Skull): Hat {
  const edge = (z: number) => 7.6 + (z - 10) * 0.1
  const OFF = 2.3
  const foot = (around: number, off: number, into: THREE.Vector3) => skull.over(around, skull.crossing(around, OFF, edge), off, into)
  const shell = sheet(180, 80, (u, v, into) => {
    const around = (u - 0.5) * TURN
    const from = skull.crossing(around, OFF, edge)
    const up = lerp(from, Math.PI / 2, v)
    skull.over(around, up, OFF + 0.75 * smoothstep(v, 0, 0.8), into)
    // Three ridges from front to back, that rise out of it.
    const over = smoothstep(into.y, 10.4, 15.2)
    const ridge = (at: number, wide: number) => Math.exp(-(((into.x - at) / wide) ** 6))
    into.y += over * (0.62 * ridge(0, 0.95) + 0.36 * (ridge(2.9, 0.55) + ridge(-2.9, 0.55)))
  }, true)
  const lip = sheet(180, 20, (u, v, into) => {
    const around = -(u - 0.5) * TURN
    const t = v < 0.5 ? v * 2 : 2 - v * 2
    foot(around, OFF - 0.1, into)
    const ahead = Math.max(0, Math.cos(around)) ** 1.6
    const far = 0.85 + 3.3 * ahead
    into.x += Math.sin(around) * far * t
    into.z += Math.cos(around) * far * t
    into.y -= (0.2 + 1.05 * ahead) * t ** 1.3
    into.y += (v < 0.5 ? 1 : -1) * 0.12 * Math.sqrt(Math.max(0, 1 - t ** 10))
  }, true)
  const plain = drawn(8, 8, (pen) => {
    pen.fillStyle = '#808080'
    pen.fillRect(0, 0, 8, 8)
  }, false)
  const shine = felt({ color: '#d9960f', bump: plain, deep: 0, rough: 0.42, look: { clearcoat: 0.55, clearcoatRoughness: 0.18, specularIntensity: 1, envMapIntensity: 1, sheen: 0 } })
  // What it is held to the head with.
  const strap = sheet(120, 6, (u, v, into) => {
    const around = (u - 0.5) * TURN
    skull.over(around, skull.crossing(around, 0.8, edge) + 0.02 + v * 0.26, 0.82, into)
  }, true)
  const webbing = felt({ color: '#17181a', bump: drawn(64, 64, (pen) => weave(pen, 64, 64, 8), false), deep: 0.8, rough: 0.8 })
  return { root: made([shell, shine], [lip, shine], [strap, webbing]), edge }
}

/** A cook's: a stiff band, and over it a bag of white cotton in folds. */
function toque(skull: Skull): Hat {
  const edge = (z: number) => 8.5 + (z - 9) * 0.12
  const [HIGH, BAND] = [0.7, 5.6]
  const foot = (around: number, off: number, into: THREE.Vector3) => skull.over(around, skull.crossing(around, HIGH, edge), HIGH + off, into)
  const band = sheet(144, 12, (u, v, into) => {
    foot((u - 0.5) * TURN, 0.12, into)
    into.y += BAND * v
  }, true)
  const FOLDS = 30
  const bag = sheet(FOLDS * 12, 64, (u, v, into) => {
    const around = (u - 0.5) * TURN
    foot(around, 0, into)
    const from = into.y + BAND - 0.3
    const [side, over] = [Math.min(1, v / 0.62), Math.max(0, v - 0.62) / 0.38]
    // It swells out of the band and sinks in upon itself; every fold begins at the band, and most of them are lost over the top.
    const swell = 1 + 0.2 * Math.sin(side * Math.PI * 0.72) + 0.05 * side
    const pleat = 0.034 * Math.cos(around * FOLDS + 0.5 * Math.sin(around * 3)) * (1 - 0.55 * side) * (1 - over) + 0.05 * hills(Math.sin(around) * 2.4, side * 1.6, Math.cos(around) * 2.4, 2) * side
    const k = (swell + pleat) * Math.max(0, Math.cos((over * Math.PI) / 2)) ** 0.7
    into.x *= k
    into.z = 1.3 + (into.z - 1.3) * k - 1.1 * side
    into.x += 0.7 * side * side
    into.y = lerp(from, 13, over) + 5.6 * side + 1.7 * Math.sin((over * Math.PI) / 2) - 0.9 * smoothstep(over, 0.4, 1) + 0.35 * hills(into.x * 0.4, 1, into.z * 0.4, 8) * over
  }, true)
  const cotton = drawn(256, 256, (pen) => weave(pen, 256, 256, 4), false)
  cotton.repeat.set(12, 4)
  const white = felt({ color: '#d8d8d4', bump: cotton, deep: 0.6, look: { sheenColor: new THREE.Color('#b8bcc4') } })
  return { root: made([bag, white], [band, white]), edge }
}

/** Terry cloth round the brow. */
function headband(skull: Skull): Hat {
  const edge = (z: number) => 8.8 + (z - 9) * 0.12
  const [W, H] = [2048, 192]
  const WIDE = 4.6
  const band = sheet(144, 20, (u, v, into) => {
    const around = (u - 0.5) * TURN
    const from = skull.crossing(around, 0.35, edge)
    // Over the hair, and on the skin where there is none before it.
    const bare = smoothstep(Math.cos(around), 0.3, 0.8) * (1 - smoothstep(v, 0.1, 0.4))
    skull.over(around, from + (v * WIDE) / 9.8, 0.46 - 0.26 * bare + 0.32 * Math.sin(Math.PI * clamp(v, 0.02, 0.98)) ** 0.35 + 0.03 * Math.sin(around * 22) * Math.sin(Math.PI * v), into)
  }, true)
  // Loops of thread, thousands of them: all of one tone at once.
  const loops = (pen: CanvasRenderingContext2D, tone: (y: number, k: number) => string) => {
    const tones = new Map<string, number[]>()
    for (let i = 0; i < 26000; i++) {
      const one = tone(own(i, 2) * H, Math.round(own(i, 3) * 8) / 8)
      if (!tones.has(one)) tones.set(one, [])
      tones.get(one)!.push(i)
    }
    pen.lineWidth = 2
    for (const [one, all] of tones) {
      pen.strokeStyle = one
      pen.beginPath()
      for (const i of all) {
        const [x, y, turn] = [own(i, 1) * W, own(i, 2) * H, own(i, 4) * 6]
        pen.moveTo(x + 2.6 * Math.cos(turn), y + 2.6 * Math.sin(turn))
        pen.arc(x, y, 2.6, turn, turn + 4)
      }
      pen.stroke()
    }
  }
  const striped = (y: number) => Math.abs(y - H * 0.38) < H * 0.055 || Math.abs(y - H * 0.62) < H * 0.055
  const map = drawn(W, H, (pen) => {
    pen.fillStyle = '#6e0f16'
    pen.fillRect(0, 0, W, H)
    pen.fillStyle = '#c9c4ba'
    for (const y of [0.38, 0.62]) pen.fillRect(0, H * (y - 0.05), W, H * 0.1)
    loops(pen, (y, k) => (striped(y) ? `hsl(40 12% ${74 + 14 * k}%)` : `hsl(356 74% ${19 + 12 * k}%)`))
  }, true)
  const bump = drawn(W, H, (pen) => {
    pen.fillStyle = '#505050'
    pen.fillRect(0, 0, W, H)
    loops(pen, (_, k) => `hsl(0 0% ${45 + 45 * k}%)`)
  }, false)
  return { root: made([band, felt({ map, bump, deep: 2.4, rough: 1, look: { sheen: 0.7, sheenColor: new THREE.Color('#8a4a4c') } })]), edge, band: WIDE - 0.4 }
}

/** Over the ears, and held there by a band over the crown. */
function headphones(skull: Skull): Hat {
  const SET = -0.4
  const plain = drawn(8, 8, (pen) => {
    pen.fillStyle = '#808080'
    pen.fillRect(0, 0, 8, 8)
  }, false)
  const shell = felt({ color: '#101114', bump: plain, deep: 0, rough: 0.38, look: { clearcoat: 0.3, clearcoatRoughness: 0.3, specularIntensity: 0.8, sheen: 0 } })
  const steel = felt({ color: '#8f9298', bump: plain, deep: 0, rough: 0.28, look: { metalness: 1, sheen: 0 } })
  const grain = drawn(256, 256, (pen) => {
    pen.fillStyle = '#808080'
    pen.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2600; i++) {
      pen.fillStyle = i % 3 ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.18)'
      pen.beginPath()
      pen.ellipse(own(i, 1) * 256, own(i, 2) * 256, 3.4, 2.2, own(i, 3) * 3, 0, TURN)
      pen.fill()
    }
  }, false)
  grain.repeat.set(5, 2)
  const leather = felt({ color: '#17171a', bump: grain, deep: 0.7, rough: 0.5, look: { sheen: 0 } })
  // Over the crown from ear to ear: each place so high over the skin, or over where the cups hold it off.
  const over = (angle: number, high: number) => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const p = skull.over(c > 0 ? Math.PI / 2 : -Math.PI / 2, Math.asin(clamp(s, -1, 1)), high, new THREE.Vector3())
    return p.setZ(SET).setX(Math.sign(c) * Math.max(Math.abs(p.x), 9.2 * smoothstep(1 - s, 0.35, 0.95)))
  }
  const arc = (from: number, high: number) => Array.from({ length: 61 }, (_, i) => over(lerp(from, Math.PI - from, i / 60), high))
  const ahead = () => new THREE.Vector3(0, 0, 1)
  const parts: [THREE.BufferGeometry, THREE.Material][] = [
    [bar(arc(0.3, 1.5), ahead, () => [2.7, 0.42]), shell],
    [bar(arc(0.62, 1.12), ahead, (i) => [2.5 * Math.sin(Math.PI * clamp(i / 60, 0.03, 0.97)) ** 0.2, 0.62]), leather],
  ]
  for (const side of [-1, 1]) {
    const [x, y] = [side * 9.35, 2.1]
    // The arm that slides out of the band, and the fork the cup hangs in.
    parts.push([bar([over(side > 0 ? 0.42 : Math.PI - 0.42, 1.5), over(side > 0 ? 0.2 : Math.PI - 0.2, 1.5), new THREE.Vector3(side * 10.2, 5.4, SET), new THREE.Vector3(side * 10.5, 3.4, SET)], ahead, () => [1.5, 0.28]), steel])
    const cup = (rows: [out: number, wide: number][]) => {
      const curve = new THREE.CatmullRomCurve3(rows.map(([out, wide]) => new THREE.Vector3(out, wide, 0)), false, 'centripetal')
      return sheet(72, 48, (u, v, into) => {
        const p = curve.getPoint(v)
        const angle = side * u * TURN
        into.set(x + side * p.x, y + Math.cos(angle) * 4.35 * p.y, SET + Math.sin(angle) * 3.65 * p.y)
      }, true)
    }
    // The cushion: a ring, against the head.
    parts.push([cup([[-0.6, 0.56], [-1.35, 0.62], [-1.62, 0.78], [-1.4, 0.94], [-0.7, 1.0], [-0.1, 0.95]]), leather])
    parts.push([cup([[-0.35, 0.93], [0.1, 0.985], [0.75, 0.97], [1.25, 0.86], [1.5, 0.62], [1.56, 0.3], [1.56, 0.0]]), shell])
    parts.push([cup([[1.46, 0.72], [1.56, 0.7], [1.58, 0.66], [1.5, 0.64]]), steel])
  }
  // The strip of hair under the band is pressed flat, and no more: it is as broad as that, from front to back.
  return { root: made(...parts), edge: () => SET - 1.4, band: 2.8, across: true }
}

/** Red velvet that falls over to one side, white fur round its edge, and a ball of it at the end. */
function santa(skull: Skull, grow: Grow): Hat {
  const edge = (z: number) => 8.6 + (z - 9) * 0.12
  const foot = (around: number, height: number, up: number, into: THREE.Vector3) => skull.over(around, skull.crossing(around, 0.5, edge) + up / 9.8, height, into)
  // The line it goes along, and how wide it is there.
  const way = new THREE.CatmullRomCurve3([[0, 9, 1.3], [0, 13, 0.7], [1.4, 16.8, -0.6], [5, 18.3, -2.4], [9.1, 16.4, -3.6], [11.6, 12.4, -3.6], [12.3, 7.6, -3]].map(([x, y, z]) => new THREE.Vector3(x, y, z)))
  const wide = [9.4, 8.9, 6.9, 4.6, 3.1, 2, 1]
  const [along, across, up] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const bag = sheet(120, 72, (u, v, into) => {
    const around = (u - 0.5) * TURN
    const t = smoothstep(v, 0, 1) * 0.25 + v * 0.75
    const [middle] = [way.getPoint(t)]
    way.getTangent(t, along)
    // Level where it begins: ahead is what looks forward there, all along it.
    across.set(1, 0, 0).addScaledVector(along, -along.x)
    if (across.lengthSq() < 0.05) across.set(0, -1, 0)
    across.normalize()
    up.crossVectors(across, along).normalize()
    const i = Math.min(wide.length - 2, Math.floor(t * (wide.length - 1)))
    const far = lerp(wide[i]!, wide[i + 1]!, t * (wide.length - 1) - i)
    // Where it turns over it is in folds, and all of it hangs a little unevenly.
    const crease = Math.exp(-(((t - 0.42) / 0.13) ** 2))
    const r = far * (1 + 0.1 * crease * Math.sin(around * 4 + t * 26) + 0.045 * Math.sin(around * 7 + t * 9) * smoothstep(t, 0.1, 0.3))
    P.copy(middle).addScaledVector(across, Math.sin(around) * r).addScaledVector(up, Math.cos(around) * r * 1.05)
    foot(around, 0.5 + 0.3 * smoothstep(v, 0.2, 0.3), v * 14, into)
    into.lerp(P, smoothstep(v, 0.1, 0.34))
    skull.clear(into, 0.7)
  }, true)
  const pile = drawn(256, 256, (pen) => {
    pen.fillStyle = '#808080'
    pen.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 9000; i++) {
      pen.fillStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)'
      pen.fillRect(own(i, 1) * 256, own(i, 2) * 256, 2, 4)
    }
  }, false)
  pile.repeat.set(14, 10)
  const velvet = felt({ color: '#8e0b12', bump: pile, deep: 0.7, rough: 0.85, look: { sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color('#c03038') } })
  const root = made([bag, velvet])
  const fur = { color: '#c4c4c1', glint: '#50504e', hide: '#a5a5a2' }
  root.add(trim(skull, grow, foot, 4.4, { ...fur, long: 1.35, on: [0, 9.6, 1.3] }))
  root.add(pompon(grow, new THREE.Vector3(12.4, 6, -2.9), 2.5, fur))
  return { root, edge }
}

const HATS: Record<Name, (skull: Skull, grow: Grow) => Hat> = { doppi, gold, iroqi, karakul, telpak, chugurma, ushanka, beanie, bobble, santa, cap, capback, flat, beret, bucket, hat: fedora, panama, bowler, cowboy, helmet, toque, headband, headphones }
export const hat = (name: Name, skull: Skull, grow: Grow): Hat => HATS[name](skull, grow)
