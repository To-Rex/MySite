import { flushSync } from 'react-dom'
import { useI18n } from '@/i18n/context'
import { DEEDS, doMen, type Deed, type Handled } from '@/lib/men'

/** Drawn like the kinds of things there are to choose from (MenWardrobe.tsx). */
const DRAWN: Record<Deed, string> = {
  aside: 'M4 15c2-6.500 8-9 14.500-7M15 4.200 19 8l-4.600 3M5 19.500c1.500-4 4-6 7.500-6.500',
  ruffle: 'M4 18c.5-6 1.800-9 3.200-9 1.600 0 .6 5 2.300 5S11 5 12.500 5s1.200 9 3 9 .6-4 2.100-4c1.300 0 2.200 3.500 2.400 8',
  comb: 'M3.500 7.500h17V12h-17ZM6 12v5M9 12v5M12 12v5M15 12v5M18 12v5',
  tilt: 'M4.500 15.500a8 8 0 0 1 13.800-7.300M18.800 3.800v4.700h-4.700M7 19.800l11-3.600',
  toss: 'M12 15V4.500M7.500 9 12 4.500 16.500 9M5 19.500h14',
  slide: 'M12 4.500V15M7.500 10.500 12 15l4.500-4.500M5 19.500h14',
  raise: 'M8 12.500V6.300a1.400 1.400 0 0 1 2.800 0V11M10.800 11V4.700a1.400 1.400 0 0 1 2.800 0V11M13.600 11V6a1.400 1.400 0 0 1 2.800 0v8.500c0 3.800-2.200 6-5.400 6-2.800 0-4.300-1.500-5.700-4L3.700 14c-.6-1.200 1-2.200 2-1.200L8 15',
  wave: 'M9.500 13V8a1.300 1.300 0 0 1 2.600 0v4M12.100 12V6.700a1.300 1.300 0 0 1 2.600 0V12M14.700 12V8a1.300 1.300 0 0 1 2.600 0v7c0 3.500-2 5.500-5 5.500-2.600 0-4-1.400-5.200-3.600L5.700 14.500c-.6-1.100.9-2 1.800-1.100l2 2M3.500 9.500C3.500 6.500 5 4.500 7 3.500M20.500 9.500c0-2.500-1-4.500-3-6',
  lower: 'M12 4.500v13M7 12.500l5 5 5-5',
}

/** What can be done to what is on, by a press: a hand does the same by dragging, and not everybody can. */
export function MenDeeds({ of: what, onDone }: { of: Handled; onDone: (deed: Deed) => void }) {
  const { t } = useI18n()
  return (
    <div role="group" aria-label={t.men.hands.name} className="men-deeds">
      {DEEDS[what].map((deed) => (
        <button
          key={deed}
          type="button"
          onClick={({ currentTarget }) => {
            flushSync(() => {
              if (doMen(deed, what)) onDone(deed)
            })
            // A hat that is thrown away takes its buttons with it: whoever was on one of them is on what is chosen now.
            if (!currentTarget.isConnected) document.querySelector<HTMLInputElement>('.men-choices :checked')?.focus()
          }}
          data-cursor="link"
        >
          <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable={false}>
            <path d={DRAWN[deed]} />
          </svg>
          <span>{t.men.hands.do[deed]}</span>
        </button>
      ))}
    </div>
  )
}
