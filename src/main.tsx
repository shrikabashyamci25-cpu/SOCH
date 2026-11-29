import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './app/App.tsx'
import './index.css'
import { checkServer } from './llm/serverHealth.ts'

// Is SOCH's server-side Gemini proxy here (Netlify / `netlify dev`)? Decides Auto: server vs Demo.
void checkServer()

// Reveal Material Symbols only once the icon font has loaded (see index.css), so slow networks
// never flash ligature names like "mic". Checked from several signals in case the stylesheet arrives late.
try {
  const fonts = document.fonts
  const iconFontLoaded = () =>
    [...fonts].some((f) => f.family.replace(/["']/g, '') === 'Material Symbols Outlined' && f.status === 'loaded')
  const reveal = () => {
    if (iconFontLoaded()) document.documentElement.classList.add('icons-ready')
  }
  void fonts.load('24px "Material Symbols Outlined"', 'mic').then(reveal, () => {})
  fonts.addEventListener('loadingdone', reveal)
  void fonts.ready.then(reveal)
} catch {
  // FontFaceSet unsupported: icons stay hidden rather than showing raw names
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* HashRouter: works on any static host without rewrite rules */}
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
