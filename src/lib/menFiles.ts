import facesUrl from '@/assets/men/faces.bin.gz?url'
import foldsUrl from '@/assets/men/folds.webp'
import headUrl from '@/assets/men/head.bin.gz?url'
import lidsUrl from '@/assets/men/lids.webp'
import skinUrl from '@/assets/men/skin.webp'
import speechUrl from '@/assets/men/speech.bin.gz?url'
import type { Choosable } from '@/lib/men'

/**
 * The two files the portrait is made of, asked for before there is anything to
 * draw them with, and how much of them has come: free of three.js, so that the
 * page can say it while the renderer is still on its way.
 */

/** In bytes. A server that packs an answer does not say how long it is; tests/unit/men.test.tsx weighs the files. */
export const WEIGHT = { head: 470_032, skin: 286_244 }

const got = { head: 0, skin: 0 }
const listeners = new Set<() => void>()

/** How much of the portrait is here, out of a hundred: the last of it is putting it together. */
export const menProgress = () => Math.min(99, Math.floor((100 * (got.head + got.skin)) / (WEIGHT.head + WEIGHT.skin)))

export function onMenProgress(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

async function take(name: keyof typeof WEIGHT, url: string): Promise<Blob> {
  const response = await fetch(url)
  if (!response.ok || !response.body) throw new Error(`${url}: ${response.status}`)
  const pieces: Uint8Array<ArrayBuffer>[] = []
  const arrived = (bytes: number) => {
    got[name] = Math.min(WEIGHT[name], bytes)
    listeners.forEach((tell) => tell())
  }
  const reader = response.body.getReader()
  for (let bytes = 0; ; ) {
    const { done, value } = await reader.read()
    if (done) break
    pieces.push(value)
    arrived((bytes += value.length))
  }
  arrived(WEIGHT[name])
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

async function later(url: string): Promise<Blob> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  return response.blob()
}

/** What moves the face, the folds it makes and its lids when they are shut: asked for once there is one. Nobody waits for them, so they are not counted above. */
export const menFacesFile = () => later(facesUrl)
export const menFoldsFile = () => later(foldsUrl)
export const menLidsFile = () => later(lidsUrl)

/** What the mouth does when it talks: asked for when a conversation begins. */
export const menSpeechFile = () => later(speechUrl)

/** What can be worn, by the names the files refer to each other with: asked for one outfit at a time. */
const wear = import.meta.glob<string>('../assets/men/wear/*', { eager: true, query: '?url', import: 'default' })
export const menWearFile = (name: string) => later(wear[`../assets/men/wear/${name}`] ?? name)

/** The portrait with each of the things there are to choose, side by side in the order of `CHOICES`: taken from the scene by npm run stills. */
const pictures = import.meta.glob<string>('../assets/men/choice/*.webp', { eager: true, query: '?url', import: 'default' })
export const menChoicePicture = (what: Choosable) => pictures[`../assets/men/choice/${what}.webp`]!
