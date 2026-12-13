/**
 * Runs SOCH's serverless proxies inside a plain Node HTTP server. Used by both:
 *   - server/serve.ts (Docker / `node server/serve.ts`), and
 *   - vite.config.ts (so `npm run dev` and `vite preview` serve the proxies too, no Netlify CLI needed).
 *
 * The app always calls /.netlify/functions/<name>; /api/<name> is the Vercel spelling of the same thing.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleGeminiRequest } from './geminiProxy.ts'
import { handleSarvamRequest } from './sarvamProxy.ts'
import { handleTranscribeRequest } from './transcribeProxy.ts'

type Handler = (req: Request, ip: string) => Promise<Response>

export const PROXIES: Record<string, Handler> = {
  '/.netlify/functions/gemini': handleGeminiRequest,
  '/api/gemini': handleGeminiRequest,
  '/.netlify/functions/sarvam': handleSarvamRequest,
  '/api/sarvam': handleSarvamRequest,
  '/.netlify/functions/transcribe': handleTranscribeRequest,
  '/api/transcribe': handleTranscribeRequest,
}

const MAX_REQUEST_BYTES = 6 * 1024 * 1024

export function proxyFor(pathname: string): Handler | undefined {
  return Object.prototype.hasOwnProperty.call(PROXIES, pathname) ? PROXIES[pathname] : undefined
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

/** Converts the Node request to a Web Request, runs the proxy handler, and writes its Response back. */
export async function runProxy(handler: Handler, req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const body = req.method === 'POST' ? await readBody(req) : undefined
  if (body === null) {
    res.writeHead(413, { 'Content-Type': 'application/json' }).end('{"error":"too_large"}')
    return
  }
  const headers = new Headers()
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
  const request = new Request(url, { method: req.method, headers, body: body ? new Uint8Array(body) : undefined })
  const ip = req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown'
  const response = await handler(request, ip)
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
}

/** Connect-style middleware (Vite dev / preview): proxy paths are handled, everything else goes to next(). */
export function proxyMiddleware(req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void): void {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
  const handler = proxyFor(url.pathname)
  if (!handler) return next()
  runProxy(handler, req, res, url).catch((e: unknown) => {
    console.error('[soch proxy]', url.pathname, e instanceof Error ? e.message : e)
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' })
    res.end('{"error":"proxy_failed"}')
  })
}

/** Which server keys are set (names only, never values) — for a one-line startup log. */
export function keyStatus(): string {
  const has = (k: string) => ((process.env[k] ?? '').trim() ? 'set' : 'missing')
  return `GEMINI_API_KEY ${has('GEMINI_API_KEY')}, SARVAM_API_KEY ${has('SARVAM_API_KEY')}`
}
