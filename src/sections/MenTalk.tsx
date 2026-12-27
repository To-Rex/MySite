import { useEffect } from 'react'
import { useI18n } from '@/i18n/context'
import { isDance, useDoing } from '@/lib/acts'
import { canTalk, startTalk, stopTalk, useVoice } from '@/lib/voice'
import { MenMoves } from '@/sections/MenMoves'

/** The one button there is for talking: it begins a conversation and ends it, and all between the two is said (README → The /men page → Talking). Beside it is the one for what it can do. */
export function MenTalk() {
  const { t } = useI18n()
  const { state, trouble, heard, said } = useVoice()
  const { act } = useDoing()
  const words = t.men.talk
  const on = state !== 'off'
  useEffect(() => stopTalk, [])

  return (
    <div className="men-talk" data-state={state}>
      <div className="men-ways">
        {canTalk() && (
          <button type="button" onClick={on ? stopTalk : startTalk} data-cursor="link" className="men-talk-button" title={on ? words.stop : words.start}>
            <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable={false}>
              {on ? <path d="M8 8h8v8H8Z" fill="currentColor" /> : <path d="M12 14.5a3 3 0 0 0 3-3v-5a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3ZM6 11.5a6 6 0 0 0 12 0M12 17.5v3M9 20.5h6" />}
            </svg>
            <span>{on ? words.stop : words.start}</span>
          </button>
        )}
        <MenMoves />
      </div>
      {/* What it does and says, to read: said aloud by a screen reader too it would talk over itself. */}
      {on && state !== 'calling' && (
        <p className="men-says">
          {isDance(act) ? (
            t.men.moves.do[act]
          ) : state === 'speaking' ? (
            said
          ) : (
            <>
              {state === 'thinking' && heard && <q>{heard}</q>} <i>{state === 'thinking' ? words.thinking : words.listening}</i>
              {/* Where their words go is there to be read until they have said some. */}
              {state === 'listening' && !heard && <small> {words.note}</small>}
            </>
          )}
        </p>
      )}
      <p role="status" className={state === 'calling' || trouble ? 'men-says' : 'sr-only'}>
        {state === 'calling' ? (
          <>
            <i>{words.calling}</i> <small>{words.note}</small>
          </>
        ) : (
          trouble && words.trouble[trouble]
        )}
      </p>
    </div>
  )
}
