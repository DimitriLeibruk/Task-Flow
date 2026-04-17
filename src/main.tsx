import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyTheme, getPreferredTheme, getStoredTheme } from './theme/theme.ts'
import { ToastsProvider } from './toasts/toasts.tsx'

applyTheme(getStoredTheme() ?? getPreferredTheme())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastsProvider>
      <App />
    </ToastsProvider>
  </StrictMode>,
)
