import { expect, test, type Locator, type Page } from '@playwright/test'
import { dressed } from '../../netlify/edge-functions/men'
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

/**
 * A part of the person on the window, told in centimetres from the middle of the head: `framesFor` in MenScene.tsx. In a
 * tall one there is room for so much `up` from there, and `down`: more once there is a high hat or a long beard to see (`STEPS` in menAdorn.ts).
 * And the sheet under it is so high: as with pictures open in it, unless one says otherwise.
 */
const place = (page: Page, [left, top, right, bottom]: readonly [number, number, number, number], { up = 15.6, down = 11, sheet = 0 } = {}) => {
  const { width, height } = page.viewportSize()!
  const tall = height >= width
  const free = height - 30 - (sheet || Math.min(336, Math.max(260, 0.43 * height)))
  const cm = Math.min(height / 39.94, tall ? Math.min(width / 28.7, free / (up + down)) : Infinity)
  const middle = tall ? 16 + 0.35 * Math.max(0, free - (up + down) * cm) + up * cm : height / 2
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
  // Under the hint, which comes with the scene.
  const clip = place(page, [-10, 11, 10, -11], { sheet: SHUT })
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

/** How high the sheet is with nothing open in it. */
const SHUT = 113

/** Pressed when it is open already, a button puts its pictures away. */
async function open(page: Page, what: string) {
  const button = page.getByRole('button', { name: what, exact: true })
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click()
}

/** The page, with the person standing still in it and the haircuts beside them or under them, and without the words over their hair: those go by themselves, in the middle of a test. */
async function stands(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  await page.locator('.men-hint').evaluate((hint: HTMLElement) => void (hint.style.visibility = 'hidden'))
  await open(page, 'Hair')
}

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
  await stands(page)
  await expect(page.locator(stage)).toHaveCSS('opacity', '1')
  await page.waitForTimeout(500)
  const clip = place(page, [-7, 7, 7, -7])
  const before = await page.screenshot({ clip })
  expect(await apart(page, before, await page.screenshot({ clip }))).toBeLessThan(1)
  await drag(page, [-4, 0], [6, 0])
  await expect.poll(async () => apart(page, before, await page.screenshot({ clip }))).toBeGreaterThan(8)
})

/** Pressed there, drawn to there and let go of at rest, or in flight: in centimetres, as above. */
async function drag(page: Page, from: readonly [number, number], to: readonly [number, number], { up = 15.6, fling = false } = {}) {
  const at = ([x, y]: readonly [number, number]) => place(page, [x, y, x, y], { up })
  await page.mouse.move(at(from).x, at(from).y)
  await page.mouse.down()
  if (fling) {
    // All of it at once: where a frame takes a second, a mouse moved from here would be too slow to throw anything.
    await page.locator('.men-stage canvas').evaluate((canvas, [a, b]) => {
      for (const much of [0.5, 1]) canvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: 1, clientX: a!.x + (b!.x - a!.x) * much, clientY: a!.y + (b!.y - a!.y) * much, bubbles: true }))
      canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', isPrimary: true, clientX: b!.x, clientY: b!.y, bubbles: true }))
    }, [at(from), at(to)])
  } else {
    await page.mouse.move(at(to).x, at(to).y, { steps: 12 })
    await page.waitForTimeout(150)
  }
  await page.mouse.up()
}

/** Whether what is there can be taken hold of. The cursor says it, once the hair has been asked how it lies. */
const holds = (page: Page, where: readonly [number, number], room?: { up: number }) => async () => {
  const { x, y } = place(page, [where[0], where[1], where[0], where[1]], room)
  await page.mouse.move(x - 1, y)
  await page.mouse.move(x, y)
  return page.locator('.men-stage canvas').getAttribute('data-cursor-label')
}

test('a hat is pushed about, taken off and thrown away by hand, and beside it a hand turns the head', async ({ page }) => {
  test.slow()
  const problems = watch(page)
  await stands(page)
  await page.waitForTimeout(1500)
  const head = () => page.screenshot({ clip: place(page, [-7, 14, 7, 9]) })
  const [cap, jaw] = ([[-8, 13.5, 8, 6.5], [-5, -3, 5, -9]] as const).map((where) => () => page.screenshot({ clip: place(page, where) })) as [typeof head, typeof head]
  const bare = await head()
  await page.getByRole('button', { name: 'Headwear' }).click()
  const which = (name: string) => page.getByRole('group', { name: 'Headwear' }).getByRole('radio', { name, exact: true })
  const putOn = async () => {
    await which('Cap').check({ force: true })
    await expect.poll(async () => apart(page, bare, await head())).toBeGreaterThan(8)
    await expect(page.locator('.men-choices')).toHaveAttribute('aria-busy', 'false')
  }
  await putOn()
  await expect.poll(holds(page, [0, 10])).toBe('hold')
  // Aside: the cap goes along, the head does not, and it is worn still.
  const [sits, was] = [await cap(), await jaw()]
  await drag(page, [0, 10], [2.5, 10])
  await expect.poll(async () => apart(page, sits, await cap())).toBeGreaterThan(2)
  expect(await apart(page, was, await jaw())).toBeLessThan(2)
  await expect(which('Cap')).toBeChecked()
  // Lifted off it, and well away: where it only just comes off it goes back on.
  await drag(page, [0, 10], [-12, 17])
  await expect(which('None')).toBeChecked()
  await expect.poll(async () => apart(page, bare, await head())).toBeLessThan(2)
  // Put on again, and thrown.
  await putOn()
  await drag(page, [0, 10], [5, 13], { fling: true })
  await expect(which('None')).toBeChecked()
  await expect.poll(async () => apart(page, bare, await head())).toBeLessThan(2)
  // There is nothing to hold there.
  const face = () => page.screenshot({ clip: place(page, [-7, 7, 7, -7]) })
  const before = await face()
  await drag(page, [-13, 5], [-7, 5])
  await expect.poll(async () => apart(page, before, await face())).toBeGreaterThan(8)
  expect(problems).toEqual([])
})

test('hair stays as a hand has swept it, until it is combed', async ({ page }) => {
  test.slow()
  await stands(page)
  await page.waitForTimeout(1500)
  const [hair, face] = ([[-7, 13, 7, 8.5], [-6, 3, 6, -8]] as const).map((where) => () => page.screenshot({ clip: place(page, where) })) as [() => Promise<Buffer>, () => Promise<Buffer>]
  const [cut, calm] = [await hair(), await face()]
  const reset = page.getByRole('button', { name: 'Back to how I am' })
  await expect(reset).toHaveCount(0)
  await expect.poll(holds(page, [-4, 10])).toBe('hold')
  await drag(page, [-4, 10], [5, 11])
  await expect.poll(async () => apart(page, cut, await hair())).toBeGreaterThan(2)
  expect(await apart(page, calm, await face())).toBeLessThan(1)
  await reset.click()
  await expect(reset).toHaveCount(0)
  await expect.poll(async () => apart(page, cut, await hair())).toBeLessThan(0.7)
})

test('what hands can do can be done by keyboard, and nobody is left where a hat was', async ({ page }) => {
  test.slow()
  await stands(page)
  await page.waitForTimeout(1500)
  const press = (what: string) => page.getByRole('group', { name: 'By hand' }).getByRole('button', { name: what }).press('Enter')
  const said = page.locator('.men-wardrobe [role=status]')
  // The hair is asked how it lies before anybody can have a hand in it.
  await expect.poll(holds(page, [-4, 10])).toBe('hold')
  const hair = () => page.screenshot({ clip: place(page, [-7, 13, 7, 8.5]) })
  const cut = await hair()
  for (const [what, says] of [['Aside', 'Hair swept aside'], ['Ruffle', 'Hair ruffled']] as const) {
    const was = await hair()
    await press(what)
    await expect(said).toHaveText(says)
    await expect.poll(async () => apart(page, was, await hair())).toBeGreaterThan(1.5)
  }
  await press('Comb')
  await expect.poll(async () => apart(page, cut, await hair())).toBeLessThan(0.7)
  await open(page, 'Headwear')
  const none = page.getByRole('radio', { name: 'None' })
  await page.getByRole('radio', { name: 'Hat', exact: true }).check({ force: true })
  await expect(page.locator('.men-choices')).toHaveAttribute('aria-busy', 'false')
  await press('Tilt')
  await expect(said).toHaveText('Headwear tilted')
  await press('Take off')
  await expect(said).toHaveText('Taken off')
  await expect(none).toBeChecked()
  await expect(none).toBeFocused()
  await expect(page.getByRole('group', { name: 'By hand' })).toHaveCount(0)
})

test('an arm goes where a hand takes it, and hangs again when it is let go', async ({ page }) => {
  test.slow()
  await stands(page)
  await page.getByRole('button', { name: 'Clothes' }).click()
  await page.waitForTimeout(1500)
  const { width, height } = page.viewportSize()!
  const free = height > width ? height - Math.min(336, Math.max(260, 0.43 * height)) : height
  const clip = { x: 0, y: 0.15 * free, width: width / 2, height: 0.75 * free }
  const person = () => page.screenshot({ clip })
  const hangs = await person()
  // Inward from the side, the first of them that can be held is an arm.
  const y = 0.62 * free
  let x = width / 2 - 0.34 * free
  const canvas = page.locator('.men-stage canvas')
  await expect(async () => {
    for (; x < width / 2; x += 6) {
      await page.mouse.move(x, y)
      if ((await canvas.getAttribute('data-cursor-label')) === 'hold') return
    }
    throw new Error('no arm')
  }).toPass({ timeout: 1000 })
  await page.mouse.move(x + 6, y)
  await page.mouse.down()
  await page.mouse.move(x - 0.06 * free, y - 0.2 * free, { steps: 10 })
  await expect.poll(async () => apart(page, hangs, await person())).toBeGreaterThan(2)
  await page.mouse.up()
  await expect.poll(async () => apart(page, hangs, await person())).toBeLessThan(0.7)
  // And by a button: raised, waved with and lowered.
  const press = (what: string) => page.getByRole('group', { name: 'By hand' }).getByRole('button', { name: what }).press('Enter')
  await press('Raise')
  await expect.poll(async () => apart(page, hangs, await person())).toBeGreaterThan(2)
  await press('Lower')
  await expect.poll(async () => apart(page, hangs, await person())).toBeLessThan(0.7)
})

test('two fingers that come down on the hair bring the head near, and leave the hair as it was', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'fingers')
  test.slow()
  await stands(page)
  await page.waitForTimeout(1500)
  await expect.poll(holds(page, [-4, 10])).toBe('hold')
  const hand = await page.context().newCDPSession(page)
  const [first, second] = [place(page, [-4, 10, -4, 10]), place(page, [3, 2, 3, 2])]
  const fingers = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...at: { x: number; y: number }[]) => hand.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(({ x, y }, id) => ({ x, y, id })) })
  await fingers('touchStart', first)
  await fingers('touchStart', first, second)
  for (let i = 1; i <= 10; i++) await fingers('touchMove', { x: first.x - 5 * i, y: first.y - 3 * i }, { x: second.x + 6 * i, y: second.y + 9 * i })
  await fingers('touchEnd')
  await expect(page.locator('.men-words')).toHaveAttribute('data-frame', 'close')
  await expect(page.getByRole('button', { name: 'Back to how I am' })).toHaveCount(0)
})

test('all of the person can be seen, and dressed otherwise', async ({ page }) => {
  test.slow()
  await stands(page)
  const { width, height } = page.viewportSize()!
  // Where from near there is the face, and from farther a chest.
  const clip = { x: width * 0.44, y: height * (height > width ? 0.15 : 0.32), width: width * 0.12, height: height * 0.06 }
  await page.waitForTimeout(1500)
  const near = await page.screenshot({ clip })
  await page.getByRole('button', { name: 'View' }).click()
  await page.getByRole('radio', { name: 'Full figure' }).check({ force: true })
  await expect.poll(async () => apart(page, near, await page.screenshot({ clip }))).toBeGreaterThan(20)
  await page.getByRole('button', { name: 'Clothes' }).click()
  const clothes = page.getByRole('group', { name: 'Clothes', exact: true })
  await expect(clothes).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 })
  const dark = await page.screenshot({ clip })
  await clothes.getByRole('radio', { name: 'T-shirt' }).check({ force: true })
  await expect(clothes).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 })
  await expect.poll(async () => apart(page, dark, await page.screenshot({ clip }))).toBeGreaterThan(60)
  // Dyed, and with a scarf over it.
  const white = await page.screenshot({ clip })
  await page.getByRole('radio', { name: 'Navy', exact: true }).check({ force: true })
  await expect.poll(async () => apart(page, white, await page.screenshot({ clip }))).toBeGreaterThan(60)
  await page.getByRole('radio', { name: 'As they come', exact: true }).check({ force: true })
  await page.getByRole('button', { name: 'Extras', exact: true }).click()
  await page.getByRole('radio', { name: 'Scarf', exact: true }).check({ force: true })
  // In a wide window that is where it ends.
  await expect.poll(async () => apart(page, white, await page.screenshot({ clip }))).toBeGreaterThan(6)
})

test('the hair can be cut, a beard grown, a hat, glasses and a mask put on, and all of it taken off again', async ({ page }) => {
  test.slow()
  const problems = watch(page)
  await stands(page)
  // All but the first of these are looked at with room for a hat.
  const seen = (where: Parameters<typeof place>[1]) => page.screenshot({ clip: place(page, where, { up: 19.6 }) })
  const face = () => page.screenshot({ clip: place(page, [-9, 11, 9, -8]) })
  const choose = async (what: string, which: string) => {
    await open(page, what)
    await page.getByRole('group', { name: what, exact: true }).getByRole('radio', { name: which, exact: true }).check({ force: true })
  }
  await page.waitForTimeout(1500)
  const before = await face()
  for (const [what, which, where] of [
    ['Hair', 'Afro', [-12.5, 10, -9.5, 5]],
    ['Headwear', 'Hat', [-5, 11, 5, 7]],
    ['Glasses', 'Sunglasses', [-7, 6, 7, 2]],
    ['Beard', 'Chevron', [-2, -2.2, 2, -3.2]],
    ['Skin tone', 'Mozambique', [-6, 0, -4, -3]],
    ['Mask', 'Surgical', [-4, 0, 4, -7]],
  ] as const) {
    const was = await seen(where)
    await choose(what, which)
    await expect.poll(async () => apart(page, was, await seen(where)), { message: which }).toBeGreaterThan(8)
  }
  for (const [what, which] of [['Mask', 'None'], ['Skin tone', 'Uzbekistan (me)'], ['Beard', 'None'], ['Glasses', 'None'], ['Headwear', 'None'], ['Hair', 'My own']] as const) await choose(what, which)
  await expect.poll(async () => apart(page, before, await face())).toBeLessThan(1)
  expect(problems).toEqual([])
})

test('everything that can be changed is in sight, and each choice is a picture of it', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/men?lang=ru')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  const tabs = page.locator('.men-kinds button')
  await expect(tabs).toHaveCount(10)
  for (const tab of await tabs.all()) await expect(tab).toBeInViewport({ ratio: 1 })
  for (const tab of await tabs.all()) {
    await tab.click()
    const pictures = page.locator('.men-choices label img')
    await expect(pictures).toHaveCount(await page.locator('.men-choices').getByRole('radio').count())
    // As many side by side as there are choices, each showing its own.
    await expect.poll(() => pictures.evaluateAll((all: HTMLImageElement[]) => all.every((it) => it.complete && it.naturalWidth === 160 * all.length))).toBe(true)
    const shown = await pictures.evaluateAll((all) => all.map((it) => getComputedStyle(it).objectPosition))
    expect(new Set(shown).size).toBe(shown.length)
    await expect(page.locator('.men-choices label:has(:checked)')).toBeInViewport({ ratio: 1 })
  }
})

test('for the clothes the camera steps back, and comes again after them', async ({ page }) => {
  test.slow()
  await stands(page)
  const view = async (which: string) => {
    await open(page, 'View')
    await expect(page.getByRole('radio', { name: which })).toBeChecked()
  }
  await view('Close')
  await open(page, 'Clothes')
  await view('Waist up')
  await open(page, 'Hair')
  await view('Close')
  // Sent elsewhere by whoever is looking, it stays there: before the clothes, or after them, and be it back where it was.
  const send = (which: string) => page.getByRole('radio', { name: which }).check({ force: true })
  await send('Full figure')
  await open(page, 'Clothes')
  await open(page, 'Hair')
  await view('Full figure')
  await send('Close')
  await open(page, 'Clothes')
  await view('Waist up')
  await send('Full figure')
  await send('Waist up')
  await open(page, 'Hair')
  await view('Waist up')
})

test('a wheel brings it near and sends it off, as far as it is turned', async ({ page }) => {
  test.slow()
  await stands(page)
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
  expect(await frame(-100, 5)).toBe('close')
  // Nobody presses what they do not see.
  await expect(page.locator('a[href="/men-licence.txt"]')).toBeHidden()
  expect(await frame(100, 15)).toBe('away')
  // And the button follows.
  await page.getByRole('button', { name: 'View' }).click()
  await expect(page.getByRole('radio', { name: 'Close' })).not.toBeChecked()
})

test('in an upright window nothing is over the face, and all the pictures can be got at', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/men?lang=uz')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  // Small and large phones in their browsers, and a tablet.
  for (const [width, height] of [[375, 553], [320, 568], [360, 640], [390, 664], [412, 839], [768, 1024]] as const) {
    await page.setViewportSize({ width, height })
    const size = `${width} by ${height}`
    for (const [much, sheet] of [['kinds', SHUT], ['all', 0]] as const) {
      const wardrobe = page.locator('.men-wardrobe')
      if ((await wardrobe.getAttribute('data-much')) !== much) await page.getByRole('button', { name: 'Soch', exact: true }).click()
      await expect(wardrobe).toHaveAttribute('data-much', much)
      // From the brows down, for there are buttons on both sides of the crown.
      const face = place(page, [-8.7, 9, 8.7, -11], { sheet })
      await expect.poll(async () => (await wardrobe.boundingBox())!.y, { message: size }).toBeGreaterThanOrEqual(face.y + face.height)
      for (const button of await page.locator('header :is(a, button, label), .men-deeds button').all()) {
        const box = (await button.isVisible()) && (await button.boundingBox())
        if (box) expect(box.x + box.width <= face.x || box.x >= face.x + face.width || box.y + box.height <= face.y, size).toBe(true)
      }
    }
    const row = page.locator('.men-row')
    expect(await row.evaluate((it) => it.scrollHeight - it.clientHeight), size).toBeGreaterThan(20)
    await page.locator('.men-tile').last().click({ trial: true })
    for (const dot of await page.locator('.men-colours label').all()) {
      const box = (await dot.boundingBox())!
      expect(Math.min(box.width, box.height), size).toBeGreaterThanOrEqual(24)
    }
  }
})

test('every word on a button is whole, in every language and on every phone', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // A larger phone has more of the pictures side by side, and each of them can be the narrower for it.
  for (const width of [360, 375, 430]) {
    await page.setViewportSize({ width, height: 640 })
    if (width === 360) {
      await page.goto('/men')
      await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
      // The scene is not what is looked at, and draws no more: without a graphics card it would for minutes.
      await page.evaluate(() => void (window.requestAnimationFrame = () => 0))
    }
    for (const language of ['oz', 'uz', 'en', 'de', 'ru']) {
      await page.getByRole('combobox').selectOption(language)
      await expect(page.getByRole('combobox')).toHaveValue(language)
      const cut = await page.locator('.men-kinds button').evaluateAll(async (kinds) => {
        const short: (string | null)[] = []
        for (const kind of kinds) {
          ;(kind as HTMLElement).click()
          await new Promise((done) => setTimeout(done))
          for (const it of document.querySelectorAll('.men-kinds span, .men-tile span')) {
            const [box, text] = [it.closest('button, label')!.getBoundingClientRect(), document.createRange()]
            text.selectNodeContents(it)
            const { left, right } = text.getBoundingClientRect()
            if (left < box.left || right > box.right) short.push(it.textContent)
          }
        }
        return short
      })
      expect(cut, `${language}, ${width} wide`).toEqual([])
    }
  }
})

test('in a low window every button can be pressed, and none is over the face', async ({ page }) => {
  test.slow()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // The longest words of the five.
  await page.goto('/men?lang=de')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  // Phones on their side; and one on which the browser takes a quarter of that.
  for (const [width, height] of [[740, 360], [640, 280]] as const) {
    await page.setViewportSize({ width, height })
    const face = place(page, [-9.5, 14, 9.5, -11])
    await expect(page.locator('.men-credit a')).toBeInViewport({ ratio: 1 })
    await page.locator('.men-credit a').click({ trial: true })
    for (const tab of await page.locator('.men-kinds button').all()) {
      await expect(tab).toBeInViewport({ ratio: 1 })
      await tab.click()
      for (const chip of await page.locator('.men-choices label, .men-colours label').all()) await chip.click({ trial: true })
      for (const part of await page.locator('.men-wardrobe > *').all()) {
        const box = (await part.boundingBox())!
        expect(box.x + box.width <= face.x || box.x >= face.x + face.width || box.y >= face.y + face.height, `${width} by ${height}`).toBe(true)
      }
    }
  }
})

test('what there is to choose can be put away and brought back, and the portrait has the room', async ({ page, isMobile }) => {
  test.slow()
  const problems = watch(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  const [wardrobe, kinds, pictures, deeds] = ['.men-wardrobe', '.men-kinds', '.men-choices', '.men-deeds'].map((part) => page.locator(part)) as [Locator, Locator, Locator, Locator]
  const hair = page.getByRole('button', { name: 'Hair', exact: true })
  // Under a thumb there are only the buttons until one of them is pressed, and they are a fifth of the window at most.
  if (isMobile) {
    await expect(pictures).toBeHidden()
    for (const button of await kinds.getByRole('button').all()) await expect(button).toBeInViewport({ ratio: 1 })
    expect((await wardrobe.boundingBox())!.height).toBeLessThan(0.2 * page.viewportSize()!.height)
    await hair.click()
  }
  await expect(hair).toHaveAttribute('aria-expanded', 'true')
  await expect(pictures).toBeVisible()
  await expect(deeds).toBeVisible()
  // Pressed again it puts away what it brought.
  await page.waitForTimeout(500)
  const chin = () => page.screenshot({ clip: place(page, [-6, -4, 6, -10]) })
  const high = await chin()
  await hair.click()
  await expect(pictures).toBeHidden()
  await expect(deeds).toBeHidden()
  await expect(kinds).toBeVisible()
  // Where the sheet was the person comes down, or nearer: beside a wide portrait nothing was in their way.
  if (isMobile) await expect.poll(async () => apart(page, high, await chin())).toBeGreaterThan(8)
  else expect(await apart(page, high, await chin())).toBeLessThan(1)
  // All of it, and whoever does so by keyboard is still on the button, with nothing after it that is not seen.
  await page.getByRole('button', { name: 'Hide' }).press('Enter')
  await expect(kinds).toBeHidden()
  const back = page.getByRole('button', { name: 'Change the look' })
  await expect(back).toBeFocused()
  await expect(back).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => !!document.activeElement?.closest('.men-wardrobe'))).toBe(false)
  await back.press('Enter')
  await expect(kinds).toBeVisible()
  await expect(pictures).toBeHidden()
  if (isMobile) {
    // A finger draws it up and down, a step at a time.
    const hand = await page.context().newCDPSession(page)
    const draw = async (much: string, by: number) => {
      const { x, y, width } = (await page.locator('.men-fold').boundingBox())!
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...at: number[]) => hand.send('Input.dispatchTouchEvent', { type, touchPoints: at.map((to) => ({ x: x + width / 2, y: y + 12 + to })) })
      await touch('touchStart', 0)
      for (let i = 1; i <= 4; i++) await touch('touchMove', (by * i) / 4)
      await touch('touchEnd')
      await expect(wardrobe).toHaveAttribute('data-much', much)
      await page.waitForTimeout(100)
    }
    await draw('all', -60)
    await draw('kinds', 60)
    await draw('shut', 60)
    await draw('kinds', -50)
  }
  expect(problems).toEqual([])
})

test('what is chosen stays in sight, though a line of colours comes in under it', async ({ page }) => {
  test.slow()
  await stands(page)
  await page.getByRole('button', { name: 'Beard', exact: true }).click()
  const chosen = page.locator('.men-tile:has(:checked)')
  for (const which of ['Handlebar', 'None', 'Garibaldi', 'None', 'Van Dyke']) {
    await page.getByRole('radio', { name: which, exact: true }).check({ force: true })
    await expect(chosen, which).toBeInViewport({ ratio: 1 })
    // Not over the edge of what they scroll in, either.
    const [tile, row] = [(await chosen.boundingBox())!, (await page.locator('.men-row').boundingBox())!]
    expect(tile.y, which).toBeGreaterThanOrEqual(row.y)
    expect(tile.y + tile.height, which).toBeLessThanOrEqual(row.y + row.height)
  }
})

test('hair and beard have their colours, by keyboard too, and one button undoes it all and brings it back', async ({ page }) => {
  test.slow()
  await stands(page)
  const reset = page.getByRole('button', { name: 'Back to how I am' })
  await expect(reset).toHaveCount(0)
  await page.waitForTimeout(1500)
  // Under the hint, and over the forehead.
  const clip = place(page, [-6, 12.3, 4, 11.4])
  const black = await page.screenshot({ clip })
  const dyes = page.getByRole('group', { name: 'Hair colour' })
  await dyes.getByRole('radio', { name: 'My own' }).focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight')
  await expect(dyes.getByRole('radio', { name: 'Blond', exact: true })).toBeChecked()
  await expect.poll(async () => apart(page, black, await page.screenshot({ clip }))).toBeGreaterThan(25)
  // Where there is no beard there is nothing to dye.
  await page.getByRole('button', { name: 'Beard' }).click()
  const tints = page.getByRole('group', { name: 'Beard colour' })
  await expect(tints).toHaveCount(0)
  await page.getByRole('radio', { name: 'Chevron' }).check({ force: true })
  await expect(tints.getByRole('radio', { name: 'As the hair' })).toBeChecked()
  await reset.click()
  await expect(page.getByRole('radio', { name: 'None' })).toBeChecked()
  await expect.poll(async () => apart(page, black, await page.screenshot({ clip }))).toBeLessThan(1)
  await page.getByRole('button', { name: 'Bring back what I chose' }).click()
  await expect(page.getByRole('radio', { name: 'Chevron' })).toBeChecked()
  await expect.poll(async () => apart(page, black, await page.screenshot({ clip }))).toBeGreaterThan(25)
})

test('its face can be chosen, by keyboard too', async ({ page }) => {
  test.slow()
  await stands(page)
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

test('its owner keeps it as it stands, and that is how everybody meets it', async ({ page }) => {
  test.slow()
  const problems = watch(page)
  let kept: (Record<'hair' | 'wide.webp' | 'tall.webp', string> & { look: object }) | undefined
  await page.route('https://ovoz-*/look', async (route) => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (route.request().headers()['x-password'] !== 'open%20sesame') return route.fulfill({ status: 403, headers, json: {} })
    kept = route.request().postDataJSON() ?? undefined
    await route.fulfill({ status: 200, headers, json: {} })
  })
  await stands(page)
  const choose = async (what: string, which: string) => {
    await open(page, what)
    await page.getByRole('group', { name: what, exact: true }).getByRole('radio', { name: which, exact: true }).check({ force: true })
    await expect(page.locator('.men-choices')).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 })
  }
  await choose('Glasses', 'Sunglasses')
  await choose('Hair', 'Quiff')
  await expect.poll(holds(page, [-4, 11.5])).toBe('hold')
  const hair = () => page.screenshot({ clip: place(page, [-8, 14, 8, 8.5], { up: 19.6 }) })
  const cut = await hair()
  await drag(page, [-4, 11.5], [5, 12.5])
  await expect.poll(async () => apart(page, cut, await hair())).toBeGreaterThan(2)

  const save = page.getByRole('button', { name: 'Keep this look' })
  await save.click()
  const dialog = page.getByRole('dialog', { name: 'Keep this look' })
  const password = dialog.getByLabel('Password')
  await expect(password).toBeFocused()
  await password.fill('open says me')
  await password.press('Enter')
  await expect(dialog.getByRole('status')).toHaveText('That is not the password. Nothing has changed.')
  expect(kept).toBeUndefined()
  await password.fill('open sesame')
  await password.press('Enter')
  await expect(dialog.getByRole('status')).toHaveText('Kept. Everybody sees the portrait like this now.', { timeout: 60_000 })
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(save).toBeFocused()
  // It is how it was now: there is nothing to undo.
  await expect(page.getByRole('button', { name: 'Back to how I am' })).toHaveCount(0)
  const combed = await hair()

  // Somebody else comes.
  problems.length = 0
  await page.route('**/look/0123456789ab/*', (route) => {
    const name = route.request().url().split('/').pop() as 'hair' | 'wide.webp' | 'tall.webp'
    return route.fulfill({ body: Buffer.from(kept![name], 'base64'), contentType: name === 'hair' ? 'application/gzip' : 'image/png' })
  })
  await page.route('**/men?lang=en', async (route) => {
    const response = await route.fetch()
    const [first, last] = dressed(await response.text())
    await route.fulfill({ response, body: first + last({ ...kept!.look, hair: true, version: '0123456789ab' }) })
  })
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(/\/assets\/head\.bin-/, async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/men?lang=en')
  const still = page.locator('.men-still img')
  await expect.poll(() => still.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
  expect(await still.evaluate((image: HTMLImageElement) => image.currentSrc)).toContain('/look/0123456789ab/')
  const clip = place(page, [-8, 12, 8, -8], { up: 19.6, sheet: SHUT })
  const before = await page.screenshot({ clip })
  release()
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  await page.locator('.men-hint').evaluate((hint: HTMLElement) => void (hint.style.visibility = 'hidden'))
  await expect(page.locator(stage)).toHaveCSS('opacity', '1')
  await expect.poll(async () => apart(page, before, await page.screenshot({ clip }))).toBeLessThan(12)
  await open(page, 'Glasses')
  await expect(page.getByRole('radio', { name: 'Sunglasses', exact: true })).toBeChecked()
  await open(page, 'Hair')
  await expect(page.getByRole('radio', { name: 'Quiff', exact: true })).toBeChecked()
  // Lock by lock, and not to the hair: as it was cut it is several times as far from that.
  const asKept = (await apart(page, combed, cut)) / 2
  await expect.poll(async () => apart(page, combed, await hair())).toBeLessThan(asKept)
  // They can have it otherwise, and it comes back to that.
  const reset = page.getByRole('button', { name: 'Back to how I am' })
  await expect(reset).toHaveCount(0)
  await choose('Hair', 'Shaved')
  await expect.poll(async () => apart(page, combed, await hair())).toBeGreaterThan(5)
  await reset.click()
  await expect(page.getByRole('radio', { name: 'Quiff', exact: true })).toBeChecked()
  await expect.poll(async () => apart(page, combed, await hair())).toBeLessThan(asKept)
  expect(problems).toEqual([])
})
