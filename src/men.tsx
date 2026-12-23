import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/styles/globals.css'
import MenApp from '@/app/MenApp'
import { supportsWebGL } from '@/hooks/useDeviceTier'
import { menFiles } from '@/lib/menFiles'

// Before React has drawn anything: these are what the page waits for.
if (supportsWebGL()) menFiles()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MenApp />
  </StrictMode>,
)
