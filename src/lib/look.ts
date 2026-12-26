import { site } from '@/config/site'
import { CHOICES, FALLS, menBase, menChoice, setMenBase, type Choosable, type MenChoice } from '@/lib/men'
import { menAhead, unzipped } from '@/lib/menFiles'

/**
 * The look that the owner of the portrait at `/men` has given it, and that everybody meets it with (README → The /men
 * page → As it is kept): what was chosen, and what hands did besides. `netlify/edge-functions/men.ts` writes it into the
 * page, and `server/voice` keeps it. Free of three.js.
 */

/** How something that was moved on the head sits there: a quaternion. */
export type Turn = [x: number, y: number, z: number, w: number]
/** What hands did, but for the hair. */
export interface Hands {
  headwear?: Turn
  glasses?: Turn
  /** The right arm is up. */
  raised?: boolean
}
interface Kept {
  hands: Hands
  /** What was done to the hair, as `Comb.kept` in menComb.ts has it. */
  hair: Promise<Uint8Array | null> | null
}

let kept: Kept | null = null
/** What hands did to it before anybody came, or null: it is as it was built. */
export const keptLook = () => kept

/** Whether the clothes have to be there before it is shown. What is seen of the jumper from near is in the portrait's own file, but only the head goes with that. */
export function dressedFirst() {
  const { clothes, cloth, extra, hair, beard } = menBase()
  return clothes !== 'jumper' || cloth !== 'own' || extra !== 'none' || FALLS.has(hair) || FALLS.has(beard) || kept?.hands.raised === true
}

const turned = (it: unknown): Turn | undefined => (Array.isArray(it) && it.length === 4 && it.every(Number.isFinite) && Math.abs(Math.hypot(...(it as Turn)) - 1) < 0.01 ? (it as Turn) : undefined)

/** Has the portrait begin with the look that is written into the page, if one is. What the site no longer knows of it is as it was built. */
export function wearLook(page: Document) {
  const text = page.getElementById('look')?.textContent
  if (!text) return
  try {
    const { version, choice, hands, hair } = JSON.parse(text) as { version: string; choice: Record<string, unknown>; hands: Record<string, unknown>; hair: boolean }
    const known = Object.entries(choice).filter(([what, value]) => what in CHOICES && (CHOICES[what as Choosable] as readonly unknown[]).includes(value))
    setMenBase({ ...menBase(), ...(Object.fromEntries(known) as Partial<MenChoice>) })
    kept = { hands: { headwear: turned(hands.headwear), glasses: turned(hands.glasses), raised: hands.raised === true }, hair: hair ? combed(version) : null }
    const { clothes, face } = menBase()
    menAhead(dressedFirst() ? clothes : null, face !== 'calm')
  } catch (error) {
    console.warn(error)
  }
}

/** Without it the hair is as it was cut. */
const combed = async (version: string) => {
  try {
    const response = await fetch(`/look/${version}/hair`, { signal: AbortSignal.timeout(20_000) })
    if (!response.ok) throw new Error(`hair: ${response.status}`)
    return new Uint8Array(await unzipped(await response.blob()))
  } catch (error) {
    console.warn(error)
    return null
  }
}

/** The portrait as it stands, and the two pictures that stand in for it until it is there. */
export interface Sitting {
  hands: Hands
  hair: Uint8Array<ArrayBuffer> | null
  /** So far up and down from the middle of the head there is something to see: styles/components.css lays the picture by it. */
  up: number
  chin: number
  wide: Blob
  tall: Blob
  /** To be called once it is kept: from now on that is how it was. */
  stays: () => void
}
let sits: (() => Promise<Sitting>) | null = null
/** Whoever draws the portrait takes its pictures. Returns how not to be asked any more. */
export function onSitting(sit: () => Promise<Sitting>) {
  sits = sit
  return () => {
    if (sits === sit) sits = null
  }
}

/** How that went: it is kept, the password was another, too many others were tried, there is none yet, or nobody was reached. */
export type Outcome = 'kept' | 'wrong' | 'late' | 'off' | 'away'
const WHY: Record<number, Outcome> = { 403: 'wrong', 429: 'late', 501: 'off' }

const post = (password: string, body?: string) => fetch(`${site.voice}/look`, { method: 'POST', headers: { 'x-password': encodeURIComponent(password), ...(body && { 'content-type': 'application/json' }) }, body })

const letters = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error!)
    reader.readAsDataURL(blob)
  })

/** Has everybody who comes from now on meet the portrait as it stands. */
export async function keepLook(password: string): Promise<Outcome> {
  try {
    // Whether that is the password first: the pictures take a while.
    const asked = await post(password)
    if (!asked.ok || !sits) return WHY[asked.status] ?? 'away'
    // From where it is looked at is everybody's own affair.
    const choice = { ...menChoice(), view: undefined }
    const { hands, hair, up, chin, wide, tall, stays } = await sits()
    const [combed, ...pictures] = await Promise.all([hair && letters(new Blob([hair])), letters(wide), letters(tall)])
    const answer = await post(password, JSON.stringify({ look: { choice, hands, up, chin }, hair: combed, 'wide.webp': pictures[0], 'tall.webp': pictures[1] }))
    if (!answer.ok) return WHY[answer.status] ?? 'away'
    kept = { hands, hair: hair && Promise.resolve(hair) }
    setMenBase(menChoice())
    stays()
    return 'kept'
  } catch (error) {
    console.warn(error)
    return 'away'
  }
}
