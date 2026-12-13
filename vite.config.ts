import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { keyStatus, proxyMiddleware } from './server/nodeAdapter.ts'

/** Server-only keys read from .env / .env.local. Never VITE_-prefixed, so they are never bundled into the app. */
const SERVER_KEYS = ['GEMINI_API_KEY', 'SARVAM_API_KEY'] as const

/**
 * Serves the Gemini / Sarvam / transcribe proxies (server/*.ts) from `npm run dev` and `vite preview`,
 * at the same /.netlify/functions/* URLs the deployed app uses — so local dev gets live AI, not Demo.
 */
function sochProxies(mode: string): Plugin {
  const env = loadEnv(mode, process.cwd(), '')
  for (const k of SERVER_KEYS) if (!process.env[k] && env[k]) process.env[k] = env[k]
  return {
    name: 'soch-proxies',
    configureServer(server) {
      server.middlewares.use(proxyMiddleware)
      server.config.logger.info(`  SOCH proxies on /.netlify/functions/{gemini,sarvam,transcribe} (${keyStatus()})`)
    },
    configurePreviewServer(server) {
      server.middlewares.use(proxyMiddleware)
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), sochProxies(mode)],
}))
