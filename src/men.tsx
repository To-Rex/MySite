import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/styles/globals.css'
import MenApp from '@/app/MenApp'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MenApp />
  </StrictMode>,
)
