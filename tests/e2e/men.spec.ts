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

test('a picture of it stands in while it loads, and the page says how much has come', async ({ page }) => {
  test.slow()
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(/\/assets\/head\.bin-/, async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/men?lang=en')
  const still = page.locator('.men-still img')
  await expect.poll(() => still.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
  // It is as high as the window, or in a narrow one as wide: where the scene will draw the same thing.
  const [box, { width, height }] = [(await still.boundingBox())!, page.viewportSize()!]
  if (width / height > 0.72) expect(box.height).toBeCloseTo(height, 0)
  else expect(box.width).toBeCloseTo(width, 0)
  const bar = page.getByRole('progressbar', { name: 'Loading the portrait' })
  // The skin has come and the head has not.
  await expect.poll(async () => Number(await bar.getAttribute('aria-valuenow'))).toBeGreaterThan(20)
  expect(Number(await bar.getAttribute('aria-valuenow'))).toBeLessThan(60)
  await expect(page.locator(stage)).toHaveCount(0)
  release()
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  await expect(bar).toHaveCount(0)
  await expect(page.locator('.men-still')).toHaveCSS('opacity', '0')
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

test('its face can be chosen, by keyboard too', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  const { width, height } = page.viewportSize()!
  const clip = { x: width * 0.35, y: height * 0.45, width: width * 0.3, height: height * 0.2 }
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
