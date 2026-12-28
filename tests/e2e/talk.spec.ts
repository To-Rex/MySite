import { expect, test, type Page } from '@playwright/test'
import { watch } from './site'

/** Talking with the portrait: a server that is not there, and a microphone that hears what the test says into it. */

const stage = '.men-stage[data-ready=true]'
interface Asked {
  hello?: true
  again?: true
  silent?: true
  pcm?: string
  past?: { who: string; text: string }[]
}

/** So long of a voice, as the server would send it: in quarters of a second. */
const voice = (seconds: number) =>
  Array.from({ length: Math.round(seconds * 4) }, () => ({ pcm: Buffer.from(Int16Array.from({ length: 6000 }, (_, i) => 6000 * Math.sin(i * 0.05)).buffer).toString('base64') }))

/** What it is asked, and what it answers. That it is to go on by itself is nobody's question: a machine that draws slowly is asked for it in between. */
async function withServer(page: Page, answer: (asked: Asked) => object[] | number, silent: object[] = [{ heard: '' }, { end: true }]) {
  const asked: Asked[] = []
  await page.route('**/talk', async (route) => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    // Whether it can move depends on what draws it here: tests/unit/voice.test.ts has those two.
    const { moves, stands, faces, holds, obeys, doing, looks, was, ...body } = route.request().postDataJSON() as Asked & { moves: boolean; stands: string; faces: string; holds: Record<string, string>; obeys: boolean; doing: string | null; looks: Record<string, string>; was: Record<string, string> }
    expect([typeof moves, stands, faces, holds, obeys]).toEqual(['boolean', 'stand', 'front', {}, false])
    // It knows what it wears, and that nobody has changed it.
    expect(looks).toMatchObject({ clothes: 'jumper', headwear: 'none' })
    expect([was, doing === null || typeof doing === 'string']).toEqual([looks, true])
    if (!body.silent || silent.length > 2) asked.push(body)
    const lines = body.silent ? silent : answer(body)
    if (lines === 0) return route.abort('connectionclosed')
    return typeof lines === 'number' ? route.fulfill({ status: lines, headers, body: '{}' }) : route.fulfill({ headers, contentType: 'application/x-ndjson', body: lines.map((line) => JSON.stringify(line) + '\n').join('') })
  })
  return asked
}

/** A microphone in a quiet room; `say` speaks into it. */
async function withMicrophone(page: Page) {
  await page.addInitScript(() => {
    let mouth: GainNode
    navigator.mediaDevices.getUserMedia = () => {
      const room = new AudioContext()
      const voice = new OscillatorNode(room, { frequency: 220 })
      mouth = new GainNode(room, { gain: 0.0005 })
      const out = room.createMediaStreamDestination()
      voice.connect(mouth).connect(out)
      voice.start()
      Object.assign(window, { track: out.stream.getTracks()[0] })
      return Promise.resolve(out.stream)
    }
    Object.assign(window, {
      say: (seconds: number) => {
        const now = mouth.context.currentTime
        mouth.gain.setValueAtTime(0.3, now + 0.05)
        mouth.gain.setValueAtTime(0.0005, now + 0.05 + seconds)
      },
    })
  })
}
const say = (page: Page, seconds: number) => page.evaluate((s) => (window as unknown as { say: (s: number) => void }).say(s), seconds)
const listens = (page: Page) => page.evaluate(() => (window as unknown as { track: MediaStreamTrack }).track.readyState === 'live')

const talk = (page: Page) => page.locator('.men-talk')
const begin = (page: Page) => page.getByRole('button', { name: 'Talk to me' }).click()

test('one press begins a conversation, and everything after it is said', async ({ page }) => {
  test.slow()
  // It is not looked at here, and a face that moves is much to draw.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const problems = watch(page)
  await withMicrophone(page)
  const asked = await withServer(page, ({ hello }) =>
    // Long enough to be seen saying it where a frame takes a second.
    hello ? [{ say: 'Salom!' }, ...voice(4), { end: true }] : [{ heard: 'Nima qilasiz?' }, { say: 'Ilova yarataman.' }, ...voice(4), { say: 'Siz-chi?' }, ...voice(2), { end: true }],
  )
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  expect(asked).toEqual([])
  await begin(page)
  await expect(talk(page)).toHaveAttribute('data-state', 'speaking', { timeout: 30_000 })
  await expect(talk(page)).toHaveAttribute('data-state', 'listening', { timeout: 30_000 })
  expect(asked).toEqual([{ hello: true, past: [] }])
  // Where their words go is to be read before they say any.
  await expect(talk(page).getByText(/Your voice is not stored/)).toBeVisible()

  await say(page, 1.5)
  await expect(talk(page).getByText('Ilova yarataman.')).toBeVisible({ timeout: 30_000 })
  await expect(talk(page)).toHaveAttribute('data-state', 'listening', { timeout: 30_000 })
  await expect(talk(page).getByText(/Your voice is not stored/)).toHaveCount(0)
  // What was said, with a little of the quiet before and after it: 16 000 samples a second of two bytes.
  const seconds = Buffer.from(asked[1]!.pcm!, 'base64').length / 32_000
  expect(seconds).toBeGreaterThan(1.5)
  expect(seconds).toBeLessThan(4)
  expect(asked[1]!.past).toEqual([{ who: 'assistant', text: 'Salom!' }])

  await say(page, 1)
  await expect.poll(() => asked.length, { timeout: 30_000 }).toBe(3)
  expect(asked[2]!.past).toEqual([{ who: 'assistant', text: 'Salom!' }, { who: 'user', text: 'Nima qilasiz?' }, { who: 'assistant', text: 'Ilova yarataman. Siz-chi?' }])

  // And the same button ends it: nobody listens any more.
  expect(await listens(page)).toBe(true)
  await page.getByRole('button', { name: 'End' }).click()
  await expect(talk(page)).toHaveAttribute('data-state', 'off')
  expect(await listens(page)).toBe(false)
  await expect(page.getByRole('button', { name: 'Talk to me' })).toBeVisible()
  expect(problems).toEqual([])
})

test('talks with its face, and from so near that the name makes way for it the button does not', async ({ page }) => {
  test.slow()
  const problems = watch(page)
  await withMicrophone(page)
  await withServer(page, () => [{ say: 'Salom!' }, ...voice(4), { end: true }])
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  await begin(page)
  await expect(talk(page)).toHaveAttribute('data-state', 'speaking', { timeout: 30_000 })
  await expect(talk(page)).toHaveAttribute('data-state', 'listening', { timeout: 30_000 })

  const { width, height } = page.viewportSize()!
  await page.mouse.move(width / 2, height * 0.4)
  // No more turns than it takes: where the processor draws, each is as long as a frame of a talking face, seven seconds on CI.
  // And where it can move its hands it stands farther back while it talks.
  const words = page.locator('.men-words')
  for (let i = 0; i < 20 && (await words.getAttribute('data-frame')) !== 'close'; i++) await page.mouse.wheel(0, -960)
  await expect(words).toHaveAttribute('data-frame', 'close', { timeout: 30_000 })
  await expect(page.locator('.men-words h1')).toHaveCSS('opacity', '0')
  expect(await page.getByRole('button', { name: 'End' }).evaluate((e) => { let o = 1; for (let at: Element | null = e; at; at = at.parentElement) o *= +getComputedStyle(at).opacity; return o })).toBe(1)
  await page.getByRole('button', { name: 'End' }).click()
  await expect(talk(page)).toHaveAttribute('data-state', 'off')
  expect(problems).toEqual([])
})

test('says why there is no conversation, and lets go of the microphone', async ({ page }) => {
  test.slow()
  // It is not looked at here, and a face that moves is much to draw.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await withMicrophone(page)
  const answers = [503, 500, 0, [{ say: 'Salom!' }, ...voice(4), { end: true }], 0, 0]
  await withServer(page, () => answers.shift()!)
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  const said = talk(page).getByRole('status')
  await begin(page)
  await expect(said).toHaveText(/talking with others/, { timeout: 30_000 })
  expect(await listens(page)).toBe(false)
  await begin(page)
  await expect(said).toHaveText(/No connection/, { timeout: 30_000 })
  // A connection that drops is tried once more before giving up.
  await begin(page)
  await expect(talk(page)).toHaveAttribute('data-state', 'speaking', { timeout: 30_000 })
  await page.getByRole('button', { name: 'End' }).click()
  await begin(page)
  await expect(said).toHaveText(/No connection/, { timeout: 30_000 })
  await page.evaluate(() => void (navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError'))))
  await begin(page)
  await expect(said).toHaveText(/not allowed/)
  await expect(talk(page)).toHaveAttribute('data-state', 'off')
})

test('goes on by itself when nobody speaks, and takes up again what was ended', async ({ page }) => {
  test.slow()
  // It is not looked at here, and a face that moves is much to draw.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await withMicrophone(page)
  const asked = await withServer(page, () => [{ say: 'Salom!' }, ...voice(1), { end: true }], [{ heard: '' }, { say: 'Bir gap esimga tushdi.' }, ...voice(4), { end: true }])
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  await begin(page)
  await expect(talk(page).getByText('Bir gap esimga tushdi.')).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: 'End' }).click()
  await begin(page)
  await expect.poll(() => asked.length, { timeout: 30_000 }).toBe(3)
  const hello = { who: 'assistant', text: 'Salom!' }
  expect(asked).toEqual([{ hello: true, past: [] }, { silent: true, past: [hello] }, { again: true, past: [{ who: 'assistant', text: 'Salom! Bir gap esimga tushdi.' }] }])
})

test('goes on after a cough', async ({ page }) => {
  test.slow()
  // It is not looked at here, and a face that moves is much to draw.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await withMicrophone(page)
  const asked = await withServer(page, ({ pcm }) => (pcm ? [{ heard: '' }, { end: true }] : [{ say: 'Salom!' }, ...voice(8), { end: true }]), [{ heard: '' }, { say: 'Xullas, davom etaman.' }, ...voice(2), { end: true }])
  await page.goto('/men?lang=en')
  await expect(page.locator(stage)).toHaveCount(1, { timeout: 60_000 })
  await begin(page)
  await expect(talk(page)).toHaveAttribute('data-state', 'speaking', { timeout: 30_000 })
  // For its first words nobody can break in.
  await page.waitForTimeout(1500)
  await say(page, 0.8)
  await expect(talk(page).getByText('Xullas, davom etaman.')).toBeVisible({ timeout: 60_000 })
  expect(asked.map((body) => Object.keys(body)[0])).toEqual(['hello', 'pcm', 'silent'])
})
