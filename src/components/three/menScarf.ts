import * as THREE from 'three'
import { worn, type Under } from './menExtras'
import { TURN } from './menFelt'
import { own } from './menMath'
import { drawn, Made, sheet } from './menShape'

/** A scarf for `/men`: once round the neck, one end over the other in front, on what is under a coat or a hood; and both down the chest over whatever is worn there. */

const { clamp, lerp, smoothstep } = THREE.MathUtils
const { abs, cos, max, min, sin, PI } = Math
const vector = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** The picture of the cloth is so broad and so high, in centimetres, and has so many threads each way. */
const [CM, THREADS] = [[9.6, 4.8], [64, 32]] as const

/** One place of gathered cloth: so far across it, how far aside that is of its middle, in shares of its breadth; how high its fold stands there, 0 to 1; and how much light gets down to it. */
interface Fold {
  aside: number
  high: number
  open: number
}
/** Uneven, from -1 to 1. */
const wave = (x: number, y: number, seed: number) => sin(x * 2.1 + seed + 1.3 * sin(y * 1.7 + seed * 3)) * 0.6 + sin(x * 3.7 - y * 2.3 + seed * 5) * 0.4
/** Cloth drawn together: round ridges with sharp valleys between them, that lean the way they sag and are not one like the other. */
function folded(across: number, along: number, folds: number, deep: number, seed: number, into: Fold): Fold {
  const phase = (folds * across + 0.4 * wave(across * 1.5, along, seed)) * TURN
  const ridge = 0.5 - 0.5 * cos(phase)
  into.high = ridge ** 0.75 * (0.62 + 0.38 * wave(across * folds * 0.6, along * 0.8, seed + 3))
  into.aside = across - 0.5 - (0.7 * deep * sin(phase)) / TURN / folds - (0.2 * deep * into.high) / folds
  into.open = lerp(1, 0.3 + 0.7 * smoothstep(into.high, 0, 0.5), deep)
  return into
}

/** Nothing is known of what is below, by the numbers of `Front`. */
const FOOT = 5

/** How far forward the cloth hangs at each place seen from in front: over the chest and what is on it, and straight down from what stands out. */
class Front {
  private readonly z = new Float32Array(27 * 42).fill(-99)
  constructor(under: Under) {
    const back = vector(0, 0, -1)
    const p = vector(0, 0, 0)
    for (let i = 0; i < 27; i++) {
      // From below up, and each time from a little before what was found last.
      for (let j = FOOT, z = 0; j < 42; j++) z = this.z[j * 27 + i] = under.drop(p.set(i - 13, j - 50, z > 0 ? min(16, z + 2) : 16), back, 0.12).z
      for (let j = 0; j < FOOT; j++) this.z[j * 27 + i] = this.z[FOOT * 27 + i]!
    }
  }

  /** Something more lies there. */
  lay(place: ArrayLike<number>): this {
    for (let k = 0; k < place.length; k += 3) {
      const [x, y] = [place[k]! + 13, place[k + 1]! + 50]
      if (x < 0 || x > 26 || y < 0 || y > 41) continue
      for (const i of [Math.floor(x), Math.ceil(x)]) for (const j of [Math.floor(y), Math.ceil(y)]) this.z[j * 27 + i] = max(this.z[j * 27 + i]!, place[k + 2]!)
    }
    return this
  }

  /** Taut from one place that carries it to the next one below. */
  hang(from: number): this {
    const { z } = this
    const top = from + 50
    for (let i = 0; i < 27; i++) {
      const held: number[] = []
      for (let j = top; j >= 0; j--) {
        const at = (k: number) => z[k * 27 + i]!
        while (held.length > 1) {
          const [a, b] = [held.at(-2)!, held.at(-1)!]
          if (at(b) >= lerp(at(a), at(j), (a - b) / (a - j))) break
          held.pop()
        }
        held.push(j)
      }
      for (let k = 1; k < held.length; k++) for (let j = held[k - 1]! - 1, [a, b] = [held[k - 1]!, held[k]!]; j > b; j--) z[j * 27 + i] = lerp(z[j * 27 + i]!, lerp(z[a * 27 + i]!, z[b * 27 + i]!, (a - j) / (a - b)), 0.8)
    }
    // Nor does it go into every hollow from side to side.
    for (let time = 0; time < 3; time++) {
      const was = z.slice()
      for (let j = 1; j < 41; j++) for (let i = 1; i < 26; i++) z[j * 27 + i] = max(was[j * 27 + i]!, (2 * was[j * 27 + i]! + was[j * 27 + i - 1]! + was[j * 27 + i + 1]! + was[(j - 1) * 27 + i]! + was[(j + 1) * 27 + i]!) / 6)
    }
    return this
  }

  at(x: number, y: number): number {
    const [u, v] = [clamp(x + 13, 0, 25.99), clamp(y + 50, 0, 40.99)]
    const [i, j] = [Math.floor(u), Math.floor(v)]
    const at = (a: number, b: number) => this.z[b * 27 + a]!
    return lerp(lerp(at(i, j), at(i + 1, j), u - i), lerp(at(i, j + 1), at(i + 1, j + 1), u - i), v - j)
  }
}

export function scarf(under: Under, over: Under, shut: boolean): THREE.Group {
  const made = new Made()
  const wool = woven()
  const fold: Fold = { aside: 0, high: 0, open: 1 }
  /** A tube of cloth, flat: from one edge over its outside to the other and back beneath. Row after row, each place is told how far across it is and which side it is of, and tells how much light it gets. */
  type Row = (across: number, outside: boolean, into: THREE.Vector3) => number
  const strip = (across: number, along: number, wide: number, long: number, row: (v: number) => Row) => {
    const color = new Float32Array((across + 1) * (along + 1) * 3)
    let [o, was, put] = [0, -1, null as Row | null]
    const geometry = sheet(across, along, (u, v, into) => {
      if (v !== was) [was, put] = [v, row(v)]
      // Closer together at the edges, which are round.
      const open = put!((1 - cos(u * TURN)) / 2, u <= 0.5, into)
      color.fill(open, o, (o += 3))
    }, true)
    const uv = geometry.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ((uv.getX(i) * 2 - 0.5) * wide) / CM[0], (uv.getY(i) * long) / CM[1])
    return geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
  }

  // Round the neck: where the middle of it goes, which way is out there, and up along it.
  const ROUND = 40
  const seats = Array.from({ length: ROUND }, (_, i) => {
    const angle = (i / ROUND - 0.5) * TURN
    const front = (1 + cos(angle)) / 2
    const way = vector(-sin(angle), -0.25 - 0.8 * abs(sin(angle)), -cos(angle)).normalize()
    const at = vector(5 * sin(angle), lerp(-8.8, -14.8, front ** 1.3), 6 * cos(angle) - 1.5).addScaledVector(way, -12)
    under.drop(at, way, 1.35 + 0.6 * front ** 6)
    under.off(at)
    return { at, out: under.out.clone().addScaledVector(way, -0.6).normalize() }
  })
  for (let time = 0; time < 5; time++) {
    const was = seats.map(({ at, out }) => ({ at: at.clone(), out: out.clone() }))
    seats.forEach((it, i) => {
      for (const key of ['at', 'out'] as const) it[key].multiplyScalar(2).add(was.at(i - 1)![key]).add(was[(i + 1) % ROUND]![key]).multiplyScalar(0.25)
      it.out.normalize()
    })
  }
  const ring = new THREE.CatmullRomCurve3(seats.map(({ at }) => at), true)
  const outs = new THREE.CatmullRomCurve3(seats.map(({ out }) => out), true)
  /** So far round it, from the back to the back. */
  const frame = (v: number) => {
    const [middle, along, out] = [ring.getPoint(v % 1), ring.getTangent(v % 1), outs.getPoint(v % 1)]
    out.addScaledVector(along, -out.dot(along)).normalize()
    const up = vector(0, 0, 0).crossVectors(along, out).normalize()
    return { middle, out, up: up.y < 0 ? up.negate() : up }
  }
  // It keeps out of the way of the jaw.
  const sunk = Array.from({ length: ROUND }, (_, i) => {
    const { middle, out, up } = frame(i / ROUND)
    return max(0, ...[-1, 0, 1, 2].map((far) => (middle.y + 3.9 * up.y + far * out.y - under.below(middle.x + 3.9 * up.x + far * out.x, middle.z + 3.9 * up.z + far * out.z)) / up.y))
  })
  for (let time = 0; time < 3; time++) sunk.forEach((v, i) => (sunk[i] = max(v, (v + sunk.at(i - 1)! + sunk[(i + 1) % ROUND]!) / 3)))
  sunk.map((v, i) => frame(i / ROUND).up.multiplyScalar(-v)).forEach((by, i) => ring.points[i]!.add(by))
  /** Where a collar stands in its way, at so many places round it and across it, it is lifted over that, and evenly. */
  const ACROSS = 7
  const lifts = new Float32Array(ROUND * ACROSS)
  const [p, q, way] = [vector(0, 0, 0), vector(0, 0, 0), vector(0, 0, 0)]
  for (let i = 0; i < ROUND; i++) {
    const { middle, out, up } = frame(i / ROUND)
    for (let k = 0; k < ACROSS; k++) {
      const inside = 1.1 * sin((k / (ACROSS - 1)) * PI) ** 0.9
      p.copy(middle).addScaledVector(up, (0.5 - k / (ACROSS - 1)) * 8).addScaledVector(out, 3 - inside)
      q.copy(p)
      lifts[i * ACROSS + k] = 3 - under.drop(p, way.copy(out).negate(), 0.15, 3).distanceTo(q)
    }
  }
  const even = (field: Float32Array) => {
    for (let time = 0; time < 4; time++) {
      const was = field.slice()
      const at = (i: number, k: number) => was[((i + ROUND) % ROUND) * ACROSS + clamp(k, 0, ACROSS - 1)]!
      field.forEach((v, o) => {
        const [i, k] = [Math.floor(o / ACROSS), o % ACROSS]
        field[o] = max(v * 0.9, (2 * v + at(i - 1, k) + at(i + 1, k) + at(i, k - 1) + at(i, k + 1)) / 6)
      })
    }
  }
  even(lifts)
  if (over !== under) {
    // And where a lapel or a hood lies on it, it is pressed down under that.
    const pressed = lifts.map((lift, o) => {
      const { middle, out, up } = frame(Math.floor(o / ACROSS) / ROUND)
      const across = (o % ACROSS) / (ACROSS - 1)
      p.copy(middle).addScaledVector(up, (0.5 - across) * 8).addScaledVector(out, lift + 1.9 * sin(across * PI) ** 0.5)
      const inner = under.off(p)
      const off = over.off(p)
      // What a shut hood hides may go in as deep as it likes, and what is seen in it stays.
      const spare = shut ? 1.2 : 0.4
      if (off > inner - 0.3 || off < -spare || off > 4 || (shut && across < 0.6)) return 0
      return min((off + spare) / max(0.4, over.out.dot(out)), shut ? 9 : max(0, inner - 0.5))
    })
    even(pressed)
    pressed.forEach((by, o) => (lifts[o]! -= by))
  }
  const lifted = (v: number, across: number) => {
    const [x, y] = [(v % 1) * ROUND, across * (ACROSS - 1.001)]
    const [i, k] = [Math.floor(x), Math.floor(y)]
    const at = (a: number, b: number) => lifts[(a % ROUND) * ACROSS + b]!
    return lerp(lerp(at(i, k), at(i + 1, k), x - i), lerp(at(i, k + 1), at(i + 1, k + 1), x - i), y - k)
  }
  const ROUGH = 62
  const loop = strip(48, 92, 15, ROUGH, (v) => {
    const { middle, out, up } = frame(v)
    const ahead = (1 + cos((v - 0.5) * TURN)) / 2
    const wide = lerp(8, 6.4, ahead ** 3)
    const folds = 3.6 + 0.5 * sin(v * TURN)
    return (across, outside, into) => {
      folded(across, v * 9, folds, 1, 5, fold)
      const round = max(0, 1 - (2 * across - 1) ** 2) ** 0.45
      const high = outside ? round * (0.6 + 1.05 * fold.high + 0.12 * sin(v * 70 + across * 5) * sin(across * 9 + v * 31)) : -1.2 * round
      into.copy(middle).addScaledVector(up, -(outside ? lerp(across - 0.5, fold.aside, round) : across - 0.5) * wide).addScaledVector(out, high + lifted(v, across))
      if (high < 0.3) under.clear(into, 0.1)
      into.y = min(into.y, under.below(into.x, into.z))
      return outside ? fold.open * (0.55 + 0.45 * round) : 0.4
    }
  })
  made.add(wool, loop)

  // All of it is in a hood that is shut in front.
  if (shut) return made.done()

  const front = new Front(over)
  /** The loop in front, centimetre by centimetre from the right to the left; and how far off its middle lies what goes over it. */
  const before = Array.from({ length: 13 }, (_, i) => frame(0.5 + (i - 6) / ROUGH))
  const STOOD = 1.25
  for (const [i, { middle, out }] of before.entries()) middle.addScaledVector(out, lifted(0.5 + (i - 6) / ROUGH, 0.4))
  // The end that hangs beneath comes out from under the loop; the other one goes up behind the loop, over it, and down.
  const ends = [
    { over: 0, top: -14, hem: -31.5, x: [-1.6, -4.6], gathered: 5.4, spread: 12.5, folds: 3.5, seed: 21 },
    { over: 6, top: 0, hem: -38, x: [0.3, 2.4], gathered: 6, spread: 14, folds: 4.3, seed: 34 },
  ] as const
  for (const { over, hem, x, gathered, spread, folds, seed, ...it } of ends) {
    if (over) front.lay(loop.attributes.position!.array)
    front.hang(over ? -14 : -20)
    /** Where it leaves the loop. */
    const { middle: rim, out: forth } = before[6]!
    const top = over ? rim.y + forth.y * STOOD : it.top
    const long = over + top - hem
    const row = (v: number): Row => {
      const down = v * long - over
      const t = max(0, down) / (long - over)
      const loose = smoothstep(t, 0.04, 0.6)
      const wide = lerp(gathered, spread, loose) * (1 + 0.03 * sin(t * 9 + seed))
      const middle = lerp(x[0], x[1], smoothstep(t, 0, 0.9))
      const [thick, stands] = [lerp(0.55, 0.3, loose), lerp(1.1, 1.25, loose)]
      const angle = PI / 2 + min(0, down / over) * 2.5
      return (across, outside, into) => {
        folded(across, t * 1.6 + seed, folds, 1 - 0.15 * loose, seed, fold)
        const round = max(0, 1 - (2 * across - 1) ** 2) ** 0.35
        const aside = middle + (outside ? lerp(across - 0.5, fold.aside, round) : across - 0.5) * wide
        const high = 0.1 + (outside ? round * (thick + stands * fold.high + 0.12 * sin(across * 7 + t * 19) * sin(t * 11 + seed)) : 0)
        if (down < 0) {
          // Round the loop as it lies there.
          const far = clamp(aside + 6, 0, 11.99)
          const [a, b, w] = [before[Math.floor(far)]!, before[Math.floor(far) + 1]!, far % 1]
          into.lerpVectors(a.middle, b.middle, w)
          into.addScaledVector(q.lerpVectors(a.up, b.up, w), cos(angle) * (2.7 + 0.45 * high)).addScaledVector(q.lerpVectors(a.out, b.out, w), sin(angle) * (STOOD + high))
        } else {
          into.set(aside, top - down + 0.3 * sin(across * 9 + seed) * loose, 0)
          into.z = front.at(into.x, into.y)
          if (over && down < 4) into.z = lerp(before[Math.round(clamp(aside + 6, 0, 12))]!.middle.z + forth.z * STOOD, into.z, smoothstep(down, 0, 4))
          into.z += high
        }
        return outside ? fold.open * (0.5 + 0.5 * round) : 0.4
      }
    }
    const end = strip(52, 54, 17, long, row)
    // The threads that are left over at the hem, twisted together by the dozen.
    const FRINGE = 22
    const hemmed = row(1)
    const tassels: THREE.BufferGeometry[] = []
    for (let k = 0; k < FRINGE; k++) {
      const across = (k + 0.5) / FRINGE
      hemmed(across, true, p)
      hemmed(across, false, q)
      p.add(q).multiplyScalar(0.5)
      const [swing, length] = [0.5 * (own(k, seed) - 0.5), 5.6 + 0.9 * own(k, seed + 1)]
      const tassel = sheet(6, 7, (u, v, into) => {
        const k7 = Math.round(v * 7)
        const [radius, s] = [[0.1, 0.2, 0.13, 0.15, 0.15, 0.14, 0.12, 0.03][k7]!, [0, 0.05, 0.1, 0.3, 0.5, 0.72, 0.92, 1][k7]!]
        const [px, py] = [p.x + swing * s * s + 0.09 * sin(s * 7 + k), p.y + 0.12 - s * length]
        const pz = lerp(p.z, front.at(px, py) + 0.24, smoothstep(s, 0, 0.35))
        into.set(px + sin(u * TURN) * radius, py, max(pz, front.at(px, py) + 0.2) + cos(u * TURN) * radius)
      }, true)
      const uv = tassel.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < uv.count; i++) uv.setXY(i, ((across - 0.5) * 17 + uv.getX(i) * 0.6) / CM[0], (uv.getY(i) * length) / CM[1])
      tassel.setAttribute('color', new THREE.BufferAttribute(new Float32Array(uv.count * 3).fill(0.85), 3))
      tassels.push(tassel)
    }
    for (const it of [end, ...tassels]) {
      front.lay(it.attributes.position!.array)
      made.add(wool, it)
    }
  }
  return made.done()
}

/** Two threads over and two under, each row one farther on. What runs along it is dyed in stripes, and what runs across is all of one colour. */
function woven(): THREE.MeshPhysicalMaterial {
  const EACH = 8
  const [wide, high] = [THREADS[0] * EACH, THREADS[1] * EACH]
  const stripe = (i: number) => (i === 20 || i === 21 || i === 26 || i === 27 ? 2 : i === 23 || i === 24 || i === 52 ? 1 : 0)
  const cloth = (colour: boolean) =>
    drawn(wide, high, (pen) => {
      pen.fillStyle = colour ? '#1d2420' : '#303030'
      pen.fillRect(0, 0, wide, high)
      pen.lineCap = 'round'
      pen.lineWidth = EACH * 0.78
      // All threads of one tone at once.
      const lines = new Map<string, number[]>()
      for (let i = -2; i < THREADS[0] + 2; i++) {
        for (let j = -2; j < THREADS[1] + 2; j++) {
          const turn = (((i + j) % 4) + 4) % 4
          if (turn !== 0 && turn !== 2) continue
          const [a, b] = [(i + THREADS[0]) % THREADS[0], (j + THREADS[1]) % THREADS[1]]
          const shade = Math.floor(2 * own(turn ? b : a, turn) + 2 * own(a * 40 + b, 3))
          const kind = turn ? 3 * min(1, stripe(a)) : stripe(a)
          const tone = colour ? [`hsl(140 6% ${23 + 2 * shade}%)`, `hsl(75 10% ${50 + 5 * shade}%)`, `hsl(28 34% ${30 + 3 * shade}%)`, `hsl(75 8% ${32 + 3 * shade}%)`][kind]! : `hsl(0 0% ${(turn ? 46 : 60) + 7 * shade}%)`
          const list = lines.get(tone) ?? lines.set(tone, []).get(tone)!
          const [x, y] = [(i + 0.5) * EACH, (j + 0.5) * EACH]
          // Over two, seen as long as that.
          list.push(x, y, turn ? x + EACH : x, turn ? y : y + EACH)
        }
      }
      for (const [tone, list] of lines) {
        pen.strokeStyle = tone
        pen.beginPath()
        for (let i = 0; i < list.length; i += 4) {
          pen.moveTo(list[i]!, list[i + 1]!)
          pen.lineTo(list[i + 2]!, list[i + 3]!)
        }
        pen.stroke()
      }
    }, colour)
  return worn(new THREE.MeshPhysicalMaterial({ map: cloth(true), bumpMap: cloth(false), bumpScale: 1.6, vertexColors: true, roughness: 1, side: THREE.DoubleSide, specularIntensity: 0.25, envMapIntensity: 0.6, sheen: 0.55, sheenRoughness: 0.55, sheenColor: new THREE.Color('#6f7a70') }), 'scarf')
}
