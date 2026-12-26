import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useFocusTrap } from '@/hooks/useFocusTrap'
import { useI18n } from '@/i18n/context'
import { keepLook, type Outcome } from '@/lib/look'

/** The owner's: has everybody meet the portrait as it stands now. Anybody can ask for it, and nobody else knows the word. */
export function MenSave() {
  const { t } = useI18n()
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = () => {
    setOpen(false)
    // Not before the page round the dialog can be used again.
    requestAnimationFrame(() => button.current?.focus())
  }
  return (
    <>
      <button ref={button} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={t.men.save.open} title={t.men.save.open} data-cursor="link" className="glass inline-flex h-11 w-11 items-center justify-center rounded-full">
        <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable={false}>
          <path d="M5 4.5h11l3.5 3.5v11.5H5zM8.5 4.5V9h6V4.5M8 19.5v-6h8.5v6" />
        </svg>
      </button>
      {/* Over everything, and not only over what is in this corner. */}
      {open && createPortal(<Dialog onClose={close} />, document.body)}
    </>
  )
}

function Dialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n()
  const { save } = t.men
  const overlay = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const done = useRef<HTMLButtonElement>(null)
  const [state, setState] = useState<Outcome | 'asks' | 'busy'>('asks')
  useFocusTrap(true, () => [overlay.current])
  // What is being kept has to stay as it is until it is.
  const leave = () => state !== 'busy' && onClose()
  const leaves = useRef(leave)
  useEffect(() => {
    leaves.current = leave
  })
  useEffect(() => {
    field.current?.focus()
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && leaves.current()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    if (state === 'kept') done.current?.focus()
    else if (state !== 'busy') field.current?.select()
  }, [state])
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const password = field.current?.value
    if (!password || state === 'busy') return
    setState('busy')
    void keepLook(password).then(setState)
  }
  return (
    <div ref={overlay} className="men-save">
      <button type="button" tabIndex={-1} aria-hidden="true" className="absolute inset-0" onClick={leave} />
      <div role="dialog" aria-modal="true" aria-labelledby="men-save-title" aria-describedby="men-save-note" className="men-save-panel shadow-float">
        <h2 id="men-save-title" className="text-lg font-bold tracking-[-0.02em]">
          {save.title}
        </h2>
        <p id="men-save-note" className="mt-1.5 text-sm text-fg-2">
          {save.note}
        </p>
        <form onSubmit={submit}>
          {state !== 'kept' && (
            <>
              {/* For whatever remembers passwords to have a name to it. */}
              <input type="text" name="username" autoComplete="username" value="men" readOnly hidden />
              <label className="mt-4 block text-sm font-medium">
                {save.password}
                <input ref={field} type="password" name="password" autoComplete="current-password" required readOnly={state === 'busy'} aria-invalid={state === 'wrong'} aria-describedby="men-save-said" className="mt-1.5 h-11 w-full rounded-xl border border-border-2 bg-bg px-3 text-base" />
              </label>
            </>
          )}
          <p id="men-save-said" role="status" className="mt-3 min-h-10 text-sm">
            {state !== 'asks' && save[state]}
          </p>
          <div className="mt-2 flex justify-end gap-2">
            <button ref={done} type="button" onClick={leave} aria-disabled={state === 'busy'} data-cursor="link" className="h-11 rounded-full border border-border-2 px-5 text-sm font-semibold aria-disabled:opacity-50">
              {t.common.close}
            </button>
            {state !== 'kept' && (
              <button type="submit" aria-disabled={state === 'busy'} data-cursor="link" className="h-11 rounded-full bg-fg px-5 text-sm font-semibold text-bg aria-disabled:opacity-50">
                {save.keep}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
