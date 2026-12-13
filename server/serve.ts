/**
 * Production server for Docker (`docker compose up`): serves the built app from dist/ and the Gemini proxy
 * on one port. Runs directly with Node 24 (`node server/serve.ts`, built-in type stripping), no dependencies.
 *
 *   /.netlify/functions/gemini and /api/gemini → server/geminiProxy.ts (same URL the app uses on Netlify/Vercel)
 *   /.netlify/functions/sarvam and /api/sarvam → server/sarvamProxy.ts (Sarvam voice: speech ↔ text)
 *   /.netlify/functions/transcribe and /api/transcribe → server/transcribeProxy.ts (Lecture Capture, Sarvam)
 *   everything else → a file in dist/, or index.html for app routes (SPA fallback)
 *
 * GEMINI_API_KEY is optional. Without it the proxy answers { hasKey: false } and the app runs in Demo mode.
 * SARVAM_API_KEY is optional too. Without it the app uses the browser's own speech recognition and voices.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { handleGeminiRequest } from './geminiProxy.ts'
import { handleSarvamRequest } from './sarvamProxy.ts'
import { handleTranscribeRequest } from './transcribeProxy.ts'

const PORT = Number(process.env.PORT) || 3000
const DIST = resolve(process.env.DIST_DIR ?? 'dist')
const PROXIES: Record<string, (req: Request, ip: string) => Promise<Response>> = {
  '/.netlify/functions/gemini': handleGeminiRequest,
  '/api/gemini': handleGeminiRequest,
  '/.netlify/functions/sarvam': handleSarvamRequest,
  '/api/sarvam': handleSarvamRequest,
  '/.netlify/functions/transcribe': handleTranscribeRequest,
  '/api/transcribe': handleTranscribeRequest,
}
const MAX_REQUEST_BYTES = 6 * 1024 * 1024

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
}

async function readBody(req: IncomingMessage): Promise<Buffer | null> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > MAX_REQUEST_BYTES) return null
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks)
}

async function proxy(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const body = req.method === 'POST' ? await readBody(req) : undefined
  if (body === null) {
    res.writeHead(413, { 'Content-Type': 'application/json' }).end('{"error":"too_large"}')
    return
  }
  const headers = new Headers()
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
  const request = new Request(url, { method: req.method, headers, body: body ? new Uint8Array(body) : undefined })
  const ip = req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown'
  const response = await PROXIES[url.pathname](request, ip)
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
}

/** A file inside dist/, or null. Never escapes dist/. */
async function findFile(pathname: string): Promise<string | null> {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  const file = normalize(join(DIST, decoded))
  if (file !== DIST && !file.startsWith(DIST + sep)) return null
  try {
    return (await stat(file)).isFile() ? file : null
  } catch {
    return null
  }
}

async function serveStatic(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }
  const file = await findFile(url.pathname)
  // Unknown asset-like paths (/x.js) are 404s; anything else is an app route → index.html.
  const target = file ?? (extname(url.pathname) ? null : join(DIST, 'index.html'))
  if (!target) {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found')
    return
  }
  const data = await readFile(target)
  const hashed = target.includes(`${sep}assets${sep}`)
  res.writeHead(200, {
    'Content-Type': MIME[extname(target).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  res.end(req.method === 'HEAD' ? undefined : data)
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  const handler = Object.hasOwn(PROXIES, url.pathname) ? proxy : serveStatic
  handler(req, res, url).catch((e: unknown) => {
    console.error('Request failed:', url.pathname, e instanceof Error ? e.message : e)
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain' })
    res.end('Server error')
  })
})

server.listen(PORT, '0.0.0.0', () => {
  const ai = (process.env.GEMINI_API_KEY ?? '').trim() ? 'real Gemini via proxy' : 'Demo mode (no GEMINI_API_KEY set)'
  const voice = (process.env.SARVAM_API_KEY ?? '').trim() ? 'Sarvam voice' : 'browser voice (no SARVAM_API_KEY set)'
  console.log(`SOCH is running on http://localhost:${PORT} (${ai}, ${voice})`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => server.close(() => process.exit(0)))
