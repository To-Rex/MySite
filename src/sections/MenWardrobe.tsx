import { useEffect, useRef, useState } from 'react'
import { useI18n } from '@/i18n/context'
import { CHOICES, chooseMen, useMenChoice, useMenWaiting, type Choosable } from '@/lib/men'
import { menChoicePicture } from '@/lib/menFiles'
import { cn } from '@/lib/cn'
import { prefersReducedMotion } from '@/hooks/useReducedMotion'

const WHAT = Object.keys(CHOICES) as Choosable[]

/** A line drawing of each, on a sheet of 24 by 24 like the site's other icons. */
const DRAWN: Record<Choosable, string> = {
  view: 'M3.5 8V5.5a2 2 0 0 1 2-2H8M16 3.5h2.5a2 2 0 0 1 2 2V8M20.5 16v2.5a2 2 0 0 1-2 2H16M8 20.5H5.5a2 2 0 0 1-2-2V16M12 12a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2ZM7.2 17.2c.5-2.1 2.4-3.4 4.8-3.4s4.3 1.3 4.8 3.4',
  face: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.2 14.2c.9 1.5 2.2 2.3 3.8 2.3s2.9-.8 3.8-2.3M9 9.3v.7M15 9.3v.7',
  hair: 'M6.5 12.5c0 5 2.3 8.5 5.5 8.5s5.5-3.5 5.5-8.5M5.2 13C3.6 7.2 6.6 3 11.5 3c5.2 0 8.6 3.6 7.3 10-1-1.2-1.5-2.6-1.7-4.2-3 1.4-6.4 1.3-9 .2-.7 1.5-1.6 2.9-2.9 4Z',
  headwear: 'M6.8 14.5 7.9 7c.3-1.9 1.5-2.7 2.9-2.3.8.2 1.6.2 2.4 0 1.4-.4 2.6.4 2.9 2.3l1.1 7.5M7.2 11.6c3 1 6.6 1 9.6 0M2.5 13.8c2 3.2 5.3 4.7 9.5 4.7s7.5-1.5 9.5-4.7c-2.6 1.2-5.8 1.7-9.5 1.7s-6.9-.5-9.5-1.7Z',
  glasses: 'M6.5 16.5a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4ZM17.5 16.5a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4ZM10.1 12c1.1-.9 2.7-.9 3.8 0M2.8 12.5 4 8M21.2 12.5 20 8',
  mask: 'M6 8.5c2.2-.3 4-1.2 6-2 2 .8 3.8 1.7 6 2v4.8c0 3.2-3 5.2-6 5.2s-6-2-6-5.2ZM6 9.5c-2.3-.4-3.5.5-3.5 2.2S4 14.6 6.2 14.7M18 9.5c2.3-.4 3.5.5 3.5 2.2S20 14.6 17.8 14.7M9 11.3h6M9 14.2h6',
  clothes: 'M9 3.8 4.2 6 2.5 10.8l3.3 1V20h12.4v-8.2l3.3-1L19.8 6 15 3.8c-.4 1.7-1.5 2.5-3 2.5s-2.6-.8-3-2.5Z',
}

/** On a phone the pictures run off its side: the one pressed there comes to the middle. */
const toMiddle = (button: Element) => button.scrollIntoView({ inline: 'center', block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
/** And a row that opens does so at what was chosen in it. */
const atChosen = (row: Element | null) => row?.querySelector(':checked')?.parentElement!.scrollIntoView({ inline: 'center', block: 'nearest' })

/** What can be changed about the person, all of it in sight, and the portrait with each of the things there are to choose: under a thumb or beside the portrait. */
export function MenWardrobe() {
  const { t } = useI18n()
  const choice = useMenChoice()
  const [open, setOpen] = useState<Choosable>('hair')
  const waiting = useMenWaiting()
  const { name, of } = t.men.choose[open]

  // The pictures of what is not open yet, so that they are there when it is.
  useEffect(() => {
    for (const what of WHAT) Object.assign(new Image(), { fetchPriority: 'low', src: menChoicePicture(what) })
  }, [])

  // From near nothing is seen of the clothes but a collar: the camera steps back for them, and comes again after them, unless it was sent elsewhere.
  const steppedBack = useRef(false)
  useEffect(() => {
    if (choice.view !== 'waist') steppedBack.current = false
  }, [choice.view])
  const turnTo = (what: Choosable) => {
    setOpen(what)
    if (what === 'clothes' && choice.view === 'near') {
      steppedBack.current = true
      chooseMen({ view: 'waist' })
    } else if (steppedBack.current && what !== 'clothes' && what !== 'view') {
      steppedBack.current = false
      chooseMen({ view: 'near' })
    }
  }

  return (
    <div className="men-wardrobe pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col gap-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] landscape:flex-row landscape:items-end beside:top-16 beside:left-auto beside:flex-col beside:items-stretch beside:justify-center beside:gap-3 beside:pb-0">
      <div className="glass pointer-events-auto mx-3 flex rounded-3xl p-1 landscape:mr-0 landscape:flex-1 beside:mx-0 beside:flex-none beside:flex-wrap beside:justify-center">
        {WHAT.map((what) => (
          <button
            key={what}
            type="button"
            aria-pressed={what === open}
            onClick={() => turnTo(what)}
            data-cursor="link"
            className={cn(
              'flex min-h-11 min-w-8 flex-auto flex-col items-center gap-0.5 rounded-[1.25rem] py-1 text-[0.65rem] leading-tight hyphens-auto max-[340px]:text-[0.6rem] transition-colors duration-200 beside:min-h-14 beside:min-w-0 beside:flex-none beside:basis-1/4 beside:py-2 beside:text-[0.7rem]',
              what === open ? 'bg-fg text-bg forced-colors:underline' : 'hover:bg-fg/6',
            )}
          >
            <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable={false}>
              <path d={DRAWN[what]} />
            </svg>
            {t.men.choose[what].name}
          </button>
        ))}
      </div>
      {/* As tall beside the portrait whatever is open, so that the buttons over it stay where they are. */}
      <fieldset key={open} ref={atChosen} aria-busy={waiting} className="men-choices min-w-0 landscape:flex-1 beside:aspect-4/5 beside:flex-none">
        <legend className="sr-only">{name}</legend>
        <div className="men-row pointer-events-auto gap-2 px-4 py-1 beside:p-0">
          {CHOICES[open].map((value, i, { length }) => (
            <label key={value} data-cursor="link" className="men-tile first:ml-auto last:mr-auto beside:mx-0!">
              <input
                type="radio"
                name={open}
                value={value}
                checked={choice[open] === value}
                onChange={(event) => {
                  toMiddle(event.currentTarget.parentElement!)
                  chooseMen({ [open]: value })
                }}
              />
              <img src={menChoicePicture(open)} alt="" style={{ objectPosition: `${(100 * i) / (length - 1)}% 0` }} />
              <span>{(of as Record<string, string>)[value]}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  )
}
