/**
 * Takes the pictures that stand in for a scene until it is ready, out of the
 * built site itself: one to an era of the long walk, and one of the portrait at
 * /men, each for a wide window and for a phone. And the pictures on that page's
 * buttons: the portrait with each haircut, each hat and so on.
 *
 *   npm run build && npm run stills          (or: npm run stills -- walk | men | choices | choices:mask)
 *
 * Writes src/assets/walk/<era>-<wide|tall>.webp, src/assets/men/still-<wide|tall>.webp
 * and src/assets/men/choice/<what>.webp. Run it again whenever what an era looks like
 * at its point of the walk (`STILL_AT` in src/lib/evolution.ts), the portrait, or what it
 * can wear has changed. It needs a real graphics card, so it is not part of the build: the
 * pictures are committed.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, statSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { runnerImport } from 'vite'

const PORT = 4397
const SITE = `http://127.0.0.1:${PORT}`
const WALK = 'src/assets/walk'
const MEN = 'src/assets/men'
/** The two shapes, in CSS pixels, and how many of the picture's own go to one. */
const FRAMES = { wide: { width: 1440, height: 810, scale: 1 }, tall: { width: 390, height: 844, scale: 1.7 } }
/** The portrait's: from the head's crown to the jumper's fading, and both shoulders. The .men-still rule in styles/components.css knows the tall one's. */
const MEN_FRAMES = { wide: { width: 1300, height: 1000, scale: 1.2 }, tall: { width: 640, height: 760, scale: 1.7 } }

async function open(browser, { width, height, scale }, path, ready, only, more = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, bypassCSP: true, ...more })
  // The best it can be drawn, whatever this machine would be given.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 })
    Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 })
    sessionStorage.setItem('dh.intro.seen', '1')
  })
  await page.route(/api\.github\.com|jogruber/, (route) => route.abort())
  await page.goto(SITE + path)
  // The picture and nothing over it.
  await page.addStyleTag({ content: `body *{visibility:hidden!important}${only},${only} *{visibility:visible!important}` })
  await page.waitForFunction((at) => document.querySelector(at), ready, { timeout: 60_000 })
  return page
}

/** Lays pictures side by side, each as large as `tile` says or as it is, and writes them down; on paper, if there is any. */
async function write(page, file, quality, shots, tile) {
  const webp = await page.evaluate(async ({ shots, quality, tile }) => {
    const bitmaps = await Promise.all(shots.map(async (png) => createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob())))
    const { width, height } = tile ?? bitmaps[0]
    const canvas = new OffscreenCanvas(width * bitmaps.length, height)
    const context = canvas.getContext('2d', { alpha: !tile })
    context.imageSmoothingQuality = 'high'
    bitmaps.forEach((bitmap, i) => {
      if (tile) {
        // Light enough for black hair to be seen before it, and dark enough for a white cap. The same in both themes, for what can be seen through costs half as much again.
        const paper = context.createRadialGradient((i + 0.5) * width, 0.35 * height, 0, (i + 0.5) * width, 0.35 * height, 0.8 * height)
        paper.addColorStop(0, '#a6a9b1')
        paper.addColorStop(1, '#5c5f67')
        context.fillStyle = paper
        context.fillRect(i * width, 0, width, height)
      }
      context.drawImage(bitmap, i * width, 0, width, height)
    })
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality })).arrayBuffer())
    let text = ''
    for (const byte of bytes) text += String.fromCharCode(byte)
    return btoa(text)
  }, { shots: shots.map((shot) => shot.toString('base64')), quality, tile })
  writeFileSync(file, Buffer.from(webp, 'base64'))
  console.log(file, statSync(file).size)
}

const keep = async (page, file, quality, omitBackground = false) => write(page, file, quality, [await page.screenshot({ scale: 'device', omitBackground })])

async function walk(browser) {
  // Where on the walk each is taken, and where that is on the page.
  const { module: walk } = await runnerImport('./src/lib/evolution.ts')
  mkdirSync(WALK, { recursive: true })
  await Promise.all(Object.entries(FRAMES).map(async ([shape, frame]) => {
    const page = await open(browser, frame, '/?lang=en&theme=dark', '.evolution-scene[data-ready]', '.evolution-scene')
    for (const [era, at] of Object.entries(walk.STILL_AT)) {
      await page.evaluate((s) => {
        const el = document.getElementById('evolution')
        scrollTo({ top: el.offsetTop + s * (el.offsetHeight - innerHeight), behavior: 'instant' })
      }, walk.walkScrollFor(at, 0, 2, 1))
      await page.waitForTimeout(5000)
      await keep(page, `${WALK}/${era}-${shape}.webp`, 0.74)
    }
  }))
}

/** From straight ahead, as it is before it turns, and with nothing behind it: the page has a background for each theme. */
async function men(browser) {
  await Promise.all(Object.entries(MEN_FRAMES).map(async ([shape, frame]) => {
    const page = await open(browser, frame, '/men?lang=en', '.men-stage[data-ready=true]', '.men-stage', { reducedMotion: 'reduce' })
    await page.addStyleTag({ content: 'html,body{background:none!important}' })
    // With pictures open under it a tall one is seen from farther off, and there is more of it for windows that are nearly square.
    await page.evaluate(() => document.querySelector('.men-wardrobe[data-much=kinds] .men-kinds button')?.click())
    await page.waitForTimeout(2500)
    await keep(page, `${MEN}/still-${shape}.webp`, 0.8, true)
  }))
}

/** The picture on a button, in its own pixels. */
const TILE = { width: 160, height: 200 }
/** From farther off, for from near it goes out of the window. */
const LONG = { across: 32, up: 34.5, from: 'waist' }
/**
 * What of the person is in the picture for each kind of thing, and for some of the things: so many centimetres across,
 * their middle so far aside and up from the window's. For a whole kind the camera is turned so many degrees round to
 * their left, where the lamp is and the hair is parted. The lowest quarter is under the name, and nearly half where that
 * takes two lines.
 */
const SHOWN = {
  'view.near': { across: 28.5, up: -2.1 },
  'view.waist': { across: 84, up: 3.5, from: 'waist' },
  'view.whole': { across: 192, up: -27, from: 'far' },
  'view.far': { across: 400, from: 'far' },
  face: { across: 22, up: -6.2 },
  hair: { across: 25, up: 2.5, turn: 32 },
  ...Object.fromEntries(['mullet', 'long', 'wavy', 'half', 'tail', 'dreads'].map((cut) => [`hair.${cut}`, LONG])),
  'hair.half': { ...LONG, up: 36.5 },
  ...Object.fromEntries(['afro', 'hightop', 'mohawk'].map((cut) => [`hair.${cut}`, { across: 28, up: 42, from: 'waist' }])),
  beard: { across: 20, up: -7, turn: 16 },
  ...Object.fromEntries(['ducktail', 'garibaldi', 'natural'].map((beard) => [`beard.${beard}`, { across: 25, up: 29.5, from: 'waist' }])),
  tone: { across: 23, up: -1 },
  headwear: { across: 31.5, up: 0.25, turn: 24 },
  glasses: { across: 22, up: 0.5, aside: -1.4, turn: 18 },
  'headwear.cowboy': { across: 38, up: 36, aside: -1, from: 'waist' },
  mask: { across: 24, up: -1.8, aside: -1, turn: 28 },
  clothes: { across: 82, up: 39, turn: 20, from: 'whole' },
  extra: { across: 38, up: 26, turn: 24, from: 'waist' },
  'extra.buds': { across: 24, up: 37, turn: 24, from: 'waist' },
}
/** How far off each view is in a wide window, by `framesFor` in MenScene.tsx. */
const OFF = { near: 58, waist: 175, whole: 300, far: 1000 }

/** The portrait with everything it can be given, one after another, each thing on a page of its own. */
async function choices(browser, only) {
  const { module: choice } = await runnerImport('./src/lib/men.ts')
  mkdirSync(`${MEN}/choice`, { recursive: true })
  const [width, height] = [1250, 1000]
  const take = async (what) => {
    const page = await open(browser, { width, height, scale: 1.5 }, '/men?lang=en', '.men-stage[data-ready=true]', '.men-stage', { reducedMotion: 'reduce' })
    await page.addStyleTag({ content: 'html,body{background:none!important}' })
    const press = async (what, value) => {
      await page.evaluate(([at, what, value]) => {
        document.querySelectorAll('.men-kinds button')[at].click()
        requestAnimationFrame(() => document.querySelector(`.men-choices input[name=${what}][value=${value}]`).click())
      }, [choice.KINDS.indexOf(what), what, value])
      await page.waitForTimeout(900)
      await page.waitForFunction(() => document.querySelector('.men-choices').getAttribute('aria-busy') === 'false')
    }
    await page.waitForTimeout(2000)
    const turn = SHOWN[what]?.turn
    if (turn) {
      // As far as OrbitControls turns by hand, at the speed MenScene.tsx gives it.
      await page.mouse.move(width / 2, height / 2)
      await page.mouse.down()
      await page.mouse.move(width / 2 - ((turn / 360) * height) / 0.55, height / 2, { steps: 5 })
      await page.mouse.up()
    }
    const shots = []
    for (const value of choice.CHOICES[what]) {
      const { across, up = 0, aside = 0, from = 'near' } = SHOWN[`${what}.${value}`] ?? SHOWN[what]
      if (what !== 'view') await press(what, value)
      await press('view', from)
      await page.waitForTimeout(700)
      const cm = height / (2 * Math.tan((19 * Math.PI) / 180) * OFF[from])
      const [wide, high] = [across * cm, (across * cm * TILE.height) / TILE.width]
      const clip = { x: width / 2 + aside * cm - wide / 2, y: height / 2 - up * cm - high / 2, width: wide, height: high }
      // What is over the window's edge would be left out without a word, and the rest stretched.
      if (clip.x < 0 || clip.y < 0 || clip.x + wide > width || clip.y + high > height) throw new Error(`${what} ${value}: ${JSON.stringify(clip)} is not all in the window`)
      shots.push(await page.screenshot({ clip, omitBackground: true }))
    }
    await write(page, `${MEN}/choice/${what}.webp`, 0.75, shots, TILE)
    await page.close()
  }
  // Two at a time: each of these pages has the whole portrait in it.
  const due = choice.KINDS.filter((what) => !only || only === what)
  await Promise.all([0, 1].map(async () => {
    while (due.length) await take(due.shift())
  }))
}

const jobs = { walk, men, choices }
const asked = process.argv.slice(2)
const server = spawn(process.execPath, ['tests/e2e/serve.mjs', String(PORT)], { stdio: 'ignore' })
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  for (const [name, only] of (asked.length ? asked : Object.keys(jobs)).map((job) => job.split(':'))) await jobs[name](browser, only)
} finally {
  await browser.close()
  server.kill()
}
