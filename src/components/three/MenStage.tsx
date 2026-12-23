import { Component, Suspense, lazy, type ReactNode } from 'react'
import type { Frame } from './MenScene'
import { useDeviceTier } from '@/hooks/useDeviceTier'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { useI18n } from '@/i18n/context'

/** Free of three.js, like the other gates: the name and a picture are on screen before the renderer has been downloaded. */
const MenScene = lazy(() => import('./MenScene'))

/** Without a scene (no file, no context) the picture stays, and the page says why it does not turn. */
class SceneBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override componentDidCatch() {
    this.props.onFail()
  }

  override render() {
    return this.state.failed ? null : this.props.children
  }
}

export type StageState = 'loading' | 'ready' | 'failed'

interface MenStageProps {
  state: StageState
  onState: (state: StageState) => void
  onFrame: (frame: Frame) => void
}

export function MenStage({ state, onState, onFrame }: MenStageProps) {
  const { t } = useI18n()
  const tier = useDeviceTier()
  const reduced = useReducedMotion()
  return (
    <div className="men-stage fixed inset-0" data-ready={state === 'ready'} role="img" aria-label={t.men.sceneLabel} data-cursor={state === 'ready' ? 'drag' : undefined}>
      {state !== 'failed' && (
        <SceneBoundary onFail={() => onState('failed')}>
          <Suspense fallback={null}>
            <MenScene tier={tier} reducedMotion={reduced} shown={state === 'ready'} onReady={() => onState('ready')} onFrame={onFrame} />
          </Suspense>
        </SceneBoundary>
      )}
    </div>
  )
}
