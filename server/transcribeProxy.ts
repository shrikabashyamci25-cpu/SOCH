/**
 * Server-side speech-to-text for Lecture Capture, via Sarvam AI (codemix mode: English words stay in
 * English, Hindi/Kannada words in their own script). Shared by every host:
 *   Netlify: netlify/functions/transcribe.ts → /.netlify/functions/transcribe
 *   Vercel:  api/transcribe.ts               → /api/transcribe (vercel.json maps the Netlify URL here)
 *   Docker:  server/serve.ts                 → both URLs
 *
 *   GET  → { ok: true, hasKey }   (health check; never reveals the key)
 *   POST raw audio bytes (one chunk ≤ 30 s, e.g. 16 kHz mono WAV; the browser splits long lectures)
 *        → { transcript, language } or { error }
 *
 * The key lives only in the SARVAM_API_KEY environment variable. It is never logged or sent to the browser.
 * Optional: SARVAM_STT_MODEL (default saaras:v3), SARVAM_STT_LANGUAGE (default "unknown" = auto-detect).
 */

const SARVAM_URL = 'https://api.sarvam.ai/speech-to-text'
/** 30 s of 16 kHz mono 16-bit WAV is ~960 KB; leave room for other formats. */
const MAX_AUDIO_BYTES = 3 * 1024 * 1024
const RATE_LIMIT = 60 // chunks per IP per minute (a 30-minute lecture is ~72 chunks, sent one by one)
const RATE_WINDOW_MS = 60_000
const UPSTREAM_TIMEOUT_MS = 45_000
const ALLOWED_TYPES = /^audio\/(wav|x-wav|wave|mpeg|mp3|mp4|x-m4a|aac|ogg|webm|flac)$/

const hits = new Map<string, { count: number; start: number }>()

function rateLimited(ip: string, now = Date.now()): boolean {
  const h = hits.get(ip)
  if (!h || now - h.start >= RATE_WINDOW_MS) {
    hits.set(ip, { count: 1, start: now })
    if (hits.size > 5000) for (const [k, v] of hits) if (now - v.start >= RATE_WINDOW_MS) hits.delete(k)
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

const env = (name: string) => (process.env[name] ?? '').trim()

/** Handle one transcription request. `ip` is the caller's address (for the rate limit). */
export async function handleTranscribeRequest(req: Request, ip: string): Promise<Response> {
  const key = env('SARVAM_API_KEY')
  if (req.method === 'GET') return json({ ok: true, hasKey: key !== '' })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' })
  if (!key) return json({ error: 'no_key' }, 503)
  if (rateLimited(ip || 'unknown')) return json({ error: 'rate_limited' }, 429, { 'Retry-After': '60' })

  const type = (req.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  if (!ALLOWED_TYPES.test(type)) return json({ error: 'bad_type' }, 415)
  const declared = Number(req.headers.get('content-length') ?? 0)
  if (declared > MAX_AUDIO_BYTES) return json({ error: 'too_large' }, 413)
  const audio = await req.arrayBuffer()
  if (audio.byteLength === 0) return json({ error: 'empty' }, 400)
  if (audio.byteLength > MAX_AUDIO_BYTES) return json({ error: 'too_large' }, 413)

  const ext = type.split('/')[1].replace(/^x-/, '')
  const form = new FormData()
  form.append('file', new Blob([audio], { type }), `chunk.${ext === 'mpeg' ? 'mp3' : ext}`)
  form.append('model', env('SARVAM_STT_MODEL') || 'saaras:v3')
  form.append('mode', 'codemix')
  form.append('language_code', env('SARVAM_STT_LANGUAGE') || 'unknown')

  try {
    const res = await fetch(SARVAM_URL, {
      method: 'POST',
      headers: { 'api-subscription-key': key },
      body: form,
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    })
    const text = await res.text()
    let data: Record<string, unknown> = {}
    try {
      data = JSON.parse(text) as Record<string, unknown>
    } catch {
      // non-JSON error page
    }
    if (!res.ok) {
      const err = data.error as { message?: unknown } | undefined
      const message = typeof err?.message === 'string' ? err.message.slice(0, 300) : `Sarvam returned HTTP ${res.status}.`
      return json({ error: 'upstream_error', status: res.status, message }, res.status === 429 ? 429 : 502)
    }
    return json({
      transcript: typeof data.transcript === 'string' ? data.transcript : '',
      language: typeof data.language_code === 'string' ? data.language_code : null,
    })
  } catch (e) {
    const timedOut = e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError')
    return json({ error: timedOut ? 'upstream_timeout' : 'upstream_unreachable' }, timedOut ? 504 : 502)
  }
}
