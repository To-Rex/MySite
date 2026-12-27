import type { Dance } from '@/lib/acts'
import { tuneOf } from './doira'

/** Reckons a tune off the page's thread, which has a dancer to draw. */
self.onmessage = ({ data }: MessageEvent<Dance>) => {
  const tune = tuneOf(data)
  self.postMessage(tune, { transfer: [tune.buffer] })
}
