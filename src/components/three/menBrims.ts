import * as THREE from 'three'
import { TURN, felt, line, made, stitches, weave, type Hat } from './menFelt'
import { own } from './menMath'
import { drawn, sheet, type Skull } from './menShape'

/** The hats of `/men` that have a brim all round: pressed of felt, plaited of straw or sewn of cloth. */

const { lerp, smoothstep } = THREE.MathUtils
const CENTRE = 1.3

/** Both sides of a brim are one sheet, from the crown over its edge and back: how far out a place on it is, and which side of it. */
const brim = (at: (around: number, t: number, into: THREE.Vector3) => void, thick = 0.13) =>
  sheet(144, 24, (u, v, into) => {
    const t = v < 0.5 ? v * 2 : 2 - v * 2
    at(-(u - 0.5) * TURN, t, into)
    into.y += (v < 0.5 ? 1 : -1) * thick * Math.sqrt(Math.max(0, 1 - t ** 14))
  }, true)

/** Pressed wool has a nap and no threads. */
function nap(): THREE.Texture {
  const map = drawn(256, 256, (pen) => {
    pen.fillStyle = '#808080'
    pen.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 5000; i++) {
      pen.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'
      pen.fillRect((i * 97.13) % 256, (i * 57.71) % 256, 3, 1.5)
    }
  }, false)
  map.repeat.set(24, 8)
  return map
}
const pressed = (color: string) => felt({ color, bump: nap(), deep: 0.8, rough: 0.96 })
const satin = (color = '#0d0d0f') => felt({ color, bump: nap(), deep: 0.15, rough: 0.55 })

/** Straw: over two and under two, every blade of a colour of its own. */
function straw(around: number, across: number): THREE.MeshPhysicalMaterial {
  const [N, S] = [24, 512 / 24]
  const plait = (colour: boolean) => {
    const map = drawn(512, 512, (pen) => {
      pen.fillStyle = colour ? '#7d6a45' : '#404040'
      pen.fillRect(0, 0, 512, 512)
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          const over = (((i - j) % 4) + 4) % 4 < 2
          const blade = over ? i : N + j
          const light = colour ? 74 + 9 * own(blade, 1) + 5 * own(i * N + j, 2) : 62 + 14 * own(blade, 3)
          pen.fillStyle = colour ? `hsl(${39 + 5 * own(blade, 4)} ${40 + 14 * own(blade, 5)}% ${light}%)` : `hsl(0 0% ${light}%)`
          pen.fillRect(i * S + (over ? 1.5 : 0), j * S + (over ? 0 : 1.5), over ? S - 3 : S, over ? S : S - 3)
          // Along each blade its own fine grooves.
          pen.strokeStyle = colour ? 'rgba(120,96,52,0.30)' : 'rgba(0,0,0,0.30)'
          pen.lineWidth = 1
          pen.beginPath()
          for (const k of [0.33, 0.66]) {
            if (over) line(pen, (i + k) * S, j * S, (i + k) * S, (j + 1) * S)
            else line(pen, i * S, (j + k) * S, (i + 1) * S, (j + k) * S)
          }
          pen.stroke()
        }
      }
    }, colour)
    map.repeat.set(around, across)
    return map
  }
  return felt({ map: plait(true), bump: plait(false), deep: 1.4, rough: 0.62, look: { sheen: 0 } })
}

interface Fedora {
  crown: THREE.Material
  brim: THREE.Material
  ribbon: THREE.Material
  /** How far the brim goes aside and ahead, and how much of the crown is under the ribbon. */
  wide: [aside: number, ahead: number]
  band: number
}

/** A crown pinched in front and sunk on top, a ribbon round it, and a brim that dips over the eyes. */
function pinched(skull: Skull, o: Fedora): Hat {
  const edge = (z: number) => 7.9 + (z - 10) * 0.16
  const [HIGH, RIM] = [0.95, 0.74]
  const foot = (around: number, off: number, into: THREE.Vector3) => skull.over(around, skull.crossing(around, HIGH, edge), HIGH + off, into)
  const wall = (around: number, much: number, off: number, into: THREE.Vector3) => {
    foot(around, off, into)
    const pinch = Math.exp(-(((Math.abs(around) - 0.62) / 0.3) ** 2)) * smoothstep(much, 0.3, 1) * 1.15
    const narrow = 1 - 0.13 * much ** 1.5
    into.x = into.x * narrow - Math.sin(around) * pinch
    into.z = CENTRE + (into.z - CENTRE) * narrow - Math.cos(around) * pinch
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
    into.z = lerp(into.z, CENTRE + (into.z - CENTRE) * 0.25, t ** 1.6)
    into.y = y + 0.75 * Math.sin(Math.min(1, t * 2.4) * Math.PI) ** 0.8 * (t < 0.42 ? 1 : 0) - 2.3 * smoothstep(t, 0.15, 1)
    skull.clear(into, 0.65)
  }, true)
  const [aside, ahead] = o.wide
  const rim = brim((around, t, into) => {
    foot(around, -0.15, into)
    const front = Math.cos(around)
    into.x += Math.sin(around) * aside * t
    into.z += front * ahead * t
    into.y += front > 0 ? lerp(1.0, -1.5, front ** 1.5) * t ** 1.4 : lerp(1.0, 1.9, -front) * t ** 1.4
  })
  const ribbon = sheet(144, 6, (u, v, into) => wall((u - 0.5) * TURN, 0.02 + v * o.band, 0.07 * Math.sin(Math.PI * Math.min(1, Math.max(0.02, v))) ** 0.2, into), true)
  // The bow it is tied with, on the person's left.
  const bow = sheet(16, 24, (u, v, into) => {
    wall(1.62 + (u - 0.5) * 0.5, 0.04 + v * (o.band - 0.04), 0.16 + 0.26 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), into)
  })
  return { root: made([crown, o.crown], [rim, o.brim], [ribbon, o.ribbon], [bow, o.ribbon]), edge }
}
export function fedora(skull: Skull): Hat {
  const wool = pressed('#2f2c2b')
  return pinched(skull, { crown: wool, brim: wool, ribbon: satin(), wide: [5.6, 6], band: 0.4 })
}
export const panama = (skull: Skull) => pinched(skull, { crown: straw(11, 3.4), brim: straw(15, 2.6), ribbon: satin('#14161c'), wide: [6.4, 6.8], band: 0.34 })

/** Hard and round, with a brim that is rolled up at both sides. */
export function bowler(skull: Skull): Hat {
  const edge = (z: number) => 8.0 + (z - 10) * 0.14
  const foot = (around: number, off: number, into: THREE.Vector3) => skull.over(around, skull.crossing(around, 0.95, edge), 0.95 + off, into)
  const TOP = 17.7
  const crown = sheet(144, 48, (u, v, into) => {
    foot((u - 0.5) * TURN, 0, into)
    // Straight up at first, and over all at once.
    const up = (v * Math.PI) / 2
    const k = Math.cos(up) ** 0.62
    into.set(into.x * k, into.y + (TOP - into.y) * Math.sin(up) ** 0.92, CENTRE + (into.z - CENTRE) * k)
  }, true)
  const out = (around: number, t: number, into: THREE.Vector3) => {
    foot(around, -0.15, into)
    const aside = Math.sin(around) ** 2
    const far = 4.4 + 0.5 * Math.cos(around) ** 2
    into.x += Math.sin(around) * far * t * (1 - 0.18 * aside * t)
    into.z += Math.cos(around) * far * t
    into.y += (2.7 * aside - 1.1 * (1 - aside)) * t ** 2.2
  }
  const rim = brim(out, 0.16)
  // Bound all round with the same silk as is over it.
  const bound = sheet(144, 10, (u, v, into) => {
    const around = -(u - 0.5) * TURN
    const t = v < 0.5 ? 0.86 + 0.28 * v : 1.14 - 0.28 * v
    out(around, Math.min(1, t), into)
    into.y += (v < 0.5 ? 1 : -1) * 0.21 * Math.sqrt(Math.max(0, 1 - ((t - 0.86) / 0.14) ** 4))
    into.x += Math.sin(around) * 0.06
    into.z += Math.cos(around) * 0.06
  }, true)
  const ribbon = sheet(144, 6, (u, v, into) => {
    foot((u - 0.5) * TURN, 0.07 * Math.sin(Math.PI * Math.min(1, Math.max(0.02, v))) ** 0.2, into)
    into.y += 2.7 * v
    const k = 1 - 0.012 * v
    into.set(into.x * k, into.y, CENTRE + (into.z - CENTRE) * k)
  }, true)
  const bow = sheet(16, 16, (u, v, into) => {
    foot(1.6 + (u - 0.5) * 0.42, 0.14 + 0.22 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), into)
    into.y += 0.25 + 2.2 * v
  })
  const [wool, silk] = [pressed('#141416'), satin()]
  return { root: made([crown, wool], [rim, wool], [bound, silk], [ribbon, silk], [bow, silk]), edge }
}

/** Three creases in the crown, and a broad brim turned up at the sides. */
export function cowboy(skull: Skull): Hat {
  const edge = (z: number) => 8.0 + (z - 10) * 0.15
  const [HIGH, RIM] = [0.95, 0.72]
  const foot = (around: number, off: number, into: THREE.Vector3) => skull.over(around, skull.crossing(around, HIGH, edge), HIGH + off, into)
  const wall = (around: number, much: number, off: number, into: THREE.Vector3) => {
    foot(around, off, into)
    much = Math.max(0, much)
    // Pressed in with a thumb and two fingers on both sides of the front.
    const pinch = Math.exp(-(((Math.abs(around) - 0.78) / 0.46) ** 2)) * smoothstep(much, 0.1, 1) ** 1.2 * 1.05
    const narrow = 1 - 0.12 * much ** 1.4
    into.x = into.x * narrow - Math.sin(around) * pinch
    into.z = CENTRE + (into.z - CENTRE) * narrow - Math.cos(around) * pinch * 0.8
    into.y += much * (8.2 + 0.5 * Math.cos(around * 2))
  }
  const crown = sheet(144, 56, (u, v, into) => {
    const around = (u - 0.5) * TURN
    wall(around, Math.min(1, v / RIM), 0, into)
    if (v <= RIM) return
    const t = (v - RIM) / (1 - RIM)
    const [wide, y] = [Math.abs(into.x) + 1e-6, into.y]
    into.x *= 1 - t ** 1.15
    into.z = lerp(into.z, CENTRE + (into.z - CENTRE) * 0.3, t ** 1.7)
    // Two ridges from front to back, and a trough between them.
    const x = Math.abs(into.x)
    const ridge = smoothstep(wide - x, 0, 2.4)
    into.y = y + 1.35 * Math.sin((ridge * Math.PI) / 2) - 3.1 * (1 - smoothstep(x, 0.3, 3.4)) * smoothstep(t, 0.1, 0.6) * smoothstep(6.8 - Math.abs(into.z - CENTRE), 0, 3)
    skull.clear(into, 0.65)
  }, true)
  const rim = brim((around, t, into) => {
    foot(around, -0.15, into)
    const aside = Math.sin(around) ** 2
    into.x += Math.sin(around) * 8.4 * t * (1 - 0.34 * aside * t ** 1.5)
    into.z += Math.cos(around) * 8.6 * t
    into.y += 5.4 * aside ** 1.6 * t ** 2.3 - 1.9 * Math.abs(Math.cos(around)) ** 2.8 * t ** 1.5
  }, 0.15)
  const [W, H] = [1024, 64]
  const tooled = (pen: CanvasRenderingContext2D) => {
    pen.fillStyle = '#808080'
    pen.fillRect(0, 0, W, H)
    for (let i = 0; i < 1800; i++) {
      pen.fillStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)'
      pen.fillRect(own(i, 1) * W, own(i, 2) * H, 5, 2)
    }
    pen.strokeStyle = '#303030'
    pen.lineWidth = 3
    pen.beginPath()
    for (let x = 0; x < W; x += 32) {
      pen.moveTo(x, H / 2)
      pen.quadraticCurveTo(x + 8, 14, x + 16, H / 2)
      pen.quadraticCurveTo(x + 24, H - 14, x + 32, H / 2)
    }
    pen.stroke()
    for (const y of [7, H - 7]) stitches(pen, [[0, y], [W, y]], 7, 3, '#dcdcdc')
  }
  const strap = felt({ color: '#2a170d', bump: drawn(W, H, tooled, false), deep: 1.6, rough: 0.42 })
  const belt = sheet(144, 6, (u, v, into) => {
    wall((u - 0.5) * TURN, 0.03 + v * 0.2, 0.12 * Math.sin(Math.PI * Math.min(1, Math.max(0.02, v))) ** 0.3, into)
  }, true)
  // Its buckle, on the person's left: a frame of silver.
  const buckle = sheet(48, 10, (u, v, into) => {
    const [a, b] = [u * TURN, v * TURN]
    const far = (Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5) ** -0.2
    wall(1.35 + 0.105 * Math.cos(a) * far * (1 + 0.16 * Math.cos(b)), 0.13 + 0.125 * Math.sin(a) * far * (1 + 0.16 * Math.cos(b)), 0.24 + 0.1 * Math.sin(b), into)
  }, true)
  const silver = felt({ color: '#b9b5ac', bump: nap(), deep: 0.2, rough: 0.3, look: { metalness: 1, sheen: 0 } })
  const suede = pressed('#5b3b24')
  return { root: made([crown, suede], [rim, suede], [belt, strap], [buckle, silver]), edge }
}

/** Cotton, sewn of a lid, a wall and a brim that hangs, with rows of stitches round it. */
export function bucket(skull: Skull): Hat {
  const edge = (z: number) => 8.5 + (z - 9) * 0.14
  const foot = (around: number, off: number, into: THREE.Vector3) => skull.over(around, skull.crossing(around, 0.8, edge), 0.8 + off, into)
  const TOP = 14.9
  const wall = (around: number, much: number, into: THREE.Vector3) => {
    foot(around, 0, into)
    const narrow = 1 - 0.13 * much ** 1.4
    // Nobody irons it: it gives a little here and there.
    const slack = 0.16 * Math.sin(around * 3 + 1) * Math.sin(Math.PI * much) + 0.09 * Math.sin(around * 7 + 2.2) * Math.sin(Math.PI * much)
    into.set(into.x * narrow + Math.sin(around) * slack, lerp(into.y, TOP + 0.1 * Math.sin(around * 2 + 0.7), much), CENTRE + (into.z - CENTRE) * narrow + Math.cos(around) * slack)
  }
  const crown = sheet(144, 24, (u, v, into) => {
    wall((u - 0.5) * TURN, v, into)
  }, true)
  const lid = sheet(144, 16, (u, v, into) => {
    wall((u - 0.5) * TURN, 1, into)
    into.set(into.x * (1 - v), into.y + 0.12 * Math.sin(Math.PI * Math.min(1, v * 6)) * (v < 1 / 6 ? 1 : 0) + 0.9 * Math.sin((v * Math.PI) / 2), CENTRE + (into.z - CENTRE) * (1 - v))
    skull.clear(into, 0.6)
  }, true)
  const rim = brim((around, t, into) => {
    foot(around, -0.1, into)
    const wave = 0.32 * Math.sin(around * 3 + 0.5) + 0.2 * Math.sin(around * 5 + 2)
    into.x += Math.sin(around) * 4.6 * t
    into.z += Math.cos(around) * 4.6 * t
    into.y -= 3.1 * t ** 1.15 + wave * t ** 2
  }, 0.1)
  const cotton = (width: number, height: number, rows: number[], eyes: boolean) => {
    const sew = (pen: CanvasRenderingContext2D, tone: string) => {
      for (const y of rows) stitches(pen, [[0, y], [width, y]], 7, 2.2, tone)
      if (!eyes) return
      // Two holes for air in each side.
      for (const x of [0.22, 0.28, 0.72, 0.78]) {
        pen.lineWidth = 5
        pen.strokeStyle = tone
        pen.setLineDash([])
        pen.beginPath()
        pen.ellipse(x * width, height * 0.4, 9, 12, 0, 0, TURN)
        pen.stroke()
      }
    }
    return felt({
      map: drawn(width, height, (pen) => {
        pen.fillStyle = '#4c5038'
        pen.fillRect(0, 0, width, height)
        sew(pen, '#6d7153')
      }, true),
      bump: drawn(width, height, (pen) => (weave(pen, width, height, 5), sew(pen, '#d0d0d0')), false),
      deep: 1.3,
    })
  }
  const RIMS = 1024
  return {
    root: made(
      [crown, cotton(1536, 256, [10, 246], true)],
      [lid, cotton(1536, 128, [6], false)],
      // Row after row, on both sides of it.
      [rim, cotton(1536, RIMS, Array.from({ length: 9 }, (_, k) => [44 + k * 54, RIMS - 44 - k * 54]).flat(), false)],
    ),
    edge,
  }
}

