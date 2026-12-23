import { useEffect } from 'react'
import { ThemeProvider } from '@/theme/ThemeProvider'
import { I18nProvider } from '@/i18n/I18nProvider'
import { installPointerTracking } from '@/lib/pointer'
import { CustomCursor } from '@/components/cursor/CustomCursor'
import { Men } from '@/sections/Men'

/** The shell of `/men`: a page of its own, like the 404 one, so that neither it nor the site carries the other. */
function Shell() {
  useEffect(() => installPointerTracking(), [])

  return (
    <>
      <Men />
      <CustomCursor />
      <div className="grain" aria-hidden />
    </>
  )
}

export default function MenApp() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <Shell />
      </I18nProvider>
    </ThemeProvider>
  )
}
