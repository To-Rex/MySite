import { useSyncExternalStore } from 'react'

/**
 * What the visitor of `/men` can choose, and has chosen. Free of three.js, so
 * that the page's buttons and the scene can share it. The first of each is what
 * the page opens with.
 */
export const CHOICES = {
  face: ['calm', 'smile', 'broad', 'laugh', 'bared', 'open', 'tongue', 'stern'],
} as const

export type Choosable = keyof typeof CHOICES
export type MenChoice = { [K in Choosable]: (typeof CHOICES)[K][number] }
export type Face = MenChoice['face']

let choice = Object.fromEntries(Object.entries(CHOICES).map(([what, all]) => [what, all[0]])) as MenChoice
const listeners = new Set<() => void>()

export const menChoice = () => choice

export function chooseMen(change: Partial<MenChoice>) {
  choice = { ...choice, ...change }
  listeners.forEach((tell) => tell())
}

export function onMenChoice(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useMenChoice = () => useSyncExternalStore(onMenChoice, menChoice)
