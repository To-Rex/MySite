import { useState } from 'react'
import { useI18n } from '@/i18n/context'
import { CHOICES, chooseMen, useMenChoice, useMenWaiting, type Choosable } from '@/lib/men'
import { cn } from '@/lib/cn'

const WHAT = Object.keys(CHOICES) as Choosable[]

const chip = 'inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-sm whitespace-nowrap transition-colors duration-200'

/** What can be changed about the person: one thing at a time, as a row of chips under a thumb or a column beside the portrait. */
export function MenWardrobe() {
  const { t } = useI18n()
  const choice = useMenChoice()
  const [open, setOpen] = useState<Choosable>('face')
  const waiting = useMenWaiting()
  const { name, of } = t.men.choose[open]

  return (
    <div className="men-wardrobe pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] landscape:inset-x-auto landscape:top-16 landscape:right-[max(1.25rem,env(safe-area-inset-right),calc(50vw-39rem))] landscape:justify-center landscape:pb-0">
      {WHAT.length > 1 && (
        <div className="men-row glass pointer-events-auto mx-4 rounded-full px-1.5 landscape:mx-0 landscape:max-w-64 landscape:flex-wrap landscape:justify-end landscape:rounded-3xl">
          {WHAT.map((what) => (
            <button
              key={what}
              type="button"
              aria-pressed={what === open}
              onClick={() => setOpen(what)}
              data-cursor="link"
              className={cn('min-h-11 px-3 text-sm whitespace-nowrap transition-colors duration-200', what === open ? 'text-fg underline decoration-2 underline-offset-8' : 'text-fg-2 hover:text-fg')}
            >
              {t.men.choose[what].name}
            </button>
          ))}
        </div>
      )}
      <fieldset key={open} aria-busy={waiting} className="men-choices min-w-0">
        <legend className="sr-only">{name}</legend>
        <div className="men-row pointer-events-auto gap-1.5 px-4 landscape:flex-col landscape:items-end landscape:px-0">
          {CHOICES[open].map((value) => (
            <label key={value} data-cursor="link" className={cn(chip, 'glass text-fg-2 hover:text-fg has-checked:bg-fg has-checked:text-bg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent')}>
              <input type="radio" name={open} value={value} checked={choice[open] === value} onChange={() => chooseMen({ [open]: value })} className="sr-only" />
              {(of as Record<string, string>)[value]}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  )
}
