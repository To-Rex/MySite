import { useSyncExternalStore } from 'react'

/**
 * What the visitor of `/men` can choose, and has chosen. Free of three.js, so
 * that the page's buttons and the scene can share it. The first of each is what
 * the page opens with.
 */
export const CHOICES = {
  view: ['near', 'waist', 'whole', 'far'],
  face: ['calm', 'smile', 'broad', 'laugh', 'bared', 'open', 'tongue', 'stern'],
  hair: ['own', 'bald', 'buzz', 'crew', 'caesar', 'crop', 'side', 'slick', 'quiff', 'spiky', 'curtains', 'bowl', 'flow', 'mullet', 'long', 'wavy', 'half', 'bun', 'tail', 'curly', 'afro', 'hightop', 'dreads', 'braids', 'mohawk'],
  beard: ['none', 'stubble', 'heavy', 'boxed', 'full', 'circle', 'vandyke', 'anchor', 'strap', 'chops', 'chevron', 'pencil', 'handlebar', 'walrus', 'horseshoe', 'ducktail', 'garibaldi', 'natural'],
  headwear: ['none', 'doppi', 'gold', 'iroqi', 'karakul', 'telpak', 'chugurma', 'ushanka', 'beanie', 'bobble', 'santa', 'cap', 'capback', 'flat', 'beret', 'bucket', 'hat', 'panama', 'bowler', 'cowboy', 'headband', 'headphones', 'helmet', 'toque'],
  glasses: ['none', 'clear', 'pantos', 'crystal', 'browline', 'round', 'hexagon', 'rimless', 'reading', 'dark', 'aviator', 'retro', 'amber', 'sport'],
  mask: ['none', 'medical', 'white', 'black', 'ffp2', 'adras', 'respirator', 'shield', 'carnival', 'half', 'plague', 'clown'],
  clothes: ['jumper', 'tshirt', 'polo', 'shirt', 'stripe', 'hoodie', 'rib', 'cable', 'jacket', 'puffer', 'coat', 'suit', 'double', 'dinner', 'chapan', 'sport', 'overalls', 'coverall'],
  /** What is had on besides, at the neck and in the ears. */
  extra: ['none', 'scarf', 'chain', 'buds', 'necked'],
  /** Of the clothes: what they come in, until they are dyed. */
  cloth: ['own', 'white', 'cream', 'grey', 'black', 'navy', 'blue', 'sky', 'teal', 'green', 'olive', 'mustard', 'camel', 'brown', 'orange', 'red', 'burgundy', 'violet'],
  dye: ['own', 'umber', 'chestnut', 'brown', 'dark', 'blond', 'platinum', 'auburn', 'ginger', 'pepper', 'silver', 'red', 'pink', 'violet', 'blue', 'green'],
  /** Of the beard, which is as the hair is until it is dyed another. */
  tint: ['same', 'own', 'umber', 'chestnut', 'brown', 'dark', 'blond', 'platinum', 'auburn', 'ginger', 'pepper', 'silver', 'red', 'pink', 'violet', 'blue', 'green'],
  /** Countries, from the lightest: where two measure alike they share a button, and those that measure as the person does have none. */
  tone: ['own', 'nl', 'gb', 'tr', 'sa', 'pk', 'in', 'za', 'sd', 'et', 'ng', 'mz'],
} as const

export type Choosable = keyof typeof CHOICES
export type MenChoice = { [K in Choosable]: (typeof CHOICES)[K][number] }
export type Face = MenChoice['face']

/** What there is a button for, in the order they stand in: each opens on pictures. */
export const KINDS = ['view', 'face', 'hair', 'beard', 'tone', 'headwear', 'glasses', 'mask', 'clothes', 'extra'] as const
export type Kind = (typeof KINDS)[number]
/** And what is a line of colours under the pictures of another thing. */
export const DOTS: Partial<Record<Kind, 'dye' | 'tint' | 'cloth'>> = { hair: 'dye', beard: 'tint', clothes: 'cloth' }

/**
 * What hair of each colour gives back, the gleam that has been through it, and how much of it has gone white. And the
 * dot on its button: what a head of it looks like in the light, for as they are written the first two are both black.
 */
export const DYES: Record<MenChoice['dye'], { color: string; glint: string; dot: string; white?: number }> = {
  own: { color: '#0d0b0b', glint: '#000000', dot: '#120f0f' },
  umber: { color: '#2e2118', glint: '#3b2417', dot: '#301d14' },
  chestnut: { color: '#3b2517', glint: '#5c3720', dot: '#633d25' },
  brown: { color: '#43301f', glint: '#6f4c2c', dot: '#7b5634' },
  dark: { color: '#5c4730', glint: '#8a6a42', dot: '#9e7a4e' },
  blond: { color: '#7d633f', glint: '#b18f5c', dot: '#cfa66b' },
  platinum: { color: '#ada191', glint: '#c9bfae', dot: '#ecd9be' },
  auburn: { color: '#3d180e', glint: '#7e3217', dot: '#803319' },
  ginger: { color: '#6d3d1d', glint: '#b4682c', dot: '#bf5c24' },
  pepper: { color: '#141213', glint: '#000000', dot: '#6e6d6d', white: 0.42 },
  silver: { color: '#8f8f8f', glint: '#a4a5a8', dot: '#b0b2b9' },
  red: { color: '#4a0a0e', glint: '#b0161c', dot: '#b0161d' },
  pink: { color: '#80405a', glint: '#d96f98', dot: '#ef79a8' },
  violet: { color: '#2c1840', glint: '#7440ac', dot: '#713ea7' },
  blue: { color: '#111f45', glint: '#2a58bc', dot: '#2a54b6' },
  green: { color: '#12301f', glint: '#2a8a4c', dot: '#2a844b' },
}

/** What clothes can be dyed: colours that cloth is sold in. */
export const CLOTHS: Record<Exclude<MenChoice['cloth'], 'own'>, string> = {
  white: '#eceae4',
  cream: '#d9ccb1',
  grey: '#84878c',
  black: '#17181b',
  navy: '#1e2a47',
  blue: '#2f559c',
  sky: '#8fb2d1',
  teal: '#1f6465',
  green: '#2a5d3f',
  olive: '#5d6038',
  mustard: '#b98a2c',
  camel: '#b08a5e',
  brown: '#5a3d2b',
  orange: '#c05a26',
  red: '#a3202a',
  burgundy: '#591a26',
  violet: '#57407c',
}

/** How much light the skin of the inner arm gives back at 685 nm, per cent: means of published measurements (README → The /men page). */
const REFLECTS: Record<Exclude<MenChoice['tone'], 'own'>, number> = { nl: 67.37, gb: 62.4, tr: 58.8, sa: 53.6, pk: 49.2, in: 46.7, za: 42.5, sd: 35.5, et: 32.6, ng: 27.8, mz: 19.45 }

/** What the skin's own colour is multiplied by to be as light as that: blue goes with melanin faster than green, and green than red. */
export function toneOf(tone: MenChoice['tone']): [number, number, number] {
  if (tone === 'own') return [1, 1, 1]
  // The portrait's own skin would measure 55.7.
  const y = 1.2 * Math.log(REFLECTS[tone] / 55.7)
  return [Math.exp(y), Math.exp(y > 0 ? 1.25 * y : 1.42 * y + 0.2 * y * y), Math.exp(y > 0 ? 1.58 * y : 1.94 * y + 0.55 * y * y)]
}

/** Hair and beards that lie on what is worn on the shoulders. */
export const FALLS = new Set<MenChoice['hair'] | MenChoice['beard']>(['flow', 'mullet', 'long', 'wavy', 'half', 'tail', 'dreads', 'braids', 'ducktail', 'garibaldi', 'natural'])

/** What the page opens with: the first of each, or what its owner has kept for everybody (lib/look.ts). */
let base = Object.fromEntries(Object.entries(CHOICES).map(([what, all]) => [what, all[0]])) as MenChoice
let choice = base
const listeners = new Set<() => void>()
/** The page, which shows more than what was chosen. Nobody who sees to a choice listens for that: one that failed would wake itself, for ever. */
const watching = new Set<() => void>()

export const menChoice = () => choice
export const menBase = () => base
/** From now on this is how it was, wherever it is looked at from; and it is so. */
export function setMenBase(next: MenChoice) {
  base = { ...next, view: base.view }
  choice = { ...base, view: choice.view }
  undone = null
  watching.forEach((tell) => tell())
}
/** The face that is made: behind something stiff the tongue stays in. */
export const menFace = ({ face, mask } = choice): MenChoice['face'] => (face === 'tongue' && (mask === 'respirator' || mask === 'plague') ? 'open' : face)

/** Masks with holes for the eyes, or panes, or a bar before the brow: nobody has glasses on with them. */
const OVER_EYES = new Set<MenChoice['mask']>(['shield', 'carnival', 'half', 'plague'])

export function chooseMen(change: Partial<MenChoice>) {
  // Other clothes come in their own colour, as their picture shows them.
  choice = { ...choice, ...(change.clothes && change.clothes !== choice.clothes && { cloth: 'own' }), ...change }
  // Of the two, what was chosen last stays.
  if (choice.glasses !== 'none' && OVER_EYES.has(choice.mask)) choice = { ...choice, [change.glasses ? 'mask' : 'glasses']: 'none' }
  // Nobody has headphones on and others besides.
  if (choice.headwear === 'headphones' && (choice.extra === 'buds' || choice.extra === 'necked')) choice = { ...choice, [change.extra ? 'headwear' : 'extra']: 'none' }
  for (const set of [listeners, watching]) set.forEach((tell) => tell())
}

export function onMenChoice(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

function onMenShown(listener: () => void) {
  watching.add(listener)
  return () => void watching.delete(listener)
}

export const useMenChoice = () => useSyncExternalStore(onMenShown, menChoice)

/** What a hand can do to the person, and a button for whoever does not drag: none of it is a choice, for it leaves off where it likes. */
export const DEEDS = {
  hair: ['aside', 'ruffle', 'comb'],
  headwear: ['tilt', 'toss'],
  glasses: ['slide', 'toss'],
  mask: ['toss'],
  clothes: ['raise', 'wave', 'lower'],
} as const satisfies Partial<Record<Kind, readonly string[]>>
export type Handled = keyof typeof DEEDS
/** What is not there, or stays as it is whatever a hand does: hair that is shorn or tied. */
const FIRM: readonly string[] = ['none', 'bald', 'buzz', 'bun', 'tail', 'braids']
export const handled = (what: Kind, { [what]: value }: MenChoice): what is Handled => what in DEEDS && !FIRM.includes(value)
export type Deed = (typeof DEEDS)[Handled][number]
/** The last is no button's: everything is picked up and combed. */
export type Done = Deed | 'tidy'
const doers = new Set<(deed: Done, what?: Handled) => boolean>()
/** Says whether it could be done: a hat that is still being made is not on yet. */
export const doMen = (deed: Done, what?: Handled) => [...doers].map((does) => does(deed, what)).some(Boolean)
export function onMenDeed(does: (deed: Done, what?: Handled) => boolean) {
  doers.add(does)
  return () => void doers.delete(does)
}
/** Whether hands have left anything otherwise than the page opened with it, or than it was cut or put on since. */
let touched = false
export const touchedMen = () => touched
export function setMenTouched(now: boolean) {
  if (now === touched) return
  touched = now
  watching.forEach((tell) => tell())
}

/** But for where they are looked at from; and a colour for no beard is seen by nobody. */
const chosen = () => (Object.keys(base) as Choosable[]).some((what) => what !== 'view' && choice[what] !== base[what] && !(what === 'tint' && choice.beard === 'none' && base.beard === 'none'))
/** Whether the person is as the page opened with them, wherever they are looked at from. */
const asTheyAre = () => !touched && !chosen()
export const useAsTheyAre = () => useSyncExternalStore(onMenShown, asTheyAre)
/** What was undone last. */
let undone: MenChoice | null = null
export const wasUndone = () => undone !== null
/** Undoes all that was chosen; and pressed again, that: it is many choices, and one button among others. What hands have done is not brought back, and undoing only that forgets no choices. */
export function resetMen() {
  const next = asTheyAre() ? undone : base
  if (next !== base) undone = null
  else if (chosen()) undone = choice
  doMen('tidy')
  if (next) chooseMen({ ...next, view: choice.view })
}

const sheets = new Set<() => void>()
/** The sheet with the choices is higher now, or lower: what stands over it has less room, or more. */
export const tellMenSheet = () => sheets.forEach((tell) => tell())
export function onMenSheet(listener: () => void) {
  sheets.add(listener)
  return () => void sheets.delete(listener)
}

/** Who is still at work on what was chosen last. */
const waiting = new Set<string>()
export function setMenWaiting(who: string, busy: boolean) {
  if (busy === waiting.has(who)) return
  waiting[busy ? 'add' : 'delete'](who)
  watching.forEach((tell) => tell())
}
export const menWaits = (who: string) => waiting.has(who)
export const useMenWaiting = () => useSyncExternalStore(onMenShown, () => waiting.size > 0)
/** Resolves once nobody is, or nobody but `one`. */
export const menSettled = (one?: string) =>
  new Promise<void>((resolve) => {
    const look = () => {
      if ([...waiting].some((who) => who !== one)) return
      watching.delete(look)
      resolve()
    }
    watching.add(look)
    look()
  })
