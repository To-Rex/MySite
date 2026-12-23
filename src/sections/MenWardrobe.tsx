import { useState } from 'react'
import { useI18n } from '@/i18n/context'
import { CHOICES, chooseMen, useMenChoice, useMenWaiting, type Choosable } from '@/lib/men'
import { cn } from '@/lib/cn'
import { prefersReducedMotion } from '@/hooks/useReducedMotion'

const WHAT = Object.keys(CHOICES) as Choosable[]

const chip = 'inline-flex min-h-11 cursor-pointer items-center rounded-full px-4 text-sm whitespace-nowrap transition-colors duration-200'

/** On a phone the rows run off its side: what is pressed there comes to the middle. */
const toMiddle = (button: Element) => button.scrollIntoView({ inline: 'center', block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
/** And a row that opens does so at what was chosen in it. */
const atChosen = (row: Element | null) => row?.querySelector(':checked')?.parentElement!.scrollIntoView({ inline: 'center', block: 'nearest' })

/** What can be changed about the person: one thing at a time, as a row of chips under a thumb or a column beside the portrait. In a low window both rows are one. */
export function MenWardrobe() {
  const { t } = useI18n()
  const choice = useMenChoice()
  const [open, setOpen] = useState<Choosable>('face')
  const waiting = useMenWaiting()
  const { name, of } = t.men.choose[open]

  return (
    <div className="men-wardrobe pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] landscape:flex-row beside:inset-x-auto beside:top-16 beside:right-[max(1.25rem,env(safe-area-inset-right),calc(50vw-39rem))] beside:flex-col beside:justify-center beside:pb-0">
      {WHAT.length > 1 && (
        <div className="men-row glass pointer-events-auto mx-4 rounded-full pr-9 pl-1.5 landscape:mr-0 landscape:flex-1 beside:mx-0 beside:pr-1.5 beside:max-w-64 beside:flex-none beside:flex-wrap beside:justify-end beside:rounded-3xl">
          {WHAT.map((what) => (
            <button
              key={what}
              type="button"
              aria-pressed={what === open}
              onClick={(event) => {
                toMiddle(event.currentTarget)
                setOpen(what)
              }}
              data-cursor="link"
              className={cn('min-h-11 px-3 text-sm whitespace-nowrap transition-colors duration-200', what === open ? 'text-fg underline decoration-2 underline-offset-8' : 'text-fg-2 hover:text-fg')}
            >
              {t.men.choose[what].name}
            </button>
          ))}
        </div>
      )}
      <fieldset key={open} ref={atChosen} aria-busy={waiting} className="men-choices min-w-0 landscape:flex-1 beside:flex-none">
        <legend className="sr-only">{name}</legend>
        <div className="men-row pointer-events-auto gap-1.5 pr-10 pl-4 beside:flex-col beside:items-end beside:px-0">
          {CHOICES[open].map((value) => (
            <label key={value} data-cursor="link" className={cn(chip, 'glass text-fg-2 hover:text-fg has-checked:bg-fg has-checked:text-bg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent')}>
              <input
                type="radio"
                name={open}
                value={value}
                checked={choice[open] === value}
                onChange={(event) => {
                  toMiddle(event.currentTarget.parentElement!)
                  chooseMen({ [open]: value })
                }}
                className="sr-only"
              />
              {(of as Record<string, string>)[value]}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  )
}
