import { tuneOf } from './today'

/** Reckons the tune off the page's thread, which has a dancer to draw. */
self.onmessage = () => {
  const tune = tuneOf()
  self.postMessage(tune, { transfer: [tune.buffer] })
}
