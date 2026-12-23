/**
 * Takes the pictures the long walk shows until its scene is ready: one to an
 * era, for a wide window and for a phone, out of the built site itself.
 *
 *   npm run build && npm run stills
 *
 * Writes src/assets/walk/<era>-<wide|tall>.webp. Run it again whenever what an
 * era looks like at its point of the walk (`STILL_AT` in src/lib/evolution.ts)
 * has changed. It needs a real graphics card, so it is not part of the build:
 * the pictures are committed.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, statSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { runnerImport } from 'vite'

const PORT = 4397
const OUT = 'src/assets/walk'
/** The two shapes, in CSS pixels, and how many of the picture's own go to one. */
const FRAMES = { wide: { width: 1440, height: 810, scale: 1 }, tall: { width: 390, height: 844, scale: 1.7 } }
const QUALITY = 0.74

// Where on the walk each is taken, and where that is on the page.
const { module: walk } = await runnerImport('./src/lib/evolution.ts')

mkdirSync(OUT, { recursive: true })
const server = spawn(process.execPath, ['tests/e2e/serve.mjs', String(PORT)], { stdio: 'ignore' })
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
try {
  await Promise.all(Object.entries(FRAMES).map(async ([shape, { width, height, scale }]) => {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, bypassCSP: true })
    // The best the walk can be drawn, whatever this machine would be given.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 })
      Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 })
      sessionStorage.setItem('dh.intro.seen', '1')
    })
    await page.route(/api\.github\.com|jogruber/, (route) => route.abort())
    await page.goto(`http://127.0.0.1:${PORT}/?lang=en&theme=dark`)
    // The picture and nothing over it.
    await page.addStyleTag({ content: 'body *{visibility:hidden!important}.evolution-scene,.evolution-scene *{visibility:visible!important}' })
    await page.waitForFunction(() => document.querySelector('.evolution-scene[data-ready]'), null, { timeout: 60_000 })
    for (const [era, at] of Object.entries(walk.STILL_AT)) {
      const go = (share) => page.evaluate((s) => {
        const el = document.getElementById('evolution')
        scrollTo({ top: el.offsetTop + s * (el.offsetHeight - innerHeight), behavior: 'instant' })
      }, share)
      await go(walk.walkScrollFor(at, 0, 2, 1))
      await page.waitForTimeout(5000)
      const png = (await page.screenshot({ scale: 'device' })).toString('base64')
      const webp = await page.evaluate(async ({ png, quality }) => {
        const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob())
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
        canvas.getContext('2d').drawImage(bitmap, 0, 0)
        const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality })).arrayBuffer())
        let text = ''
        for (const byte of bytes) text += String.fromCharCode(byte)
        return btoa(text)
      }, { png, quality: QUALITY })
      const file = `${OUT}/${era}-${shape}.webp`
      writeFileSync(file, Buffer.from(webp, 'base64'))
      console.log(file, statSync(file).size)
    }
  }))
} finally {
  await browser.close()
  server.kill()
}
