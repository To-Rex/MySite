// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { part, readHead } from '@/components/three/menFigure'
import { dictionaries } from '@/i18n/context'
import { I18nProvider } from '@/i18n/I18nProvider'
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
  })
})

describe('the file the portrait is read from', () => {
  const bytes = gunzipSync(asset('head.bin.gz'))
  const file = readHead(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

  it.each(['head', 'body'] as const)('has every corner of the %s it points to', (name) => {
    const vertices = part(file, `${name}Position`).length / 4
    expect(part(file, `${name}Normal`).length / 4).toBe(vertices)
    expect(part(file, `${name}Uv`).length / 2).toBe(vertices)
    const index = Array.from(part(file, `${name}Index`))
    expect(index.length % 3).toBe(0)
    expect(index.every((i) => i < vertices)).toBe(true)
  })

  it('has hair, brows and lashes, three points to each', () => {
    for (const [name, least] of [['hair', 15000], ['brows', 200], ['lashes', 150]] as const) {
      const points = part(file, name)
      expect(points.length % 9, name).toBe(0)
      expect(points.length / 9, name).toBeGreaterThan(least)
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

  it('carries nothing of the photographs but the skin', () => {
    // The originals knew where they were taken. A WebP keeps such things in chunks of these names.
    const skin = asset('skin.webp').toString('latin1')
    for (const chunk of ['EXIF', 'XMP ', 'GPS', 'Apple', 'iPhone']) {
      expect(skin.slice(0, 64).includes(chunk) || skin.includes(`${chunk}\0`), chunk).toBe(false)
    }
  })
})
