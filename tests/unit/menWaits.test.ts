// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { act, renderHook } from '@testing-library/react'
import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Barber, type Answered, type Asked, type Skin } from '@/components/three/menBarber'
import { readHead, tufts, type Figure } from '@/components/three/menFigure'
import { hire } from '@/components/three/menHire'
import { keepDressed } from '@/components/three/menWear'
import { chooseMen, menChoice, onMenDeed, resetMen, setMenTouched, useAsTheyAre, wasUndone } from '@/lib/men'

/** What /men does when something does not come: it is tried again once and not for ever, and nobody waits for good. */

const unzipped = gunzipSync(readFileSync(resolve(process.cwd(), 'src/assets/men/head.bin.gz')))
const file = readHead(unzipped.buffer.slice(unzipped.byteOffset, unzipped.byteOffset + unzipped.byteLength) as ArrayBuffer)
const cm = (table: Uint16Array) => Float32Array.from(table, (v, i) => file.low[i % 3]! + (v / 65535) * file.span)
const skin: Skin = { rest: cm(file.part('headPosition')), index: file.part('headIndex'), own: cm(tufts(file, 'hair')) }

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('an outfit that does not come', () => {
  const settle = () => new Promise((next) => setTimeout(next, 20))
  let stop = () => {}
  afterEach(() => {
    stop()
    chooseMen({ clothes: 'jumper', hair: 'own' })
  })

  it('is asked for once, and again with whatever is chosen next', async () => {
    const asked = vi.fn().mockRejectedValue(new Error('no net'))
    vi.stubGlobal('fetch', asked)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const figure = { root: new THREE.Group(), bust: new THREE.Group() } as unknown as Figure
    stop = keepDressed(figure, { anisotropy: 1, small: true, compile: async () => {}, cover: () => {} }, () => {})
    await settle()
    const once = asked.mock.calls.length
    expect(once).toBeGreaterThan(0)
    await settle()
    expect(asked).toHaveBeenCalledTimes(once)
    chooseMen({ hair: 'crew' })
    await settle()
    expect(asked).toHaveBeenCalledTimes(once * 2)
    // And what stood in for it is still there.
    expect(figure.bust.visible).toBe(true)
  })
})

describe('the arms, that come after what is worn', () => {
  const settle = () => new Promise((next) => setTimeout(next, 150))
  let stop = () => {}
  afterEach(() => {
    stop()
    chooseMen({ clothes: 'jumper' })
  })

  /** Every file from here, but the arms not before they are let go. */
  const dress = (clothes: 'tshirt' | 'suit') => {
    let send: (net: boolean) => void = () => {}
    const held = new Promise<boolean>((done) => (send = done))
    vi.stubGlobal('createImageBitmap', async () => ({ close: () => {}, width: 1, height: 1 }))
    vi.stubGlobal('fetch', async (url: string) => {
      const path = /assets\/men\/[^?]+/.exec(url)![0]
      if (path.endsWith('arms.bin.gz') && !(await held)) throw new Error('no net')
      return new Response(readFileSync(resolve(process.cwd(), 'src', path)))
    })
    chooseMen({ clothes })
    const figure = { root: new THREE.Group(), bust: new THREE.Group() } as unknown as Figure
    stop = keepDressed(figure, { anisotropy: 1, small: true, compile: async () => {}, cover: () => {} }, () => {})
    return { figure, send }
  }

  it('are not waited for by long sleeves, and go no farther into them than is seen', async () => {
    const { figure, send } = dress('suit')
    await vi.waitFor(() => expect(figure.root.children).toHaveLength(1), 4000)
    expect(figure.bust.visible).toBe(false)
    send(true)
    await vi.waitFor(() => expect(figure.root.children).toHaveLength(2), 4000)
    const { geometry } = figure.root.children[1]!.children[0] as THREE.Mesh
    const long = geometry.drawRange.count
    chooseMen({ clothes: 'tshirt' })
    await vi.waitFor(() => expect(geometry.drawRange.count).toBeGreaterThan(long * 1.2), 4000)
    expect(geometry.drawRange.count).toBeLessThanOrEqual(geometry.index!.count)
    chooseMen({ clothes: 'suit' })
    await vi.waitFor(() => expect(geometry.drawRange.count).toBe(long), 4000)
  })

  it('are waited for by short ones, which are not put on without them', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { figure, send } = dress('tshirt')
    await settle()
    expect(figure.root.children).toHaveLength(0)
    send(false)
    await settle()
    expect(figure.root.children).toHaveLength(0)
    expect(figure.bust.visible).toBe(true)
  })
})

describe('the barber', () => {
  /** A thread that does with what it is sent whatever the test says. */
  const thread = (answer: (asked: Asked, reply: (data: Answered) => void) => void) => {
    const ended = vi.fn()
    vi.stubGlobal(
      'Worker',
      class {
        onmessage: ((event: { data: Answered }) => void) | null = null
        postMessage = (asked: Asked) => answer(asked, (data) => queueMicrotask(() => this.onmessage?.({ data })))
        terminate = ended
      },
    )
    return ended
  }
  const looks = new Barber(skin).looks()

  it('does the work here where he can have no thread', async () => {
    vi.stubGlobal('Worker', undefined)
    expect(await hire(Promise.resolve(skin)).looks()).toEqual(looks)
  })

  it('does here what goes wrong there, and says so', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {})
    thread((asked, reply) => 'call' in asked && reply({ id: asked.id, error: 'dropped the scissors' }))
    expect(await hire(Promise.resolve(skin)).looks()).toEqual(looks)
    expect(said).toHaveBeenCalledWith('dropped the scissors')
  })

  it('is not waited for longer than a slow phone takes', async () => {
    vi.useFakeTimers()
    const ended = thread(() => {})
    let made: unknown
    void hire(Promise.resolve(skin)).looks().then((it) => (made = it))
    await vi.advanceTimersByTimeAsync(9_000)
    expect(ended).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(7_000)
    expect(ended).toHaveBeenCalledOnce()
    vi.useRealTimers()
    await vi.waitFor(() => expect(made).toEqual(looks))
  })

  it('owns to it when neither can', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    thread((asked, reply) => 'call' in asked && reply({ id: asked.id, error: 'no' }))
    await expect(hire(Promise.resolve({ ...skin, own: null as never })).looks()).rejects.toThrow()
  })

  it('begins nothing once he is sent away', async () => {
    const ended = thread(() => {})
    const barber = hire(Promise.resolve(skin))
    const done = vi.fn()
    void barber.looks().then(done, done)
    barber.dismiss()
    expect(ended).toHaveBeenCalledOnce()
    await new Promise((next) => setTimeout(next, 50))
    expect(done).not.toHaveBeenCalled()
  })
})

describe('undoing what was chosen', () => {
  beforeEach(() => chooseMen(Object.fromEntries(Object.keys(menChoice()).map((what) => [what, FIRST[what as keyof typeof FIRST]]))))
  const FIRST = { ...menChoice() }

  it('does not count where the person is looked at from, nor the colour of a beard that is not there', () => {
    const { result: same } = renderHook(useAsTheyAre)
    act(() => chooseMen({ view: 'far', beard: 'full', tint: 'blond' }))
    expect(same.current).toBe(false)
    act(() => chooseMen({ beard: 'none' }))
    expect(same.current).toBe(true)
    // What a hand has done counts, though nothing was chosen.
    act(() => setMenTouched(true))
    expect(same.current).toBe(false)
    act(() => setMenTouched(false))
    expect(same.current).toBe(true)
  })

  it('brings it back when it is pressed again', () => {
    chooseMen({ hair: 'afro', dye: 'blue', view: 'waist' })
    const was = menChoice()
    resetMen()
    expect(menChoice()).toEqual({ ...FIRST, view: 'waist' })
    expect(wasUndone()).toBe(true)
    resetMen()
    expect(menChoice()).toEqual(was)
    expect(wasUndone()).toBe(false)
  })

  it('does not forget it when only what hands did is undone after it', () => {
    // As the scene does: whatever hands left is put right.
    const deaf = onMenDeed(() => (setMenTouched(false), true))
    chooseMen({ beard: 'full' })
    resetMen()
    setMenTouched(true)
    resetMen()
    expect(menChoice().beard).toBe('none')
    expect(wasUndone()).toBe(true)
    resetMen()
    expect(menChoice().beard).toBe('full')
    deaf()
  })
})
