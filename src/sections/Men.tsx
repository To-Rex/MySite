import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { site } from '@/config/site'
import { isLanguage, useI18n } from '@/i18n/context'
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { MenStage, type StageState } from '@/components/three/MenStage'
import { MenSave } from '@/sections/MenSave'
import { MenTalk } from '@/sections/MenTalk'
import { MenWardrobe } from '@/sections/MenWardrobe'
import type { Frame } from '@/components/three/MenScene'
import { supportsWebGL } from '@/hooks/useDeviceTier'
import { resetMen, useAsTheyAre, wasUndone } from '@/lib/men'
import { menProgress, onMenProgress } from '@/lib/menFiles'
import { canTalk } from '@/lib/voice'

/** How much of the portrait has come, while a picture of it stands in. */
function Loading() {
  const { t } = useI18n()
  const share = useSyncExternalStore(onMenProgress, menProgress)
  return (
    <div role="progressbar" aria-label={t.men.loading} aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} className="men-meanwhile w-[min(17rem,70vw)] landscape:w-[min(17rem,30vw)]">
      <p className="flex justify-between gap-4">
        <span className="text-fg-2">{t.men.loading}</span>
        <span className="font-mono tabular-nums">{share}%</span>
      </p>
      <div className="mt-2 h-0.5 overflow-hidden rounded-full bg-fg/20">
        <div className="h-full origin-left bg-fg" style={{ transform: `scaleX(${share / 100})` }} />
      </div>
    </div>
  )
}

/** Undoes all that was chosen, and pressed again brings it back. Nothing is seen of it while there is nothing to undo, but it keeps its place, and whoever is on it theirs. */
function Reset() {
  const { t } = useI18n()
  const again = useAsTheyAre()
  const label = again ? t.men.redo : t.men.reset
  const idle = again && !wasUndone()
  return (
    // Not `disabled`, which would take the focus from whoever has just pressed it.
    <button type="button" onClick={resetMen} aria-disabled={idle} tabIndex={idle ? -1 : 0} aria-label={label} title={label} data-cursor="link" className="glass inline-flex h-11 w-11 items-center justify-center rounded-full transition-opacity duration-300 aria-disabled:pointer-events-none aria-disabled:opacity-0 aria-disabled:focus-visible:opacity-40">
      <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable={false} className={again ? '-scale-x-100' : undefined}>
        <path d="M4.5 9.5A8 8 0 1 1 4 13M4.3 4.8v4.9h4.9" />
      </svg>
    </button>
  )
}

/** The portrait, the name beside it, and the way home. Nothing on the site links here. */
export function Men() {
  const { t, switching } = useI18n()
  const [frame, setFrame] = useState<Frame>('portrait')
  const [stage, setStage] = useState<StageState>(() => (supportsWebGL() ? 'loading' : 'failed'))

  // No <Seo>, as on the 404 page: this one is not indexed either.
  useEffect(() => {
    document.title = t.men.metaTitle
    document.querySelector('meta[name="description"]')?.setAttribute('content', t.men.metaDescription)
  }, [t])

  const home = useMemo(() => {
    const query = new URLSearchParams(window.location.search).get('lang')
    return isLanguage(query) ? `/?lang=${query}` : '/'
  }, [])

  return (
    <>
      <main id="main" className="lang-fade" data-switching={switching}>
        <MenStage state={stage} onState={setStage} onFrame={setFrame} />
        <div className="men-words" data-frame={frame}>
          <h1>
            <span>{site.firstName}</span> <span>{site.lastName}</span>
          </h1>
          <p className="men-role">{t.hero.role}</p>
          {stage === 'loading' && <Loading />}
          {stage === 'ready' && canTalk() && <MenTalk />}
          {stage === 'ready' && <p className="men-hint">{t.men.hint}</p>}
          {stage === 'failed' && (
            <p role="status" className="men-meanwhile">
              {t.men.failed}
            </p>
          )}
          <p className="men-credit">
            <a href="/men-licence.txt">{t.men.credit}</a>
          </p>
        </div>
        {stage === 'ready' && <MenWardrobe />}
      </main>

      <header className="men-corners">
        <div>
          <a href={home} aria-label={t.notFound.home} data-cursor="link" className="glass inline-flex h-11 w-11 items-center justify-center rounded-full">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-fg font-mono text-[0.7rem] font-bold tracking-[0.08em] text-bg">{site.monogram}</span>
          </a>
          {stage === 'ready' && <MenSave />}
          <Reset />
        </div>
        <div>
          {/* The five of them beside each other where there is room for the name too. */}
          <LanguageSwitcher variant="menu" className="glass h-11 w-11 landscape:min-[36.5rem]:hidden" />
          <div className="glass flex h-11 items-center rounded-full px-1 portrait:hidden max-[36.5rem]:hidden">
            <LanguageSwitcher />
          </div>
          <ThemeToggle className="glass h-11 w-11" />
        </div>
      </header>
    </>
  )
}
