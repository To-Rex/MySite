import { motion } from 'motion/react'
import { LANGUAGES, LANGUAGE_LABELS, type Language } from '@/i18n/types'
import { LOCALE_TAGS, useI18n } from '@/i18n/context'
import { cn } from '@/lib/cn'
import { springSnappy } from '@/lib/motion'

interface LanguageSwitcherProps {
  /** `compact` renders UZ · ÖZ · EN · DE · RU; `expanded` shows full language names; `menu` is one round button, and the list the browser has for such. */
  variant?: 'compact' | 'expanded' | 'menu'
  className?: string
  layoutId?: string
}

export function LanguageSwitcher({ variant = 'compact', className, layoutId = 'lang-indicator' }: LanguageSwitcherProps) {
  const { lang, setLang, t } = useI18n()

  if (variant === 'menu') {
    return (
      <label data-cursor="link" className={cn('relative inline-flex items-center justify-center rounded-full font-mono text-[0.7rem] font-medium tracking-[0.12em] has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-accent', className)}>
        <span aria-hidden>{LANGUAGE_LABELS[lang]}</span>
        {/* Nothing is seen of it, but were its letters any smaller, a phone would come closer to read them. */}
        <select aria-label={t.a11y.languageSwitcher} value={lang} onChange={(event) => setLang(event.target.value as Language)} className="absolute inset-0 h-full w-full cursor-pointer appearance-none text-base opacity-0">
          {LANGUAGES.map((code) => (
            <option key={code} value={code} lang={LOCALE_TAGS[code]}>
              {t.language.names[code]}
            </option>
          ))}
        </select>
      </label>
    )
  }

  return (
    <div
      role="group"
      aria-label={t.a11y.languageSwitcher}
      className={cn(
        'relative inline-flex items-center rounded-full p-1',
        variant === 'compact' ? 'gap-0.5' : 'max-w-full flex-wrap justify-center gap-1 border border-border bg-surface',
        className,
      )}
    >
      {LANGUAGES.map((code: Language) => {
        const active = code === lang
        return (
          <button
            key={code}
            type="button"
            lang={LOCALE_TAGS[code]}
            onClick={() => setLang(code)}
            aria-pressed={active}
            aria-label={t.language.names[code]}
            data-cursor="link"
            className={cn(
              'relative rounded-full font-medium transition-colors duration-300',
              variant === 'compact' ? 'h-8 px-2.5 max-[22.375rem]:px-1.5 font-mono text-[0.7rem] tracking-[0.12em] uppercase' : 'h-10 px-4 text-sm max-xs:px-2.5 max-xs:text-[0.82rem]',
              active ? 'text-fg' : 'text-fg-3 hover:text-fg-2',
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={springSnappy}
                className="absolute inset-0 rounded-full bg-surface-2 ring-1 ring-border"
                aria-hidden
              />
            )}
            <span className="relative">{variant === 'compact' ? LANGUAGE_LABELS[code] : t.language.names[code]}</span>
          </button>
        )
      })}
    </div>
  )
}
