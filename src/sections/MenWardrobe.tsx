import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { useI18n } from '@/i18n/context'
import { CHOICES, CLOTHS, DOTS, DYES, KINDS, chooseMen, handled, tellMenSheet, useMenChoice, useMenWaiting, type Deed, type Kind, type MenChoice } from '@/lib/men'
import { menChoicePicture } from '@/lib/menFiles'
import { cn } from '@/lib/cn'
import { prefersReducedMotion } from '@/hooks/useReducedMotion'
import { MenDeeds } from '@/sections/MenDeeds'

/** A line drawing of each, on a sheet of 24 by 24 like the site's other icons. */
const DRAWN: Record<Kind, string> = {
  view: 'M3.5 8V5.5a2 2 0 0 1 2-2H8M16 3.5h2.5a2 2 0 0 1 2 2V8M20.5 16v2.5a2 2 0 0 1-2 2H16M8 20.5H5.5a2 2 0 0 1-2-2V16M12 12a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2ZM7.2 17.2c.5-2.1 2.4-3.4 4.8-3.4s4.3 1.3 4.8 3.4',
  face: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.2 14.2c.9 1.5 2.2 2.3 3.8 2.3s2.9-.8 3.8-2.3M9 9.3v.7M15 9.3v.7',
  hair: 'M6.5 12.5c0 5 2.3 8.5 5.5 8.5s5.5-3.5 5.5-8.5M5.2 13C3.6 7.2 6.6 3 11.5 3c5.2 0 8.6 3.6 7.3 10-1-1.2-1.5-2.6-1.7-4.2-3 1.4-6.4 1.3-9 .2-.7 1.5-1.6 2.9-2.9 4Z',
  beard: 'M12 9.3c-1.4-1.3-3.4-1.2-4.4.3-.8 1.2-1.9 1.6-3.1 1.2.7 2.2 3.6 3 5.7 1.7.7-.4 1.3-1 1.8-1.8.5.8 1.1 1.4 1.8 1.8 2.1 1.3 5 .5 5.7-1.7-1.2.4-2.3 0-3.1-1.2-1-1.5-3-1.6-4.4-.3ZM8.3 15.5c.4 3 1.8 5 3.7 5s3.3-2 3.7-5c-2.3-1.1-5.1-1.1-7.4 0Z',
  tone: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 3v18M12 7.5h7.6M12 12h9M12 16.5h7.6',
  headwear: 'M6.8 14.5 7.9 7c.3-1.9 1.5-2.7 2.9-2.3.8.2 1.6.2 2.4 0 1.4-.4 2.6.4 2.9 2.3l1.1 7.5M7.2 11.6c3 1 6.6 1 9.6 0M2.5 13.8c2 3.2 5.3 4.7 9.5 4.7s7.5-1.5 9.5-4.7c-2.6 1.2-5.8 1.7-9.5 1.7s-6.9-.5-9.5-1.7Z',
  glasses: 'M6.5 16.5a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4ZM17.5 16.5a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4ZM10.1 12c1.1-.9 2.7-.9 3.8 0M2.8 12.5 4 8M21.2 12.5 20 8',
  mask: 'M6 8.5c2.2-.3 4-1.2 6-2 2 .8 3.8 1.7 6 2v4.8c0 3.2-3 5.2-6 5.2s-6-2-6-5.2ZM6 9.5c-2.3-.4-3.5.5-3.5 2.2S4 14.6 6.2 14.7M18 9.5c2.3-.4 3.5.5 3.5 2.2S20 14.6 17.8 14.7M9 11.3h6M9 14.2h6',
  clothes: 'M9 3.8 4.2 6 2.5 10.8l3.3 1V20h12.4v-8.2l3.3-1L19.8 6 15 3.8c-.4 1.7-1.5 2.5-3 2.5s-2.6-.8-3-2.5Z',
  extra: 'M4.5 14.5v-2a7.5 7.5 0 0 1 15 0v2M4.5 13.5h1.2c.8 0 1.4.6 1.4 1.4v3.6c0 .8-.6 1.4-1.4 1.4-1.6 0-2.7-1.2-2.7-2.9v-1.8c0-.9.6-1.7 1.5-1.7ZM19.5 13.5h-1.2c-.8 0-1.4.6-1.4 1.4v3.6c0 .8.6 1.4 1.4 1.4 1.6 0 2.7-1.2 2.7-2.9v-1.8c0-.9-.6-1.7-1.5-1.7Z',
}

/** As it is said: where it can be broken is for the eye. */
const said = (word: string) => word.replaceAll('\u00AD', '')

/** What a dot looks like. A ring of the hair's colour is a beard that has that one, whatever it is; and one of two halves, clothes as they come. */
function dot(what: 'dye' | 'tint' | 'cloth', value: string, choice: MenChoice): CSSProperties {
  if (value === 'same') return { border: `5px solid ${DYES[choice.dye].dot}`, boxShadow: '0 0 0 1px #767676' }
  if (what !== 'cloth') return { background: DYES[value as keyof typeof DYES].dot }
  return { background: value === 'own' ? 'linear-gradient(135deg, #e4e4e4 50%, #4a4d55 50%)' : CLOTHS[value as keyof typeof CLOTHS] }
}

/** The colours of the thing whose pictures they are under: hair of one looks as hair of another does, so a dot says as much as a picture would. */
function Colours({ of: what, choice }: { of: 'dye' | 'tint' | 'cloth'; choice: MenChoice }) {
  const { t } = useI18n()
  const { name, of } = t.men.choose[what]
  const all = CHOICES[what]
  const names = of as Record<string, string>
  return (
    // More than twelve do not go on one line of the smallest phones.
    <fieldset className="men-colours" style={{ '--across': all.length > 12 ? Math.ceil(all.length / 2) : all.length } as CSSProperties}>
      <legend className="sr-only">{name}</legend>
      {all.map((value) => (
        <label key={value} title={names[value]} data-cursor="link">
          <input type="radio" name={what} value={value} checked={choice[what] === value} onChange={() => chooseMen({ [what]: value })} />
          <i style={dot(what, value, choice)} />
          <span className="sr-only">{names[value]}</span>
        </label>
      ))}
      {/* Which of them it is, for whoever cannot tell by the dot. */}
      {choice[what] !== all[0] && (
        <p className="men-named" aria-hidden>
          {names[choice[what]]}
        </p>
      )}
    </fieldset>
  )
}

/** What can be changed about the person, all of it in sight, and the portrait with each of the things there are to choose: under a thumb or beside the portrait. The pictures can be put away, and the rest too. */
export function MenWardrobe() {
  const { t } = useI18n()
  const choice = useMenChoice()
  const [open, setOpen] = useState<Kind>('hair')
  /** Whether its pictures are. In a tall window they are half of it, and wait to be asked for. */
  const [spread, setSpread] = useState(() => !window.matchMedia('(orientation: portrait)').matches)
  const [shut, setShut] = useState(false)
  const much = shut ? 'shut' : spread ? 'all' : 'kinds'
  useLayoutEffect(tellMenSheet, [much])
  const waiting = useMenWaiting()
  const { name, of } = t.men.choose[open]
  const colour = DOTS[open]
  const chosen = choice[open]
  /** What was done last, and the how manieth thing that is: the same thing done again is said again. */
  const [did, setDid] = useState<{ deed: Deed; at: number } | null>(null)

  // Pictures that open do so at the one that was chosen, and what is chosen stays in sight, however it was: a line of colours can come in under it and take of its room.
  const pictures = useRef<HTMLFieldSetElement>(null)
  const opened = useRef<Kind>(null)
  useLayoutEffect(() => {
    if (much !== 'all') return void (opened.current = null)
    const still = opened.current !== open
    opened.current = open
    pictures.current!.querySelector(':checked')!.parentElement!.scrollIntoView({ block: still ? 'center' : 'nearest', behavior: still || prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [open, chosen, much])

  // The pictures of what is not open yet, one after another, so that they are there when it is. Not for whoever pays for each.
  useEffect(() => {
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
    let gone = false
    void (async () => {
      for (const kind of KINDS) {
        if (gone) return
        await new Promise((next) => Object.assign(new Image(), { onload: next, onerror: next, fetchPriority: 'low', src: menChoicePicture(kind) }))
      }
    })()
    return () => {
      gone = true
    }
  }, [])

  // From near nothing is seen of the clothes but a collar, and of a scarf no more: the camera steps back for them, and comes again after them, unless it was sent elsewhere.
  const steppedBack = useRef(false)
  useEffect(() => {
    if (choice.view !== 'waist') steppedBack.current = false
  }, [choice.view])
  const turnTo = (what: Kind) => {
    setSpread(what !== open || !spread)
    if (what === open && spread) return
    setOpen(what)
    const low = what === 'clothes' || what === 'extra'
    if (low && choice.view === 'near') {
      steppedBack.current = true
      chooseMen({ view: 'waist' })
    } else if (steppedBack.current && !low && what !== 'view') {
      steppedBack.current = false
      chooseMen({ view: 'near' })
    }
  }

  // Under a finger that draws it up or down it goes a step that way, as sheets on a phone do.
  const from = useRef<{ x: number; y: number }>(null)
  const drawn = {
    onPointerDown: ({ pointerType, clientX: x, clientY: y }: PointerEvent) => void (from.current = pointerType === 'mouse' ? null : { x, y }),
    onPointerCancel: () => void (from.current = null),
    onPointerUp: ({ clientX, clientY }: PointerEvent) => {
      if (!from.current) return
      const [x, y] = [clientX - from.current.x, clientY - from.current.y]
      from.current = null
      if (Math.abs(y) < 24 || Math.abs(y) < Math.abs(x)) return
      if (shut) setShut(y > 0)
      else if (y < 0 || spread) setSpread(y < 0)
      else setShut(true)
    },
  }

  return (
    <div className="men-wardrobe" data-much={much}>
      <button type="button" onClick={() => setShut(!shut)} data-cursor="link" className="men-fold" {...drawn}>
        <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable={false}>
          <path d="m5 9 7 6.5L19 9" />
        </svg>
        <span>{shut ? t.men.show : t.men.hide}</span>
      </button>
      <div className="men-kinds" {...drawn}>
        {KINDS.map((what) => (
          <button key={what} type="button" aria-expanded={spread && what === open} onClick={() => turnTo(what)} data-cursor="link" className={cn(spread && what === open ? 'bg-fg text-bg forced-colors:underline' : 'hover:bg-fg/6')}>
            <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable={false}>
              <path d={DRAWN[what]} />
            </svg>
            <span>{t.men.choose[what].name}</span>
          </button>
        ))}
      </div>
      <fieldset key={open} ref={pictures} aria-busy={waiting} className="men-choices">
        <legend className="sr-only">{name}</legend>
        <div className="men-row">
          {CHOICES[open].map((value, i, { length }) => (
            <label key={value} data-cursor="link" className="men-tile">
              <input
                type="radio"
                name={open}
                value={value}
                aria-label={said((of as Record<string, string>)[value]!)}
                checked={chosen === value}
                onChange={() => chooseMen({ [open]: value })}
              />
              <img src={menChoicePicture(open)} alt="" style={{ objectPosition: `${(100 * i) / (length - 1)}% 0` }} />
              <span>{(of as Record<string, string>)[value]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {colour && !(open === 'beard' && choice.beard === 'none') && <Colours of={colour} choice={choice} />}
      {open === 'tone' && <p className="men-note">{t.men.toneNote}</p>}
      {handled(open, choice) && <MenDeeds of={open} onDone={(deed) => setDid((last) => ({ deed, at: (last?.at ?? 0) + 1 }))} />}
      <p role="status" className="sr-only">
        {did && <span key={did.at}>{t.men.hands.did[did.deed]}</span>}
      </p>
    </div>
  )
}
