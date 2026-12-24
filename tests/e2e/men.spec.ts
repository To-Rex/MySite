import { expect, test, type Page } from '@playwright/test'
import { watch } from './site'

/** The portrait, at the address nothing links to. */

const stage = '.men-stage[data-ready=true]'

test('typing /men gets the portrait, under the production policy', async ({ page }) => {
  test.slow()
  const problems = watch(page)
  const response = await page.goto('/men?lang=en')
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('Dilshodjon Haydarov')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  expect(problems).toEqual([])
})

/** A part of the person on the window, told in centimetres from the middle of the head: `framesFor` in MenScene.tsx. */
const place = (page: Page, [left, top, right, bottom]: readonly [number, number, number, number]) => {
  const { width, height } = page.viewportSize()!
  const tall = height >= width
  const cm = Math.min(height / 39.94, tall ? Math.min(width / 28.7, Math.max(8.5, (height - 342) / 30.6)) : Infinity)
  const middle = tall ? 64 + 19.6 * cm : height / 2
  return { x: width / 2 + left * cm, y: middle - top * cm, width: (right - left) * cm, height: (top - bottom) * cm }
}

test('a picture of it stands in while it loads, and the page says how much has come', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(/\/assets\/head\.bin-/, async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/men?lang=en')
  const still = page.locator('.men-still img')
  await expect.poll(() => still.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
  const clip = place(page, [-10, 16, 10, -11])
  const before = await page.screenshot({ clip })
  const bar = page.getByRole('progressbar', { name: 'Loading the portrait' })
  // The skin has come and the head has not.
  await expect.poll(async () => Number(await bar.getAttribute('aria-valuenow'))).toBeGreaterThan(20)
  expect(Number(await bar.getAttribute('aria-valuenow'))).toBeLessThan(60)
  await expect(page.locator(stage)).toHaveCount(0)
  release()
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  await expect(bar).toHaveCount(0)
  await expect(page.locator('.men-still')).toHaveCSS('opacity', '0')
  // It stood where the scene draws the same thing: a head's breadth aside they are 40 apart.
  await expect(page.locator(stage)).toHaveCSS('opacity', '1')
  await expect.poll(async () => apart(page, before, await page.screenshot({ clip }))).toBeLessThan(12)
})

/** How far apart two pictures are, 0 to 255: two of the same still page differ by one or two, for the browser dithers. */
const apart = (page: Page, a: Buffer, b: Buffer) =>
  page.evaluate(
    async (both) => {
      const [first, second] = await Promise.all(
        both.map(async (data) => {
          const image = new Image()
          image.src = `data:image/png;base64,${data}`
          await image.decode()
          const context = new OffscreenCanvas(64, 64).getContext('2d')!
          context.drawImage(image, 0, 0, 64, 64)
          return context.getImageData(0, 0, 64, 64).data
        }),
      )
      return first!.reduce((sum, value, i) => sum + Math.abs(value - second![i]!), 0) / first!.length
    },
    [a, b].map((picture) => picture.toString('base64')),
  )

test('it turns by hand, and with reduced motion only by hand', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  await expect(page.locator(stage)).toHaveCSS('opacity', '1')
  await page.waitForTimeout(500)
  const { width, height } = page.viewportSize()!
  const clip = { x: width * 0.3, y: height * 0.3, width: width * 0.4, height: height * 0.3 }
  const before = await page.screenshot({ clip })
  expect(await apart(page, before, await page.screenshot({ clip }))).toBeLessThan(1)
  await page.mouse.move(width * 0.4, height * 0.45)
  await page.mouse.down()
  await page.mouse.move(width * 0.7, height * 0.45, { steps: 6 })
  await page.mouse.up()
  await expect.poll(async () => apart(page, before, await page.screenshot({ clip }))).toBeGreaterThan(8)
})

test('all of the person can be seen, and dressed otherwise', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  const { width, height } = page.viewportSize()!
  // Where from near there is the chin, and from farther a chest.
  const clip = { x: width * 0.42, y: height * 0.32, width: width * 0.16, height: height * 0.12 }
  await page.waitForTimeout(1500)
  const near = await page.screenshot({ clip })
  await page.getByRole('button', { name: 'View' }).click()
  await page.getByRole('radio', { name: 'Full figure' }).check({ force: true })
  await expect.poll(async () => apart(page, near, await page.screenshot({ clip }))).toBeGreaterThan(20)
  await page.getByRole('button', { name: 'Clothes' }).click()
  const clothes = page.getByRole('group', { name: 'Clothes' })
  await expect(clothes).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 })
  const dark = await page.screenshot({ clip })
  await clothes.getByRole('radio', { name: 'T-shirt' }).check({ force: true })
  await expect(clothes).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 })
  await expect.poll(async () => apart(page, dark, await page.screenshot({ clip }))).toBeGreaterThan(60)
})

test('the hair can be cut, a hat, glasses and a mask put on, and all of it taken off again', async ({ page }) => {
  test.slow()
  const problems = watch(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  const seen = (where: Parameters<typeof place>[1]) => page.screenshot({ clip: place(page, where) })
  const face = () => seen([-9, 17, 9, -8])
  const choose = async (what: string, which: string) => {
    await page.getByRole('button', { name: what, exact: true }).click()
    await page.getByRole('group', { name: what, exact: true }).getByRole('radio', { name: which, exact: true }).check({ force: true })
  }
  await page.waitForTimeout(1500)
  const before = await face()
  for (const [what, which, where] of [
    ['Hair', 'Curly', [-8, 18, 8, 14]],
    ['Headwear', 'Hat', [-5, 11, 5, 7]],
    ['Glasses', 'Sunglasses', [-7, 6, 7, 2]],
    ['Mask', 'Surgical', [-4, 0, 4, -7]],
  ] as const) {
    const was = await seen(where)
    await choose(what, which)
    await expect.poll(async () => apart(page, was, await seen(where)), { message: which }).toBeGreaterThan(8)
  }
  for (const [what, which] of [['Mask', 'None'], ['Glasses', 'None'], ['Headwear', 'None'], ['Hair', 'My own']] as const) await choose(what, which)
  await expect.poll(async () => apart(page, before, await face())).toBeLessThan(1)
  expect(problems).toEqual([])
})

test('everything that can be changed is in sight, and each choice is a picture of it', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/men?lang=ru')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  const tabs = page.locator('.men-wardrobe button')
  await expect(tabs).toHaveCount(7)
  for (const tab of await tabs.all()) await expect(tab).toBeInViewport({ ratio: 1 })
  for (const tab of await tabs.all()) {
    await tab.click()
    const pictures = page.locator('.men-choices label img')
    await expect(pictures).toHaveCount(await page.locator('.men-choices').getByRole('radio').count())
    // As many side by side as there are choices, each showing its own.
    await expect.poll(() => pictures.evaluateAll((all: HTMLImageElement[]) => all.every((it) => it.complete && it.naturalWidth === 200 * all.length))).toBe(true)
    const shown = await pictures.evaluateAll((all) => all.map((it) => getComputedStyle(it).objectPosition))
    expect(new Set(shown).size).toBe(shown.length)
    await expect(page.locator('.men-choices label:has(:checked)')).toBeInViewport({ ratio: 1 })
  }
})

test('for the clothes the camera steps back, and comes again after them', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  const open = (what: string) => page.getByRole('button', { name: what, exact: true }).click()
  const view = async (which: string) => {
    await open('View')
    await expect(page.getByRole('radio', { name: which })).toBeChecked()
  }
  await view('Close')
  await open('Clothes')
  await view('Waist up')
  await open('Hair')
  await view('Close')
  // Sent elsewhere by whoever is looking, it stays there: before the clothes, or after them, and be it back where it was.
  const send = (which: string) => page.getByRole('radio', { name: which }).check({ force: true })
  await send('Full figure')
  await open('Clothes')
  await open('Hair')
  await view('Full figure')
  await send('Close')
  await open('Clothes')
  await view('Waist up')
  await send('Full figure')
  await send('Waist up')
  await open('Hair')
  await view('Waist up')
})

test('a wheel brings it near and sends it off, as far as it is turned', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  const { width, height } = page.viewportSize()!
  await page.mouse.move(width / 2, height * 0.4)
  const frame = async (way: number, notches: number) => {
    for (let i = 0; i < notches; i++) {
      await page.mouse.wheel(0, way)
      await page.waitForTimeout(60)
    }
    // Where it is left, not where it came by.
    await page.waitForTimeout(500)
    return page.locator('h1').locator('..').getAttribute('data-frame')
  }
  expect(await frame(-100, 12)).toBe('close')
  // Nobody presses what they do not see.
  await expect(page.locator('a[href="/men-licence.txt"]')).toBeHidden()
  expect(await frame(100, 30)).toBe('away')
  // And the button follows.
  await page.getByRole('button', { name: 'View' }).click()
  await expect(page.getByRole('radio', { name: 'Close' })).not.toBeChecked()
})

test('in an upright window there is room for any hat under the header, and for the chin over the name', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/men?lang=uz')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  // Small and large phones in their browsers, and a tablet.
  for (const [width, height] of [[375, 553], [360, 640], [390, 664], [412, 839], [768, 1024]] as const) {
    await page.setViewportSize({ width, height })
    const { y, height: tall } = place(page, [-8, 19.6, 8, -11])
    const [home, name] = await Promise.all([page.locator('header a').boundingBox(), page.locator('h1').boundingBox()])
    expect(home!.y + home!.height, `${width} by ${height}`).toBeLessThanOrEqual(y)
    expect(y + tall, `${width} by ${height}`).toBeLessThanOrEqual(name!.y)
  }
})

test('in a low window every button can be pressed', async ({ page }) => {
  test.slow()
  await page.setViewportSize({ width: 740, height: 360 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // The longest words of the five.
  await page.goto('/men?lang=de')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  for (const tab of await page.locator('.men-wardrobe button').all()) {
    await tab.click()
    for (const chip of await page.locator('.men-choices label').all()) await chip.click({ trial: true })
  }
})

test('its face can be chosen, by keyboard too', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  const clip = place(page, [-6, 0, 6, -10])
  await page.getByRole('button', { name: 'Expression' }).click()
  const faces = page.getByRole('group', { name: 'Expression' })
  await expect(faces.getByRole('radio', { name: 'Calm' })).toBeChecked()
  await page.waitForTimeout(1500)
  const calm = await page.screenshot({ clip })
  await faces.getByRole('radio', { name: 'Calm' }).focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(faces.getByRole('radio', { name: 'Laughing' })).toBeChecked()
  await expect.poll(async () => apart(page, calm, await page.screenshot({ clip }))).toBeGreaterThan(4)
})
