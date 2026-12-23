/**
 * Takes the pictures that stand in for a scene until it is ready, out of the
 * built site itself: one to an era of the long walk, and one of the portrait at
 * /men, each for a wide window and for a phone.
 *
 *   npm run build && npm run stills          (or: npm run stills -- walk | men)
 *
 * Writes src/assets/walk/<era>-<wide|tall>.webp and src/assets/men/still-<wide|tall>.webp.
 * Run it again whenever what an era looks like at its point of the walk
 * (`STILL_AT` in src/lib/evolution.ts), or the portrait, has changed. It needs a
 * real graphics card, so it is not part of the build: the pictures are committed.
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
/** The portrait's: from the head's crown to the jumper's fading, and both shoulders. */
const MEN_FRAMES = { wide: { width: 1300, height: 1000, scale: 1.2 }, tall: { width: 390, height: 844, scale: 2 } }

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

async function keep(page, file, quality, omitBackground = false) {
  const png = (await page.screenshot({ scale: 'device', omitBackground })).toString('base64')
  const webp = await page.evaluate(async ({ png, quality }) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob())
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    canvas.getContext('2d').drawImage(bitmap, 0, 0)
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality })).arrayBuffer())
    let text = ''
    for (const byte of bytes) text += String.fromCharCode(byte)
    return btoa(text)
  }, { png, quality })
  writeFileSync(file, Buffer.from(webp, 'base64'))
  console.log(file, statSync(file).size)
}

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
    await page.waitForTimeout(2500)
    await keep(page, `${MEN}/still-${shape}.webp`, 0.8, true)
  }))
}

const jobs = { walk, men }
const asked = process.argv.slice(2)
const server = spawn(process.execPath, ['tests/e2e/serve.mjs', String(PORT)], { stdio: 'ignore' })
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  for (const name of asked.length ? asked : Object.keys(jobs)) await jobs[name](browser)
} finally {
  await browser.close()
  server.kill()
}
