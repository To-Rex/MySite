import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { site } from '@/config/site'
import { isLanguage, useI18n } from '@/i18n/context'
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { MenStage, type StageState } from '@/components/three/MenStage'
import { MenWardrobe } from '@/sections/MenWardrobe'
import type { Frame } from '@/components/three/MenScene'
import { supportsWebGL } from '@/hooks/useDeviceTier'
import { cn } from '@/lib/cn'
import { menProgress, onMenProgress } from '@/lib/menFiles'

/** Where the wardrobe comes in a tall window: what is there until it does moves nothing. */
const meanwhile = 'portrait:absolute portrait:inset-x-(--gutter) portrait:bottom-16'

/** How much of the portrait has come, while a picture of it stands in. */
function Loading() {
  const { t } = useI18n()
  const share = useSyncExternalStore(onMenProgress, menProgress)
  return (
    <div role="progressbar" aria-label={t.men.loading} aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} className={cn(meanwhile, 'w-[min(17rem,70vw)] text-sm landscape:w-[min(17rem,30vw)]')}>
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

/** The portrait, the name under it, and the way home. Nothing on the site links here. */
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
        {/* Under the portrait where the window is tall, beside it where it is wide. */}
        <div className="men-scrim pointer-events-none fixed inset-x-0 bottom-0 h-72 transition-opacity duration-500 tiny:h-60 data-[frame=away]:opacity-0 landscape:hidden" data-frame={frame} aria-hidden />
        <div
          data-frame={frame}
          className="group container-x pointer-events-none fixed inset-x-0 bottom-0 z-10 transition-opacity duration-500 data-[frame=close]:opacity-0 portrait:data-[frame=away]:opacity-0 pb-[calc(max(0.5rem,env(safe-area-inset-bottom))+10rem)] landscape:top-0 landscape:pb-0 landscape:flex landscape:flex-col landscape:justify-center"
        >
          <h1 className="display-tight text-[clamp(1.7rem,4vw,3.6rem)] short:text-[1.5rem]">
            <span className="landscape:block">{site.firstName}</span> <span className="landscape:block">{site.lastName}</span>
          </h1>
          <p className="mt-1 text-sm text-fg-2 short:hidden tiny:hidden landscape:max-w-[22ch]">{t.hero.role}</p>
          {/* As tall whichever of the three it is, so that the name above stays where it is. */}
          <div className="mt-1 flex min-h-5 flex-col justify-end tiny:min-h-0 landscape:mt-3 landscape:min-h-12 landscape:justify-start">
            {stage === 'loading' && <Loading />}
            {stage === 'ready' && <p className="text-[min(0.75rem,3vw)]/4 text-fg-2 tiny:hidden landscape:max-w-[24ch]">{t.men.hint}</p>}
            {stage === 'failed' && (
              <p role="status" className={cn(meanwhile, 'text-sm text-fg-2 landscape:max-w-[24ch]')}>
                {t.men.failed}
              </p>
            )}
          </div>
          <p>
            <a href="/men-licence.txt" className="pointer-events-auto inline-block py-1 text-[0.68rem] text-fg-3 underline-offset-4 group-data-[frame=close]:invisible hover:underline portrait:group-data-[frame=away]:invisible landscape:max-w-[24ch]">
              {t.men.credit}
            </a>
          </p>
        </div>
        {stage === 'ready' && <MenWardrobe />}
      </main>

      <header className="container-x pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-3 pt-[max(1rem,env(safe-area-inset-top))] *:pointer-events-auto">
        <a href={home} aria-label={t.notFound.home} data-cursor="link" className="glass inline-flex h-11 items-center gap-3 rounded-full px-1.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-fg font-mono text-[0.7rem] font-bold tracking-[0.08em] text-bg">{site.monogram}</span>
        </a>
        <div className="flex items-center gap-2">
          <div className="glass flex h-11 items-center rounded-full px-1">
            <LanguageSwitcher />
          </div>
          <ThemeToggle className="glass h-11 w-11" />
        </div>
      </header>
    </>
  )
}
