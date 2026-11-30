/**
 * Server-side Gemini proxy for SOCH, shared by both hosts:
 *   Netlify: netlify/functions/gemini.ts  → /.netlify/functions/gemini
 *   Vercel:  api/gemini.ts                → /api/gemini (vercel.json also maps /.netlify/functions/gemini to it,
 *                                           so the app calls the same URL everywhere)
 *
 *   GET  → { ok: true, hasKey }                 (health check; never reveals the key)
 *   POST { model, body } → Gemini generateContent JSON, same status
 *
 * The key lives only in the GEMINI_API_KEY environment variable (Netlify / Vercel project settings, or a
 * gitignored .env file for local dev). It is never logged and never sent back to the browser.
 */

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'
const MAX_BODY_BYTES = 20 * 1024
/** Requests carrying recorded audio (speech → text) may be larger: ≤ 60 s of 16 kHz mono WAV. */
const MAX_AUDIO_BODY_BYTES = 5 * 1024 * 1024
const RATE_LIMIT = 30 // requests per IP per window
const RATE_WINDOW_MS = 60_000
const UPSTREAM_TIMEOUT_MS = 45_000
const MODEL_RE = /^gemini-[a-z0-9.-]+$/i
/** Gemini busy (503), server error (500), rate limit (429): retried twice, after 1 s then 3 s. */
const RETRY_STATUSES = new Set([429, 500, 503])
const RETRY_DELAYS_MS = [1000, 3000]
/** Don't start a retry this late: hosts may stop a synchronous function after ~10 s. */
const RETRY_BUDGET_MS = 6000

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Best-effort, per function instance (resets on cold start). Enough to stop casual abuse of the shared key.
const hits = new Map<string, { count: number; start: number }>()

function rateLimited(ip: string, now = Date.now()): boolean {
  const h = hits.get(ip)
  if (!h || now - h.start >= RATE_WINDOW_MS) {
    hits.set(ip, { count: 1, start: now })
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (now - v.start >= RATE_WINDOW_MS) hits.delete(k)
    }
    return false
  }
  h.count++
  return h.count > RATE_LIMIT
}

function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
  })
}

/** True if the Gemini body includes an inline audio part. */
function hasAudio(body: unknown): boolean {
  const contents = (body as { contents?: unknown })?.contents
  if (!Array.isArray(contents)) return false
  return contents.some((c) =>
    ((c as { parts?: unknown })?.parts as unknown[] | undefined)?.some?.((p) => {
      const inline = (p as Record<string, { mimeType?: unknown; mime_type?: unknown } | undefined>)?.inlineData ??
        (p as Record<string, { mimeType?: unknown; mime_type?: unknown } | undefined>)?.inline_data
      const mime = inline?.mimeType ?? inline?.mime_type
      return typeof mime === 'string' && mime.startsWith('audio/')
    }),
  )
}

function getKey(): string {
  return (process.env.GEMINI_API_KEY ?? '').trim()
}

async function callGemini(model: string, body: unknown, key: string, bearer: boolean): Promise<Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (bearer) headers.Authorization = `Bearer ${key}`
  else headers['x-goog-api-key'] = key
  return fetch(`${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  })
}

/** Handle one proxy request. `ip` is the caller's address (for the rate limit), as the host reports it. */
export async function handleGeminiRequest(req: Request, ip: string): Promise<Response> {
  if (req.method === 'GET') return json({ ok: true, hasKey: getKey() !== '' })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' })

  const key = getKey()
  if (!key) return json({ error: 'no_key' }, 503)

  if (rateLimited(ip || 'unknown')) return json({ error: 'rate_limited' }, 429, { 'Retry-After': '60' })

  const raw = await req.text()
  const size = new TextEncoder().encode(raw).byteLength
  if (size > MAX_AUDIO_BODY_BYTES) return json({ error: 'too_large' }, 413)

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return json({ error: 'bad_json' }, 400)
  }
  const { model, body } = (parsed ?? {}) as { model?: unknown; body?: unknown }
  // Text-only requests keep the 20 KB limit; only audio requests get the larger one.
  if (size > MAX_BODY_BYTES && !hasAudio(body)) return json({ error: 'too_large' }, 413)
  if (typeof model !== 'string' || !MODEL_RE.test(model)) return json({ error: 'bad_model' }, 400)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'bad_body' }, 400)

  try {
    const started = Date.now()
    let res: Response
    for (let attempt = 0; ; attempt++) {
      res = await callGemini(model, body, key, false)
      // Newer "AQ." style keys may need to be sent as a bearer token.
      if ((res.status === 401 || res.status === 403) && key.startsWith('AQ.')) {
        res = await callGemini(model, body, key, true)
      }
      const delay = RETRY_DELAYS_MS[attempt]
      if (!RETRY_STATUSES.has(res.status) || delay === undefined || Date.now() - started + delay > RETRY_BUDGET_MS) break
      // Daily quota used up: retrying in seconds won't help (the app moves on to its next model).
      if (res.status === 429 && /per ?day|PerDay/i.test(await res.clone().text())) break
      await res.body?.cancel()
      await sleep(delay)
    }
    const text = await res.text()
    let data: unknown
    try {
      data = JSON.parse(text)
    } catch {
      data = { error: { message: `Gemini returned a non-JSON response (HTTP ${res.status}).` } }
    }
    return json(data, res.status)
  } catch (e) {
    const timedOut = e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError')
    return json({ error: timedOut ? 'upstream_timeout' : 'upstream_unreachable' }, timedOut ? 504 : 502)
  }
}
