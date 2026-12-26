import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/styles/globals.css'
import MenApp from '@/app/MenApp'
import { supportsWebGL } from '@/hooks/useDeviceTier'
import { wearLook } from '@/lib/look'
import { menFiles } from '@/lib/menFiles'

// Before React has drawn anything: these are what the page waits for.
if (supportsWebGL()) {
  menFiles()
  wearLook(document)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MenApp />
  </StrictMode>,
)
