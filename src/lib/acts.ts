import { useSyncExternalStore } from 'react'
import type { Mood } from '@/lib/voice'

/**
 * What the person of `/men` does with arms and legs (README → The /men page → Moving). The buttons, the conversation and
 * the scene meet here; how each is done is the scene's (`three/menActs.ts`). Free of three.js.
 */

/** What is danced: to a drum, seen from head to foot. */
export const DANCES = ['lazgi', 'polka', 'modern'] as const
/** What there is a button for besides. */
export const TRICKS = ['turn', 'sit', 'tea', 'heart', 'wave', 'thumb', 'clap'] as const
/** Its two sides: left and right are always its own, and not those of whoever looks. */
export const SIDES = ['left', 'right'] as const
export type Side = (typeof SIDES)[number]
const both = <T extends string>(them: readonly T[]) => SIDES.flatMap((side) => them.map((it) => `${side}${it}` as const))
/** What a hand can be put to: what there is one of, and what there are two of. */
export const MIDDLE = ['nose', 'mouth', 'chin', 'forehead', 'crown', 'nape', 'throat', 'chest', 'belly', 'back'] as const
export const PAIRED = ['eye', 'ear', 'cheek', 'shoulder', 'hip', 'knee', 'foot'] as const
/** And how it can be shut, opened and shown. */
export const SHAPES = ['one', 'two', 'three', 'four', 'five', 'fist', 'thumbup', 'pointing'] as const
export const TOUCHED = [...MIDDLE, ...both(PAIRED)] as const
export type Touched = (typeof TOUCHED)[number]
export type Shape = (typeof SHAPES)[number]
const HANDS = both([...TOUCHED, ...SHAPES].map((it) => `hand_${it}` as const))
/** What it does with its body when somebody tells it to and it wants to (three/menOrders.ts); server/voice/app.py has the words for them. */
export const ORDERS = [
  'right', 'left', 'hands', 'rightside', 'leftside', 'wide', 'rightforth', 'leftforth', 'forth', 'lower', 'lowerright', 'lowerleft', 'hips', 'behind', 'cross', 'hide', 'salute', 'flex', 'waveleft',
  ...HANDS,
  'nod', 'shake', 'roll', 'up', 'down', 'leftward', 'rightward', 'lookback', 'tiltleft', 'tiltright', 'straight', 'gazeup', 'gazedown', 'gazeleft', 'gazeright',
  'eyes', 'shutleft', 'shutright', 'open', 'openleft', 'openright', 'wink', 'winkright', 'tongue', 'mouth', 'smile', 'laugh', 'teeth', 'calm', 'brows', 'browleft', 'browright', 'frown', 'stare',
  'faceleft', 'faceright', 'faceback', 'front', 'back', 'lie', 'floor', 'kneel', 'bow', 'bend', 'squat', 'jump', 'walk', 'run',
  'leg', 'rightleg', 'kickleft', 'kickright', 'asideleft', 'asideright', 'legbackleft', 'legbackright', 'tiptoe', 'astride', 'legdown', 'stepleft', 'stepright', 'stepforth', 'stepback',
  'leanleft', 'leanright', 'leanback', 'leanforth', 'shoulders', 'breathe', 'freeze', 'tremble', 'rest', 'pause',
] as const
export const ACTS = [...DANCES, ...TRICKS, 'stand', 'shrug', 'point', 'away', 'forehead', 'finger', 'watch', 'stretch', 'shift', ...ORDERS] as const
export type Order = (typeof ORDERS)[number]
export type Dance = (typeof DANCES)[number]
export type Act = (typeof ACTS)[number]
export const isAct = (it: unknown): it is Act => (ACTS as readonly unknown[]).includes(it)
export const isDance = (it: unknown): it is Dance => (DANCES as readonly unknown[]).includes(it)

/** How it is when it does nothing: on its feet, on a stool, or on the floor in one of three ways. */
export const POSTURES = ['stand', 'sit', 'floor', 'kneel', 'lie'] as const
export type Posture = (typeof POSTURES)[number]
/** What of it can be told something while the rest goes on with what it was told before. */
export const PARTS = ['feet', 'waist', 'head', 'gaze', 'face', 'brows', 'left', 'right', 'leftgrip', 'rightgrip', 'leftlid', 'rightlid'] as const
export type Part = (typeof PARTS)[number]
/** Which way it is turned, by quarters to its own left. */
export const FACINGS = ['front', 'left', 'back', 'right'] as const

/** Whether it can do anything at all, what is being done, how it stands, which way it is turned, and what each part of it goes on with since it was told to. */
interface Doing {
  able: boolean
  act: Act | null
  stands: Posture
  faces: (typeof FACINGS)[number]
  holds: Readonly<Partial<Record<Part, Act>>>
}
const NOTHING: Omit<Doing, 'able'> = { act: null, stands: 'stand', faces: 'front', holds: {} }
let doing: Doing = { able: false, ...NOTHING }
const listeners = new Set<() => void>()
export const doingNow = () => doing
export function setDoing(change: Partial<Doing>) {
  const next = { ...doing, ...change }
  if ((Object.keys(next) as (keyof Doing)[]).every((key) => JSON.stringify(next[key]) === JSON.stringify(doing[key]))) return
  doing = next
  listeners.forEach((tell) => tell())
}
export function onDoing(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useDoing = () => useSyncExternalStore(onDoing, doingNow)

/** Whoever does it, once there is somebody. */
let does: ((acts: readonly Act[]) => void) | null = null
export function onAsked(next: typeof does) {
  does = next
  setDoing({ able: next !== null, ...(!next && NOTHING) })
}
/** Asks for that to be done, one after another where it cannot be done at once; or with nothing, for whatever is being done to stop. Says whether there is anybody to. */
export function askFor(...acts: Act[]): boolean {
  does?.(acts)
  return does !== null
}

/** A loudspeaker opened by a press: an iPhone gives none to what only comes of it, and the drummer is sent for first. */
let opened: AudioContext | null = null
export function openSound() {
  opened ??= new AudioContext()
  void opened.resume().catch(() => {})
}
export function takeSound(): AudioContext {
  const context = opened ?? new AudioContext()
  opened = null
  return context
}

const word = (words: string) => new RegExp(`(?<![\\p{L}'])(?:${words})(?![\\p{L}'])`, 'iu')
/** What goes with words, the first that fits; and how often, for nobody does it every time. */
const GOES: readonly [RegExp, Act, number][] = [
  [word("assalomu? alaykum|va ?alaykum|salom|xush kelib\\p{L}*"), 'heart', 1],
  [word("xayr|hayr|ko'rishguncha|yaxshi qol\\p{L}*|sog' bo'l\\p{L}*"), 'wave', 1],
  [word("qo'ysang-?chi|qo'ying-?e|qo'y-?e|qo'yaver\\p{L}*|bor-?e|e,? qo'y|bo'lmagan gap"), 'away', 0.9],
  [word("voy,? tavba|vey|o'ldirding\\p{L}*|e,? xudo\\p{L}*|yo,? xudo\\p{L}*|tentak\\p{L}*|esi(?:ng|ngiz)ni ye\\p{L}*"), 'forehead', 0.6],
  [word("bilmadim|bilmayman|bilmasam|kim biladi|kim bilsin|xudo biladi|qaydam|nima qilay|ilojim yo'q"), 'shrug', 0.85],
  [word("qoyil\\p{L}*|barakalla|ofarin|malades|molodes|zo'rsan(?:-?ku)?|zo'rsiz(?:-?ku)?|gap yo'q|besh ketdim|yashang|yasha"), 'thumb', 0.8],
  [word("rahmat|uzr|kechir\\p{L}*|chin dildan|yurakdan|jonim bilan|xudo xohlasa"), 'heart', 0.6],
  [word("o'zing(?:iz)?|sen-?chi|siz-?chi|senga aytyapman"), 'point', 0.45],
]

/** What the hands do for a sentence besides being about; `chance` is between nothing and one. */
export function gestureOf(said: string, mood: Mood, laughs: boolean, chance = Math.random()): Act | null {
  const text = said.replace(/[ʻʼ’‘`]/g, "'")
  for (const [words, act, often] of GOES) if (words.test(text)) return chance < often ? act : null
  if (laughs) return chance < 0.35 ? 'clap' : null
  if (mood === 'irritated') return chance < 0.3 ? 'away' : chance < 0.5 ? 'point' : null
  return null
}
