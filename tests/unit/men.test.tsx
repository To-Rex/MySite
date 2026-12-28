// @vitest-environment jsdom
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ARMS } from '@/components/three/menArms'
import { readHead, readTables, tufts, type Tables } from '@/components/three/menFigure'
import type { Vec } from '@/components/three/menMath'
import type { WearFile } from '@/components/three/menWear'
import { dictionaries } from '@/i18n/context'
import { I18nProvider } from '@/i18n/I18nProvider'
import { CHOICES, CLOTHS, DOTS, DYES, KINDS, onMenDeed, setMenTouched, toneOf } from '@/lib/men'
import { WEIGHT, menDanceAhead, menDanceFile, menTuneFile } from '@/lib/menFiles'
import { Men } from '@/sections/Men'
import { ThemeProvider } from '@/theme/ThemeProvider'

const asset = (name: string) => readFileSync(resolve(process.cwd(), 'src/assets/men', name))

describe('the words of /men, where there is no WebGL', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }))
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue(null) as never
    window.history.replaceState(null, '', '/men?lang=de')
    render(
      <ThemeProvider>
        <I18nProvider>
          <Men />
        </I18nProvider>
      </ThemeProvider>,
    )
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('gives the name, says why there is no portrait, and leads home in the same language', () => {
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Dilshodjon Haydarov')
    expect(screen.getByRole('status').textContent).toBe(dictionaries.de.men.failed)
    expect(screen.getByRole('link', { name: dictionaries.de.notFound.home }).getAttribute('href')).toBe('/?lang=de')
    expect(document.title).toBe(dictionaries.de.men.metaTitle)
  })

  it('credits the model the head was shaped from, and the credit has its licence', () => {
    const credit = screen.getByRole('link', { name: dictionaries.de.men.credit })
    const licence = readFileSync(resolve(process.cwd(), `public${credit.getAttribute('href')}`), 'utf8')
    expect(licence).toContain('Copyright (c) 2020 USC Institute for Creative Technologies')
    expect(licence).toContain('Permission is hereby granted, free of charge')
    // CC BY asks for these.
    for (const maker of ['Mindfront', 'punkduck', 'creativecommons.org/licenses/by/4.0', 'creativecommons.org/licenses/by/3.0']) expect(licence).toContain(maker)
  })

  it('keeps whoever undoes everything on the button for it, and offers it to nobody else while there is nothing to undo', () => {
    const deaf = onMenDeed(() => (setMenTouched(false), true))
    act(() => setMenTouched(true))
    const button = screen.getByRole('button', { name: dictionaries.de.men.reset })
    expect([button.getAttribute('aria-disabled'), button.tabIndex]).toEqual(['false', 0])
    button.focus()
    act(() => button.click())
    expect(document.activeElement).toBe(button)
    expect([button.getAttribute('aria-disabled'), button.tabIndex]).toEqual(['true', -1])
    deaf()
  })
})

describe('the file the portrait is read from', () => {
  const bytes = gunzipSync(asset('head.bin.gz'))
  const file = readHead(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

  it.each(['head', 'body'] as const)('has every corner of the %s it points to', (name) => {
    const vertices = file.part(`${name}Position`).length / 3
    expect(vertices).toBeGreaterThan(5000)
    expect(file.part(`${name}Normal`).length / 2).toBe(vertices)
    expect(file.part(`${name}Uv`).length / 2).toBe(vertices)
    const index = file.part(`${name}Index`)
    expect(index.length % 3).toBe(0)
    // Every corner is used, the first of them first: that is how they are numbered.
    expect(new Set(index).size).toBe(vertices)
    expect(index.reduce((most, i) => Math.max(most, i))).toBe(vertices - 1)
    expect(index[0]).toBe(0)
  })

  it('has hair, brows and lashes, three points to each, none far from where it grows', () => {
    for (const [name, least, longest] of [['hair', 15000, 4], ['brows', 200, 1.2], ['lashes', 150, 1.2]] as const) {
      const points = tufts(file, name)
      expect(points.length % 9, name).toBe(0)
      expect(points.length / 9, name).toBeGreaterThan(least)
      let most = 0
      for (let i = 0; i < points.length; i += 9) most = Math.max(most, Math.hypot(points[i + 6]! - points[i]!, points[i + 7]! - points[i + 1]!, points[i + 8]! - points[i + 2]!))
      expect((most / 65535) * file.span, name).toBeLessThan(longest)
    }
  })

  it('has two eyes, one each side, that look ahead', () => {
    expect(file.eyes.map((eye) => Math.sign(eye.center[0])).sort()).toEqual([-1, 1])
    for (const eye of file.eyes) {
      expect(eye.gaze[2]).toBeGreaterThan(0.9)
      expect(eye.upper.length).toBeGreaterThan(8)
      expect(eye.lower.length).toBeGreaterThan(8)
    }
  })

  it('has the lids on the eyes, and no hair of the brows on the lids', () => {
    const brows = tufts(file, 'brows')
    const at = (hair: number, point: number, axis: number) => file.low[axis]! + (brows[hair * 9 + point * 3 + axis]! / 65535) * file.span
    for (const { center, upper, lower } of file.eyes) {
      for (const lid of [upper, lower]) {
        const middle = lid[Math.floor(lid.length / 2)]!
        // The ball is 1.5 cm: a lid farther off leaves a gap, one nearer goes into it.
        expect(Math.hypot(...middle.map((v, i) => v - center[i]!))).toBeCloseTo(1.53, 1)
      }
      const top = Math.max(...upper.map((p) => p[1]))
      const [left, right] = [Math.min(...upper.map((p) => p[0])), Math.max(...upper.map((p) => p[0]))]
      for (let hair = 0; hair < brows.length / 9; hair++) {
        for (const point of [0, 1, 2]) {
          const x = at(hair, point, 0)
          // The brow itself ends 5 mm above the edge of the lid; three hairs once stood 2 mm above it, on the lid.
          if (x > left && x < right) expect(at(hair, point, 1) - top).toBeGreaterThan(0.4)
        }
      }
    }
  })

  it('has lips that touch, seen from below too', () => {
    const at = file.part('headPosition')
    const index = file.part('headIndex')
    // From 40 degrees below, along x: how far back each ray through the mouth gets before it meets skin.
    const [rise, away] = [Math.sin(0.7), -Math.cos(0.7)]
    const near: number[][] = []
    for (let i = 0; i < index.length; i += 3) {
      const corners = [0, 1, 2].flatMap((k) => [0, 1, 2].map((axis) => file.low[axis]! + (at[index[i + k]! * 3 + axis]! / 65535) * file.span))
      if (corners.every((v, k) => k % 3 !== 1 || Math.abs(v + 3.6) < 2) && corners.every((v, k) => k % 3 !== 2 || v > 8)) {
        // Across the ray and along it, instead of up and forward.
        near.push([0, 3, 6].flatMap((k) => [corners[k]!, corners[k + 1]! * -away + corners[k + 2]! * rise, corners[k + 1]! * rise + corners[k + 2]! * away]))
      }
    }
    const depth = (x: number, y: number) => {
      let least = Infinity
      for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of near as [number, number, number, number, number, number, number, number, number][]) {
        const whole = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        const a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / whole
        const b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / whole
        if (a >= 0 && b >= 0 && a + b <= 1) least = Math.min(least, a * az + b * bz + (1 - a - b) * cz)
      }
      return least
    }
    for (let x = -1.8; x <= 1.81; x += 0.4) {
      const down = Array.from({ length: 60 }, (_, i) => depth(x, 4 + i * 0.03))
      const steps = down.slice(1).map((d, i) => Math.abs(d - down[i]!))
      expect(Math.max(...steps), `at ${x.toFixed(1)}`).toBeLessThan(0.3)
    }
  })

  it('weighs what the page counts its loading by', () => {
    const weigh = (name: string) => statSync(resolve(process.cwd(), 'src/assets/men', name)).size
    expect(WEIGHT).toEqual({ head: weigh('head.bin.gz'), skin: weigh('skin.webp') })
  })

  it.each(['skin.webp', 'folds.webp', 'lids.webp', 'still-wide.webp', 'still-tall.webp', ...KINDS.map((what) => `choice/${what}.webp`)])('says nothing in %s of the photographs it came from', (name) => {
    // The originals knew where they were taken. A WebP keeps such things in chunks of these names.
    const picture = asset(name).toString('latin1')
    for (const chunk of ['EXIF', 'XMP ', 'GPS', 'Apple', 'iPhone']) {
      expect(picture.slice(0, 64).includes(chunk) || picture.includes(`${chunk}\0`), chunk).toBe(false)
    }
    // And says at its beginning that it has them.
    if (picture.startsWith('VP8X', 12)) expect(picture.charCodeAt(20) & 0b1100).toBe(0)
  })
})

describe('what a dance needs', () => {
  it('is sent for as soon as it is asked for, and once', async () => {
    const asked = vi.fn(async () => new Response('x'))
    vi.stubGlobal('fetch', asked)
    menDanceAhead('polka')
    menDanceAhead('polka')
    await Promise.all([menDanceFile('polka'), menTuneFile('polka')])
    expect(asked).toHaveBeenCalledTimes(2)
    // The tune of that one is made here.
    menDanceAhead('modern')
    await menDanceFile('modern')
    expect(asked).toHaveBeenCalledTimes(3)
    vi.unstubAllGlobals()
  })
})

describe('the pictures on the buttons', () => {
  it.each(KINDS)('has one of each %s there is to choose', (what) => {
    // A WebP that says what its colours are begins with that, whether it can be seen through, and how wide and how high it is, less one.
    const picture = asset(`choice/${what}.webp`)
    expect(picture.toString('latin1', 12, 16)).toBe('VP8X')
    expect(picture[20]! & 0b10000).toBe(0)
    expect(picture.readUIntLE(24, 3) + 1).toBe(CHOICES[what].length * 160)
    expect(picture.readUIntLE(27, 3) + 1).toBe(200)
  })

  it('weighs less than two fifths of the portrait, all of them together', () => {
    const weight = KINDS.reduce((sum, what) => sum + asset(`choice/${what}.webp`).length, 0)
    expect(weight).toBeLessThan((WEIGHT.head + WEIGHT.skin) * 0.4)
  })
})

describe('the colours', () => {
  /** Light as it is, and not as it is written. */
  const light = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number]
  /** How far apart two colours are to the eye: under two they are the same. */
  const apart = (one: string, other: string) => {
    const lab = (hex: string) => {
      const [r, g, b] = light(hex)
      const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089].map(Math.cbrt) as [number, number, number]
      return [116 * y, 500 * (x - y), 200 * (y - z)]
    }
    const [a, b] = [lab(one), lab(other)]
    return Math.hypot(...a.map((v, i) => v - b[i]!))
  }

  it('are a line under what they are the colours of, with no two dots alike', () => {
    for (const [what, colours] of Object.entries(DOTS)) {
      expect(KINDS).toContain(what)
      for (const value of CHOICES[colours]) expect(value === 'same' || value === 'own' || value in (colours === 'cloth' ? CLOTHS : DYES), value).toBe(true)
    }
    for (const dots of [Object.values(DYES).map(({ dot }) => dot), Object.values(CLOTHS)]) {
      dots.forEach((dot, i) => dots.slice(i + 1).forEach((other) => expect(apart(dot, other), `${dot} and ${other}`).toBeGreaterThan(9)))
    }
  })

  it('of skin go from the lightest country to the darkest, about that of the person', () => {
    expect(toneOf('own')).toEqual([1, 1, 1])
    const skins = CHOICES.tone.slice(1).map(toneOf)
    for (const c of [0, 1, 2] as const) {
      const by = skins.map((skin) => skin[c])
      expect(by).toEqual(by.toSorted((a, b) => b - a))
      expect(by[0]).toBeGreaterThan(1.2)
      expect(by.at(-1)).toBeLessThan(0.4)
    }
  })
})

const read = <File extends Tables<never>>(name: string) => {
  const bytes = gunzipSync(asset(name))
  return readTables<File>(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
}

/** Where the corners of a piece are, in centimetres. */
const cm = (file: WearFile, i: number) => {
  const at = file.part(`${i}Position`)
  return Array.from({ length: at.length / 3 }, (_, k) => file.low.map((low, c) => low + (at[k * 3 + c]! / 65535) * file.span) as Vec)
}
const armsFile = read<WearFile>('wear/arms.bin.gz')
const arms = cm(armsFile, 0)

describe.each(CHOICES.clothes)('what is worn: %s', (name) => {
  const file = read<WearFile>(`wear/${name}.bin.gz`)

  it('has every corner it points to, from the floor to the collar', () => {
    let [low, high] = [Infinity, -Infinity]
    file.parts.forEach((_, i) => {
      const at = file.part(`${i}Position`)
      const index = file.part(`${i}Index`)
      expect(index.length % 3).toBe(0)
      expect(index.reduce((most, k) => Math.max(most, k))).toBe(at.length / 3 - 1)
      expect(file.part(`${i}Uv`).length / 2).toBe(at.length / 3)
      for (let k = 1; k < at.length; k += 3) {
        const y = file.low[1] + (at[k]! / 65535) * file.span
        low = Math.min(low, y)
        high = Math.max(high, y)
      }
    })
    expect(low).toBeGreaterThan(-166)
    expect(low).toBeLessThan(-158)
    // Up to the neck, and a collar no higher than the hair behind it.
    expect(high).toBeGreaterThan(-16)
    expect(high).toBeLessThan(-4.5)
  })

  it('has its pictures and no hands of its own, and is light', () => {
    file.parts.forEach((piece, i) => piece.name === 'skin' && expect(Math.min(...cm(file, i).map(([, y]) => y))).toBeGreaterThan(-45))
    const pictures = [...new Set(file.parts.flatMap(({ map, normal }) => [map, normal].filter((it) => it !== undefined)))]
    for (const picture of pictures) expect(existsSync(resolve(process.cwd(), 'src/assets/men/wear', picture)), picture).toBe(true)
    const weight = [`${name}.bin.gz`, 'skin.webp', ...pictures].reduce((sum, it) => sum + asset(`wear/${it}`).length, 0)
    expect(weight).toBeLessThan(760_000)
  })

  it('has sleeves with an arm in each, that ends in a hand below them', () => {
    const [c, x, z] = file.cuff!
    for (const side of [1, -1]) {
      const above = arms.filter((p) => p[0] * side > 0).map((p) => p[1] - c - x * Math.abs(p[0]) - z * p[2])
      expect(Math.min(...above)).toBeLessThan(-11)
      expect(Math.max(...above)).toBeGreaterThan(9)
    }
    // And they reach down to where the arm is bare, on both sides.
    const cloth = file.parts.flatMap((piece, i) => {
      const along = file.part(`${i}Arm`)
      return piece.name === 'skin' ? [] : cm(file, i).filter((_, k) => along[k]! / 21845 > 0.9)
    })
    for (const side of [1, -1]) expect(Math.abs(Math.min(...cloth.filter((p) => p[0] * side > 0).map((p) => p[1] - x * Math.abs(p[0]) - z * p[2])) - c)).toBeLessThan(5)
  })

  it('has a back like a back: the shoulder blades as far out as the seat, and neither the spine nor its small caved in', () => {
    const cloth = file.parts.flatMap((piece, i) => {
      const along = file.part(`${i}Arm`)
      return piece.name === 'skin' ? [] : cm(file, i).filter((_, k) => along[k]! / 21845 < 0.3)
    })
    const far = (x: number, y: number) => cloth.reduce((least, p) => (Math.abs(p[0] - x) < 1.5 && Math.abs(p[1] - y) < 2 ? Math.min(least, p[2]) : least), 0)
    const beside = (y: number) => (far(8, y) + far(-8, y)) / 2
    const [blades, small, seat] = [beside(-28), beside(-51), beside(-68)]
    expect(blades - seat).toBeLessThan(1.5)
    expect(small - (blades + seat) / 2).toBeLessThan(3.5)
    for (const y of [-20, -24, -28, -32]) expect(far(0, y) - beside(y)).toBeLessThan(1.6)
  })

  it('has its shoulders where people of 175 cm have theirs, and both alike', () => {
    // How high the cloth is over the tip of a shoulder. Bare it is 143.4 cm from the floor (ANSUR II), which is at -159.5.
    const over = (x: number) => {
      let top = -Infinity
      file.parts.forEach((piece, i) => {
        if (piece.name === 'skin') return
        const [at, index] = [cm(file, i), file.part(`${i}Index`)]
        for (let k = 0; k < index.length; k++) {
          const [a, b] = [at[index[k]!]!, at[index[k % 3 === 2 ? k - 2 : k + 1]!]!]
          if ((a[0] - x) * (b[0] - x) < 0) top = Math.max(top, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]))
        }
      })
      return top
    }
    const [left, right] = [over(20.3), over(-20.3)]
    for (const height of [left, right]) {
      expect(height).toBeGreaterThan(-16.1)
      expect(height).toBeLessThan(-12.5)
    }
    expect(Math.abs(left - right)).toBeLessThan(1.3)
  })
})

describe('the arms', () => {
  it('are two, each whole from inside a short sleeve to the fingertips', () => {
    expect(armsFile.parts.map(({ name }) => name)).toEqual(['skin'])
    const index = armsFile.part('0Index')
    expect(new Set(index).size).toBe(arms.length)
    for (let k = 0; k < index.length; k += 3) expect(new Set([0, 1, 2].map((c) => Math.sign(arms[index[k + c]!]![0]))).size).toBe(1)
    for (const side of [1, -1]) {
      const [low, high] = [Math.min, Math.max].map((most) => most(...arms.filter((p) => p[0] * side > 0).map((p) => p[1])))
      expect(high! - low!).toBeGreaterThan(60)
      expect(low).toBeGreaterThan(-100)
    }
  })

  it('have their elbows and wrists as high as people of 175 cm', () => {
    // 33.4 cm below the tip of the shoulder, and 84.2 from the floor (ANSUR II).
    for (const k of [0, 4]) {
      expect(Math.abs(ARMS.armAt.value[k + 2]!.y + 49.5)).toBeLessThan(1.5)
      expect(Math.abs(ARMS.armAt.value[k + 3]!.y + 75.3)).toBeLessThan(1.5)
    }
  })

  it('come after everything else, and are light for that', () => {
    expect(['arms.bin.gz', 'arms.webp', 'arms-n.webp'].reduce((sum, it) => sum + asset(`wear/${it}`).length, 0)).toBeLessThan(300_000)
  })
})

describe('the file it lives by', () => {
  const head = readHead(gunzipSync(asset('head.bin.gz')).buffer.slice(0) as ArrayBuffer)
  const life = read<Tables<string> & { step: number }>('faces.bin.gz')
  const at = head.part('headPosition')
  const rest = (i: number) => [0, 1, 2].map((c) => head.low[c]! + (at[i * 3 + c]! / 65535) * head.span)
  const moved = (i: number, name: string) => {
    const by = new Int16Array(life.part(name).buffer)
    return rest(i).map((v, c) => v + by[i * 4 + c]! * life.step)
  }

  it('has every face there is to choose, for the skin and for the mouth', () => {
    const [corners, inside] = [at.length / 3, life.part('mouth').length / 3]
    expect(new Set(life.part('mouthIndex')).size).toBe(inside)
    for (const face of CHOICES.face.slice(1)) {
      expect(life.part(face).length / 4, face).toBe(corners)
      expect(life.part(`in_${face}`).length / 4, face).toBe(inside)
      expect(new Int16Array(life.part(face).buffer).some((v) => v !== 0), face).toBe(true)
    }
  })

  it('shuts the eyes: the lids meet, and stay on the ball', () => {
    const lids = life.part('lids')
    let from = 0
    for (const { center, upper, lower } of head.eyes) {
      const blink = center[0] > 0 ? 'eyeBlink_L' : 'eyeBlink_R'
      const [top, bottom] = [upper, lower].map((lid) => Array.from(lids.slice(from, (from += lid.length)), (i) => moved(i, blink))) as [number[][], number[][]]
      for (const p of top.slice(4, -4)) {
        expect(Math.hypot(...p.map((v, c) => v - center[c]!))).toBeGreaterThan(1.5)
        const under = bottom.reduce((a, b) => (Math.abs(a[0]! - p[0]!) < Math.abs(b[0]! - p[0]!) ? a : b))
        expect(p[1]! - under[1]!).toBeLessThan(0.1)
      }
    }
  })

  it('knows the wall behind the lips, to take it away when they open', () => {
    const wall = life.part('wall')
    const index = head.part('headIndex')
    expect(wall.length).toBeGreaterThan(20)
    for (const t of wall) for (let k = 0; k < 3; k++) expect(Math.hypot(rest(index[t * 3 + k]!)[1]! + 3.6, rest(index[t * 3 + k]!)[2]! - 10.5)).toBeLessThan(2.5)
  })
})
