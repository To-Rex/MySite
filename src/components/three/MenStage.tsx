import { Component, Suspense, lazy, useCallback, useState, type ReactNode } from 'react'
import { useDeviceTier, supportsWebGL } from '@/hooks/useDeviceTier'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { useI18n } from '@/i18n/context'

/** Free of three.js, like the other gates: the name is on screen before the renderer has been downloaded. */
const MenScene = lazy(() => import('./MenScene'))

/** Without a scene (no WebGL, no file, no context) the page says so instead of staying empty. */
class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

const Words = ({ children }: { children: ReactNode }) => (
  <p role="status" className="pointer-events-none fixed inset-0 grid place-items-center px-6 text-center text-sm text-fg-2">
    {children}
  </p>
)

export function MenStage({ onNear }: { onNear: (near: boolean) => void }) {
  const { t } = useI18n()
  const tier = useDeviceTier()
  const reduced = useReducedMotion()
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])
  const failed = <Words>{t.men.failed}</Words>
  if (!supportsWebGL()) return failed
  return (
    <SceneBoundary fallback={failed}>
      {!ready && <Words>{t.men.loading}</Words>}
      <div className="men-stage fixed inset-0" data-ready={ready} role="img" aria-label={t.men.sceneLabel} data-cursor="drag">
        <Suspense fallback={null}>
          <MenScene tier={tier} reducedMotion={reduced} onReady={onReady} onNear={onNear} />
        </Suspense>
      </div>
    </SceneBoundary>
  )
}
