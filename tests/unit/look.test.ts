// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { site } from '@/config/site'
import men, { VOICE, config, dressed } from '../../netlify/edge-functions/men'

const read = (file: string) => readFileSync(resolve(process.cwd(), file), 'utf8')
/** As it is built: with names that change with what is in the files. */
const built = read('men.html').replace(/\/src\/assets\/men\/([\w-]+)(\.[\w.]+)/g, '/assets/$1-Ab_1-x$2')
const LOOK = { version: '0123456789ab', up: 19.6, chin: 15.5, choice: { hair: 'quiff', glasses: 'aviator', face: 'smile', hair2: 'x', beard: 'of moss' }, hands: { glasses: [0, 0, 0, 1], headwear: [1, 1, 1, 1], raised: true }, hair: true }

describe('the page as Netlify hands it out', () => {
  const [first, last] = dressed(built)

  it('begins before the look is known, but not with what is large', () => {
    expect(first).toContain('<title>')
    expect(first).not.toContain('preload')
    expect(first).not.toContain('</head>')
  })

  it('is the one that was built when nothing is kept, or something else is', () => {
    const lines = (html: string) => html.split(/\n|(?=<\/head>)/).map((line) => line.trim()).filter(Boolean).sort()
    for (const look of [null, 7, {}, { ...LOOK, version: '../../0123' }, { ...LOOK, up: '1}' }, { ...LOOK, chin: 900 }]) expect(lines(first + last(look))).toEqual(lines(built))
  })

  it('opens with a picture of what is kept, laid where the scene will draw it, and says what that is', () => {
    const html = first + last(LOOK)
    expect(html.match(/\/look\/0123456789ab\/(wide|tall)\.webp/g)).toHaveLength(4)
    expect(html).not.toContain('/assets/still-')
    expect(html).toContain('<style>:root{--up:19.6;--chin:15.5}</style>')
    // The picture before what is large.
    expect(html.indexOf('as="image"')).toBeLessThan(html.indexOf('as="fetch"'))
  })

  it('cannot be ended by what is kept, nor have anything run', () => {
    const look = { ...LOOK, choice: { hair: '</script><script>alert(1)</script>$&' } }
    const page = new DOMParser().parseFromString(first + last(look), 'text/html')
    expect(JSON.parse(page.getElementById('look')!.textContent!)).toEqual(look)
    expect(page.querySelectorAll('script')).toHaveLength(new DOMParser().parseFromString(built, 'text/html').querySelectorAll('script').length + 1)
  })
})

describe('whoever answers for /men', () => {
  afterEach(() => void vi.unstubAllGlobals())
  const page = (status = 200) => new Response(built, { status, headers: { etag: '"x"', 'content-security-policy': "default-src 'self'" } })
  const answer = async (look: () => Promise<Response>, status = 200) => {
    vi.stubGlobal('fetch', vi.fn(look))
    return men(new Request('https://torexdev.uz/men'), { next: () => Promise.resolve(page(status)) })
  }

  it('asks where the look is kept, and is asked for this page alone', async () => {
    const it = await answer(() => Promise.resolve(Response.json(LOOK)))
    expect(await it.text()).toContain('/look/0123456789ab/tall.webp')
    expect(fetch).toHaveBeenCalledWith(`${site.voice}/look`, expect.anything())
    expect(VOICE).toBe(site.voice)
    // One look has the length and the name of another's page.
    expect([it.headers.get('etag'), it.headers.get('content-security-policy')]).toEqual([null, "default-src 'self'"])
    expect(config.path.every((path) => /^\/men(\/|\.html)?$/.test(path))).toBe(true)
  })

  it('gives the page as it was built when nobody answers, and what is no page as it is', async () => {
    for (const look of [() => Promise.reject(new Error('away')), () => Promise.resolve(new Response(null, { status: 204 })), () => Promise.resolve(new Response('<h1>502</h1>')), () => Promise.resolve(new Response('{}', { status: 500 }))])
      expect((await (await answer(look)).text()).match(/\/assets\/still-/g)).toHaveLength(4)
    expect((await answer(() => Promise.resolve(Response.json(LOOK)), 404)).headers.get('etag')).toBe('"x"')
  })
})

describe('a look that is kept', () => {
  beforeEach(() => {
    vi.resetModules()
    document.body.innerHTML = ''
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
  const opened = async (look: unknown) => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(Uint8Array.of(1, 2, 3)))))
    document.body.innerHTML = '<script type="application/json" id="look"></script>'
    document.getElementById('look')!.textContent = typeof look === 'string' ? look : JSON.stringify(look)
    const [all, men] = [await import('@/lib/look'), await import('@/lib/men')]
    all.wearLook(document)
    return { ...all, ...men }
  }

  it('is what the page opens with, but for what the site knows nothing of', async () => {
    const { menChoice, keptLook, dressedFirst } = await opened(LOOK)
    expect(menChoice()).toMatchObject({ hair: 'quiff', glasses: 'aviator', face: 'smile', beard: 'none', view: 'near' })
    expect(menChoice()).not.toHaveProperty('hair2')
    expect(keptLook()!.hands).toEqual({ glasses: [0, 0, 0, 1], headwear: undefined, raised: true })
    expect(await keptLook()!.hair).toEqual(Uint8Array.of(1, 2, 3))
    // An arm that is up is in a sleeve.
    expect(dressedFirst()).toBe(true)
  })

  it('is what undoing goes back to, and visitors change it for themselves', async () => {
    const { chooseMen, menChoice, resetMen, wasUndone } = await opened(LOOK)
    chooseMen({ hair: 'afro', view: 'whole' })
    resetMen()
    expect(menChoice()).toMatchObject({ hair: 'quiff', view: 'whole' })
    expect(wasUndone()).toBe(true)
    resetMen()
    expect(menChoice().hair).toBe('afro')
  })

  it('is as it was built when it cannot be read', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const look of ['{', 'null', '{"version":"0123456789ab"}']) {
      const { keptLook, menChoice } = await opened(look)
      expect(keptLook()).toBe(null)
      expect(menChoice().hair).toBe('own')
      vi.resetModules()
    }
  })

  it('is kept with the password only, which is asked about before any picture is taken', async () => {
    const { chooseMen, keepLook, keptLook, menBase, onSitting } = await opened(LOOK)
    const stays = vi.fn()
    const sit = vi.fn(() => Promise.resolve({ hands: { raised: false }, hair: Uint8Array.of(9), up: 15.6, chin: 11, wide: new Blob(['w']), tall: new Blob(['t']), stays }))
    onSitting(sit)
    chooseMen({ hair: 'crew', view: 'far' })
    for (const [status, outcome] of [[403, 'wrong'], [429, 'late'], [501, 'off'], [500, 'away']] as const) {
      vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status }))
      expect(await keepLook('no')).toBe(outcome)
    }
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(fetch).mockRejectedValueOnce(new Error('away'))
    expect(await keepLook('no')).toBe('away')
    expect(sit).not.toHaveBeenCalled()
    expect(menBase().hair).toBe('quiff')

    vi.mocked(fetch).mockClear()
    expect(await keepLook('o‘zim')).toBe('kept')
    const [asked, sent] = vi.mocked(fetch).mock.calls.map(([, init]) => init!)
    // A header has no room for such letters.
    expect(asked).toMatchObject({ headers: { 'x-password': 'o%E2%80%98zim' }, body: undefined })
    const { look, ...files } = JSON.parse(sent!.body as string) as { look: { choice: object } }
    expect(files).toEqual({ hair: btoa('\t'), 'wide.webp': btoa('w'), 'tall.webp': btoa('t') })
    expect(look).toMatchObject({ up: 15.6, chin: 11, hands: { raised: false }, choice: { hair: 'crew' } })
    expect(look.choice).not.toHaveProperty('view')
    expect(stays).toHaveBeenCalledOnce()
    expect(menBase()).toMatchObject({ hair: 'crew', view: 'near' })
    expect(await keptLook()!.hair).toEqual(Uint8Array.of(9))
  })
})

describe('the server that keeps it', () => {
  it('takes pictures of the size they are taken in', () => {
    const [wide, tall] = ['wide', 'tall'].map((name) => {
      const there = new RegExp(`${name}: \\{ width: (\\d+), height: (\\d+) \\}`).exec(/const STILLS = .*/.exec(read('src/components/three/MenScene.tsx'))![0])!
      const here = new RegExp(`"${name}\\.webp": \\((\\d+), (\\d+)\\)`).exec(read('server/voice/app.py'))!
      return [there.slice(1), here.slice(1)]
    })
    expect(wide![0]).toEqual(wide![1])
    expect(tall![0]).toEqual(tall![1])
  })
})
