import facesUrl from '@/assets/men/faces.bin.gz?url'
import foldsUrl from '@/assets/men/folds.webp'
import headUrl from '@/assets/men/head.bin.gz?url'
import lidsUrl from '@/assets/men/lids.webp'
import skinUrl from '@/assets/men/skin.webp'
import speechUrl from '@/assets/men/speech.bin.gz?url'
import type { Dance } from '@/lib/acts'
import type { Choosable, MenChoice } from '@/lib/men'

/**
 * The two files the portrait is made of, asked for before there is anything to
 * draw them with, and how much of them has come: free of three.js, so that the
 * page can say it while the renderer is still on its way.
 */

/** In bytes. A server that packs an answer does not say how long it is; tests/unit/men.test.tsx weighs the files. */
export const WEIGHT = { head: 470_612, skin: 286_244 }

/** How long each file is that the portrait is not shown without, and how much of it is here. */
const due: Record<string, number> = { ...WEIGHT }
const got: Record<string, number> = {}
const listeners = new Set<() => void>()

/** How much of the portrait is here, out of a hundred: the last of it is putting it together. */
export const menProgress = () => Math.min(99, Math.floor((100 * sum(got)) / sum(due)))
const sum = (bytes: Record<string, number>) => Object.values(bytes).reduce((all, one) => all + one, 0)

export function onMenProgress(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

async function take(name: string, url: string): Promise<Blob> {
  const response = await fetch(url)
  if (!response.ok || !response.body) throw new Error(`${url}: ${response.status}`)
  const weight = (due[name] ??= Number(response.headers.get('content-length')))
  const pieces: Uint8Array<ArrayBuffer>[] = []
  const arrived = (bytes: number) => {
    got[name] = Math.min(weight, bytes)
    listeners.forEach((tell) => tell())
  }
  const reader = response.body.getReader()
  for (let bytes = 0; ; ) {
    const { done, value } = await reader.read()
    if (done) break
    pieces.push(value)
    arrived((bytes += value.length))
  }
  arrived(weight)
  return new Blob(pieces)
}

let files: { head: Promise<Blob>; skin: Promise<Blob> } | undefined

export function menFiles() {
  if (!files) {
    files = { head: take('head', headUrl), skin: take('skin', skinUrl) }
    // Whoever draws them will hear of a failure; until then it is nobody's.
    files.head.catch(() => {})
    files.skin.catch(() => {})
  }
  return files
}

async function send(url: string): Promise<Blob> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  return response.blob()
}
/** What has been sent for before anybody asked for it. */
const sent = new Map<string, Promise<Blob>>()
function later(url: string): Promise<Blob> {
  const file = sent.get(url) ?? send(url)
  // The next to ask may have to because this one failed.
  sent.delete(url)
  return file
}

/** Unpacked, if it is not yet: a server may have done so on the way, and gzip gives itself away by its first two bytes. */
export async function unzipped(file: Blob): Promise<ArrayBuffer> {
  const [first, second] = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  return (first === 0x1f && second === 0x8b ? new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))) : file).arrayBuffer()
}

/** What moves the face, the folds it makes and its lids when they are shut: asked for once there is one. Nobody waits for them, so they are not counted above. */
export const menFacesFile = () => later(facesUrl)
export const menFoldsFile = () => later(foldsUrl)
export const menLidsFile = () => later(lidsUrl)

let speech: Promise<Blob> | undefined
/** What the mouth does when it talks: asked for once, unless it does not come: when it has come to life, or a conversation begins sooner. */
export const menSpeechFile = () =>
  (speech ??= send(speechUrl).catch((error: unknown) => {
    speech = undefined
    throw error
  }))

/** What can be worn, by the names the files refer to each other with: asked for one outfit at a time. A small one put into the code would be stopped by the CSP. */
const wear = import.meta.glob<string>('../assets/men/wear/*', { eager: true, query: '?url&no-inline', import: 'default' })
const wearUrl = (name: string) => wear[`../assets/men/wear/${name}`] ?? name
export const menWearFile = (name: string) => later(wearUrl(name))
/** How somebody danced each dance, and what was played to two of them. */
const dances = import.meta.glob<string>('../assets/men/dance/*', { eager: true, query: '?url&no-inline', import: 'default' })
export const menDanceFile = (dance: Dance) => later(dances[`../assets/men/dance/${dance}.bin.gz`]!)
export const menTuneFile = (dance: Dance) => later(dances[`../assets/men/dance/${dance}.mp3`]!)

/** Sends for both as soon as somebody asks for that dance, while what dances it is still on its way itself. */
export function menDanceAhead(dance: Dance) {
  for (const kind of ['bin.gz', 'mp3']) {
    const url = dances[`../assets/men/dance/${dance}.${kind}`]
    if (!url || sent.has(url)) continue
    const file = send(url)
    file.catch(() => {})
    sent.set(url, file)
  }
}

/** Sends for the outfit, and for what moves the face, while the portrait is still on its way: it is not shown without them. */
export function menAhead(clothes: MenChoice['clothes'] | null, face: boolean) {
  for (const url of [clothes && wearUrl(`${clothes}.bin.gz`), face && facesUrl]) {
    if (!url) continue
    const file = take(url, url)
    file.catch(() => {})
    sent.set(url, file)
  }
}

/** The portrait with each of the things there are to choose, side by side in the order of `CHOICES`: taken from the scene by npm run stills. */
const pictures = import.meta.glob<string>('../assets/men/choice/*.webp', { eager: true, query: '?url', import: 'default' })
export const menChoicePicture = (what: Choosable) => pictures[`../assets/men/choice/${what}.webp`]!
