import { ERAS, type Era } from '@/lib/evolution'

/**
 * A picture of each era of the long walk, taken from the walk itself
 * (`npm run stills`), for a wide window and for a phone. A reader who gets
 * there before the scene is ready is looking at one of these, not at the dark.
 */
const files = import.meta.glob<string>('../assets/walk/*.webp', { eager: true, import: 'default', query: '?url' })
const file = (era: Era, shape: 'wide' | 'tall'): string => files[`../assets/walk/${era}-${shape}.webp`] ?? ''

export const WALK_STILLS = Object.fromEntries(ERAS.map((era) => [era, { wide: file(era, 'wide'), tall: file(era, 'tall') }])) as Record<Era, { wide: string; tall: string }>
