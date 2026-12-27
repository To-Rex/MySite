import { useEffect, useId, useRef, useState } from 'react'
import { useI18n } from '@/i18n/context'
import { DANCES, TRICKS, askFor, isDance, openSound, useDoing, type Act, type Dance } from '@/lib/acts'

type Move = Dance | (typeof TRICKS)[number] | 'stand'
/** Drawn like the kinds of things there are to choose from (MenWardrobe.tsx): somebody who does it. */
const DRAWN: Record<Move, string> = {
  lazgi: 'M12 6.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM12 8.5v6M12 9.5 7 8 5.5 3.5M12 9.5l5-1.5 1.5-4.5M12 14.5l-3 3 .5 4M12 14.5l3.5 2.5-1 4.5',
  polka: 'M12 6.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM12 8.5v6M12 9.5l-7 .5M12 9.5l7 .5M12 14.5 8 16l1.5 5M12 14.5l1 3.5-.5 3.5',
  modern: 'M13 6.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM12.5 8.5l-1 6M12.5 9.5l5 2 1.5-4M12.5 9.5 8 11.5l-3.5-2M11.5 14.5 8 17v4.5M11.5 14.5l4 2 .5 5',
  turn: 'M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM12 9v7M7.5 12.5C5 13.200 3.5 14.300 3.5 15.600 3.5 18 7.300 20 12 20s8.5-2 8.5-4.400c0-1.300-1.5-2.400-4-3.100M9.5 17.5 12 20l-2.5 2',
  sit: 'M9 6.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9 8.5v6.5h6v6M9 10.5l4.5 1.5M5.5 15H9v6.5M5.5 21.5V15',
  stand: 'M12 6.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM12 8.5v6.5M12 9.5 9 14M12 9.5l3 4.5M12 15l-1.5 6.5M12 15l1.5 6.5',
  tea: 'M4.5 10.5h15c0 4.5-3 7.5-7.5 7.5s-7.5-3-7.5-7.5ZM9.5 20.5h5M9.5 3.5c-1 1.5 1 2.5 0 4M14.5 3.5c-1 1.5 1 2.5 0 4',
  heart: 'M12 19.5S4.5 15 4.5 9.700A3.900 3.900 0 0 1 12 8a3.900 3.900 0 0 1 7.5 1.700C19.5 15 12 19.5 12 19.5Z',
  wave: 'M9.5 13V8a1.300 1.300 0 0 1 2.600 0v4M12.100 12V6.700a1.300 1.300 0 0 1 2.600 0V12M14.700 12V8a1.300 1.300 0 0 1 2.600 0v7c0 3.5-2 5.5-5 5.5-2.600 0-4-1.400-5.200-3.600L5.700 14.5c-.6-1.100.9-2 1.800-1.100l2 2M3.5 9.5C3.5 6.5 5 4.5 7 3.5M20.5 9.5c0-2.5-1-4.5-3-6',
  thumb: 'M4.5 10.5H8v9H4.5ZM8 11l3.5-7.5c1.5 0 2.300 1 2 2.600l-.6 3.400h5c1.200 0 2 1 1.700 2.200l-1.400 6a2.300 2.300 0 0 1-2.200 1.800H8',
  clap: 'M8.5 20.5 4.700 13.800a1.300 1.300 0 0 1 2.200-1.300l2 3.200V7a1.300 1.300 0 0 1 2.600 0v13.5M15.5 20.5l3.800-6.700a1.300 1.300 0 0 0-2.200-1.300l-2 3.200V7a1.300 1.300 0 0 0-2.600 0M12 1.5v1.5M7 2.5l.8 1.300M17 2.5l-.8 1.300',
}
const Icon = ({ d, fill = 'none' }: { d: string; fill?: string }) => (
  <svg viewBox="0 0 24 24" width={20} height={20} fill={fill} stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable={false}>
    <path d={d} />
  </svg>
)

/** What it can be asked to do with arms and legs, behind one button, which ends a dance while there is one (README → The /men page → Moving). */
export function MenMoves() {
  const { t } = useI18n()
  const { able, act, stands } = useDoing()
  const [open, setOpen] = useState(false)
  const all = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useId()
  const dances = isDance(act)
  useEffect(() => {
    if (!open) return
    const away = ({ target }: Event) => !all.current?.contains(target as Node) && setOpen(false)
    const onKey = ({ key }: KeyboardEvent) => {
      if (key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('focusin', away)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('focusin', away)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  // Held still, or drawn by the processor, it does nothing.
  if (!able) return null
  const { moves } = t.men
  const label = dances ? moves.stop : moves.name
  const press = (move: Act) => {
    if (isDance(move)) openSound()
    askFor(move)
    // Out of the way of what is to be seen.
    setOpen(false)
    button.current?.focus()
  }
  return (
    <div ref={all} className="men-moves">
      <button ref={button} type="button" onClick={() => (dances ? askFor() : setOpen(!open))} aria-expanded={dances ? undefined : open} aria-controls={open ? panel : undefined} title={label} data-cursor="link" className="men-moves-button">
        {dances ? <Icon d="M8 8h8v8H8Z" fill="currentColor" /> : <Icon d={DRAWN.lazgi} />}
        <span>{label}</span>
      </button>
      {open && !dances && (
        <div id={panel} role="group" aria-label={moves.name} className="men-moves-all shadow-float">
          {[...DANCES, ...TRICKS].map((move) => {
            const now = move === 'sit' && stands !== 'stand' ? 'stand' : move
            return (
              <button key={move} type="button" onClick={() => press(now)} data-cursor="link">
                <Icon d={DRAWN[now]} />
                <span>{moves.do[now]}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
