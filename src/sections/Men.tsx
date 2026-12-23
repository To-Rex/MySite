import { useEffect, useMemo, useState } from 'react'
import { site } from '@/config/site'
import { isLanguage, useI18n } from '@/i18n/context'
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { MenStage } from '@/components/three/MenStage'

/** The portrait, the name under it, and the way home. Nothing on the site links here. */
export function Men() {
  const { t, switching } = useI18n()
  const [near, setNear] = useState(false)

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
      <div className="men-backdrop fixed inset-0" aria-hidden />
      <main id="main" className="lang-fade" data-switching={switching}>
        <MenStage onNear={setNear} />
        {/* Under the portrait where the window is tall, beside it where it is wide. */}
        <div className="men-scrim pointer-events-none fixed inset-x-0 bottom-0 h-[34svh] landscape:hidden" aria-hidden />
        <div
          data-near={near}
          className="container-x pointer-events-none fixed inset-x-0 bottom-0 z-10 transition-opacity duration-500 data-[near=true]:opacity-0 pb-[max(1.25rem,env(safe-area-inset-bottom))] landscape:top-0 landscape:flex landscape:flex-col landscape:justify-center"
        >
          <h1 className="display-tight text-[clamp(1.7rem,4vw,3.6rem)] short:text-[1.5rem]">
            <span className="landscape:block">{site.firstName}</span> <span className="landscape:block">{site.lastName}</span>
          </h1>
          <p className="mt-1 text-sm text-fg-2 landscape:max-w-[22ch]">{t.hero.role}</p>
          <p className="mt-3 text-xs text-fg-2 landscape:max-w-[24ch]">{t.men.hint}</p>
          <p>
            <a href="/men-licence.txt" className="pointer-events-auto inline-block max-w-[34ch] py-1.5 text-[0.68rem] text-fg-3 underline-offset-4 hover:underline landscape:max-w-[24ch]">
              {t.men.credit}
            </a>
          </p>
        </div>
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
