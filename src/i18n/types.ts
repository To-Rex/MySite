import type { Dance, TRICKS } from '@/lib/acts'
import type { Outcome } from '@/lib/look'
import type { Choosable, Deed, MenChoice } from '@/lib/men'
import type { Trouble } from '@/lib/voice'
/**
 * In switcher order. `oz` — Uzbek in the new 28-letter Latin alphabet, derived
 * from `uz` by `newLatin.ts` rather than translated — is the default and comes
 * first; `uz` is the same Uzbek in the 1995 alphabet.
 */
export const LANGUAGES = ['oz', 'uz', 'en', 'de', 'ru'] as const
export type Language = (typeof LANGUAGES)[number]
export const DEFAULT_LANGUAGE: Language = 'oz'

/** What the compact switcher shows; `oz` is spelled in its own alphabet. */
export const LANGUAGE_LABELS: Record<Language, string> = { uz: 'UZ', oz: 'ÖZ', en: 'EN', de: 'DE', ru: 'RU' }

export type TechId =
  | 'flutter'
  | 'dart'
  | 'python'
  | 'fastapi'
  | 'postgresql'
  | 'react'
  | 'typescript'
  | 'git'
  | 'github'

export type TechGroupId = 'mobile' | 'backend' | 'web' | 'tools'

export type ProjectId =
  | 'mx-agent'
  | 'mx-delivery'
  | 'mx-supervisor'
  | 'mx-nasiya'
  | 'xms-hotel'
  | 'xavsiz-shahar'
  | 'torex-local-storage'

export type ProjectStatus = 'live' | 'in-progress' | 'concept' | 'archived'
export type ProjectCategory = 'mobile' | 'platform' | 'library' | 'tool' | 'web' | 'other'

export type BuildingId = 'mobile' | 'offline' | 'devtools' | 'backend' | 'ai' | 'storage'

export interface ProjectCopy {
  tagline: string
  /** Full description — leave empty string if not yet known (UI shows a pending note). */
  description: string
}

/**
 * Every language implements this shape. The type is the contract that guarantees
 * no string is left untranslated.
 */
export interface Dictionary {
  meta: {
    title: string
    description: string
    ogTitle: string
    ogDescription: string
    keywords: string[]
    jobTitle: string
  }
  common: {
    name: string
    role: string
    statement: string
    location: string
    profession: string
    skipToContent: string
    menu: string
    close: string
    back: string
    loading: string
    comingSoon: string
    newTab: string
    scroll: string
    year: string
    soundOn: string
    soundOff: string
  }
  a11y: {
    mainNav: string
    toggleThemeToLight: string
    toggleThemeToDark: string
    languageSwitcher: string
    openMenu: string
    closeMenu: string
    heroSculpture: string
    techUniverse: string
    socialLinks: string
    contributionGraph: string
    githubAvatar: string
    projectVisual: string
    copyEmail: string
    closeDialog: string
    backToTop: string
  }
  nav: {
    home: string
    about: string
    philosophy: string
    skills: string
    projects: string
    contact: string
  }
  loader: {
    greeting: string
    sub: string
  }
  hero: {
    eyebrow: string
    firstName: string
    lastName: string
    role: string
    statement: string
    ctaProjects: string
    ctaContact: string
    scrollHint: string
    metaLocation: string
    metaProfession: string
    metaSince: string
  }
  about: {
    label: string
    title: string
    paragraphs: string[]
    facts: {
      born: { label: string; value: string }
      profession: { label: string; value: string }
      education: { label: string; value: string }
      location: { label: string; value: string }
    }
    principlesTitle: string
    principles: { title: string; text: string }[]
    marquee: string[]
  }
  philosophy: {
    label: string
    words: string[]
    closing: string
    note: string
  }
  skills: {
    label: string
    title: string
    subtitle: string
    hintDesktop: string
    hintTouch: string
    core: string
    groups: Record<TechGroupId, string>
    items: Record<TechId, { role: string; description: string }>
  }
  building: {
    label: string
    title: string
    subtitle: string
    status: string
    items: Record<BuildingId, { title: string; text: string }>
  }
  projects: {
    label: string
    title: string
    subtitle: string
    open: string
    github: string
    demo: string
    techLabel: string
    statusLabel: string
    categoryLabel: string
    descriptionPending: string
    placeholderNote: string
    statuses: Record<ProjectStatus, string>
    categories: Record<ProjectCategory, string>
    items: Record<ProjectId, ProjectCopy>
  }
  github: {
    label: string
    title: string
    subtitle: string
    loading: string
    error: string
    viewProfile: string
    stats: {
      repos: string
      followers: string
      stars: string
      contributions: string
      since: string
    }
    languagesTitle: string
    languagesNote: string
    recentTitle: string
    contributionsTitle: string
    contributionsTotal: string
    updated: string
    fork: string
    noDescription: string
    lessMore: [string, string]
  }
  presence: {
    label: string
    title: string
    subtitle: string
    platforms: {
      github: { name: string; text: string }
      instagram: { name: string; text: string }
      telegram: { name: string; text: string }
    }
  }
  contact: {
    label: string
    title: string
    subtitle: string
    emailLabel: string
    copy: string
    copied: string
    channels: {
      telegram: string
      instagram: string
      github: string
      email: string
    }
    closing: string
  }
  footer: {
    rights: string
    tagline: string
    top: string
    nav: string
    connect: string
    preferences: string
    /** The credits for the walk's cars: headings for the models other people made and for the photographs the rest were made from, "by" before an author, and what was changed. */
    models: string
    photographs: string
    by: string
    changed: string
  }
  theme: {
    label: string
    dark: string
    light: string
  }
  language: {
    label: string
    names: Record<Language, string>
  }
  notFound: {
    metaTitle: string
    metaDescription: string
    code: string
    title: string
    text: string
    home: string
    roar: string
    hint: string
    pathLabel: string
    sceneLabel: string
  }
  /** The portrait at /men, which nothing on the site links to. */
  men: {
    metaTitle: string
    metaDescription: string
    hint: string
    loading: string
    failed: string
    sceneLabel: string
    credit: string
    /** Undoes all that was chosen, and undoes that. */
    reset: string
    redo: string
    /** Puts away the buttons and pictures there are to choose from, and brings them back. */
    hide: string
    show: string
    /** The owner keeps the portrait as it stands for everybody, with a password. `busy` and what is after it say how that goes. */
    save: { open: string; title: string; note: string; password: string; keep: string } & Record<'busy' | Outcome, string>
    /** `note` is there while the browser asks for the microphone. */
    talk: { start: string; stop: string; note: string; calling: string; listening: string; thinking: string; trouble: Record<Trouble, string> }
    /** What it can be asked to do with arms and legs. */
    moves: { name: string; stop: string; do: Record<Dance | (typeof TRICKS)[number] | 'stand', string> }
    /** What the skin tones are. */
    toneNote: string
    /** What can be done to the person by hand: the buttons that do the same, what they are together, and what a screen reader is told was done. */
    hands: { name: string; do: Record<Deed, string>; did: Record<Deed, string> }
    /**
     * What can be changed about the person, by the names lib/men.ts has for it. A button is 51 px wide on many
     * phones: a longer word has a soft hyphen in it, for browsers know where to break one in few of these languages.
     */
    choose: { [K in Choosable]: { name: string; of: Record<MenChoice[K], string> } }
  }
  cursor: {
    /** Over something that a hand can take hold of. */
    hold: string
    open: string
    view: string
    drag: string
    explore: string
  }
  /** The long walk: the pinned 3D scene after the hero, and the line under each era of it. */
  evolution: {
    title: string
    /** What a screen reader is told the section is. */
    label: string
    eras: Record<'fire' | 'hunt' | 'field' | 'city' | 'now', { label: string; line: string }>
  }
}
