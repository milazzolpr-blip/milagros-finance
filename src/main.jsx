import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { initThemeFromStorage } from './theme.js'

initThemeFromStorage()

// In sviluppo, /anteprima mostra i componenti del tema con dati finti (vedi src/dev/Anteprima.jsx).
const Anteprima = import.meta.env.DEV && window.location.pathname === '/anteprima'
  ? lazy(() => import('./dev/Anteprima.jsx'))
  : null

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {Anteprima ? <Suspense fallback={null}><Anteprima /></Suspense> : <App />}
  </StrictMode>,
)
