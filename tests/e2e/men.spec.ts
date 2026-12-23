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
