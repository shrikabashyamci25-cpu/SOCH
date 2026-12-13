/**
 * Server-side Sarvam AI voice proxy for SOCH (speech → text and text → speech), shared by every host:
 *   Netlify: netlify/functions/sarvam.ts → /.netlify/functions/sarvam
 *   Vercel:  api/sarvam.ts               → /api/sarvam (vercel.json maps /.netlify/functions/sarvam to it)
 *   Docker:  server/serve.ts             → both paths
 *
 *   GET  → { ok: true, hasKey }   (health check; never reveals the key)
 *   POST { op: "tts", text, lang, pace? }                 → { audio: base64 WAV, mimeType, speaker, model }
 *   POST { op: "stt", audioBase64, mimeType, lang? }      → { transcript, languageCode, model }
 *
 * The key lives only in the SARVAM_API_KEY environment variable. It is never logged and never sent to the browser.
 * Without it every POST answers 503 { error: "no_key" } and the app falls back to the browser's voices.
 *
 * This file has no imports on purpose: Node (Docker, type stripping), Netlify (esbuild) and Vercel all load it as-is.
 */

// ───────────────────────── Sarvam settings: the ONE place to change models and speakers ─────────────────────────
// Docs: https://docs.sarvam.ai/api-reference-docs/text-to-speech/convert and …/speech-to-text/transcribe
// Speakers: https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/voices (bulbul:v4-flash personas).
// A v4 persona is built for its language, so keep the speaker's language tag (_kn_, _hi_, _en_) matching its key.

export const SARVAM_BASE = 'https://api.sarvam.ai'
/** Text to speech: Bulbul, latest model. */
export const SARVAM_TTS_MODEL = 'bulbul:v4-flash'
/** Speech to text: Saaras v4. "codemix" keeps English words in English and Indic words in their own script. */
export const SARVAM_STT_MODEL = 'saaras:v4'
export const SARVAM_STT_MODE = 'codemix'

export type SarvamLang = 'en-IN' | 'hi-IN' | 'kn-IN'

/**
 * Default speaker per reply language: Chaitra everywhere, so SOCH keeps one voice when the student switches language.
 * Hindi has its own Chaitra persona. There is no chaitra_en_* persona, but the API accepts the Kannada one
 * with en-IN (tested Dec 2026), which gives an Indian-English Chaitra.
 * Other options per language: ritu_en_edtech / simran_en_edtech, ritu_hi_edtech / shruti_hi_edtech, chaitra_kn_narration.
 * A wrong name returns HTTP 400 with the full list of valid speakers.
 */
export const SARVAM_SPEAKERS: Record<SarvamLang, string> = {
  'kn-IN': 'chaitra_kn_conversation',
  'hi-IN': 'chaitra_hi_customer',
  'en-IN': 'chaitra_kn_conversation',
}

/** Sarvam REST limits: 2,500 characters per TTS request; ~30 s of audio per STT request. */
export const SARVAM_MAX_TTS_CHARS = 2500
/** TTS output: WAV plays in every browser; 22.05 kHz is plenty for speech. */
export const SARVAM_TTS_SAMPLE_RATE = 22050
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const LANGS: readonly SarvamLang[] = ['en-IN', 'hi-IN', 'kn-IN']
const MAX_TTS_BODY_BYTES = 16 * 1024
/** ≤ 30 s of 16 kHz mono WAV is ~1 MB, ~1.3 MB as base64. Vercel caps request bodies at 4.5 MB. */
const MAX_STT_BODY_BYTES = 3 * 1024 * 1024
/** Speech is spoken in sentence-sized chunks, so allow a lot of small TTS calls. */
const RATE_LIMIT = 90
const RATE_WINDOW_MS = 60_000
const UPSTREAM_TIMEOUT_MS = 20_000
const AUDIO_MIME_RE = /^audio\/[a-z0-9.+-]+(;.*)?$/i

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

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

function getKey(): string {
  return (process.env.SARVAM_API_KEY ?? '').trim()
}

const isLang = (v: unknown): v is SarvamLang => typeof v === 'string' && (LANGS as readonly string[]).includes(v)

/** Sarvam's error message (never includes our key), cut short. */
async function upstreamError(res: Response): Promise<Response> {
  let message = `Sarvam HTTP ${res.status}`
  try {
    const data = (await res.json()) as { error?: { message?: unknown }; message?: unknown }
    const m = data?.error?.message ?? data?.message
    if (typeof m === 'string' && m) message = m.slice(0, 300)
  } catch {
    /* not JSON */
  }
  return json({ error: 'upstream', status: res.status, message }, res.status === 429 ? 429 : 502)
}

async function tts(body: Record<string, unknown>, key: string): Promise<Response> {
  const text = typeof body.text === 'string' ? body.text.trim() : ''
  if (!text) return json({ error: 'bad_text' }, 400)
  if (text.length > SARVAM_MAX_TTS_CHARS) return json({ error: 'too_large' }, 413)
  const lang = isLang(body.lang) ? body.lang : 'en-IN'
  const pace = typeof body.pace === 'number' && Number.isFinite(body.pace) ? Math.min(2, Math.max(0.5, body.pace)) : 1
  const speaker = SARVAM_SPEAKERS[lang]
  const res = await fetch(`${SARVAM_BASE}/text-to-speech`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-subscription-key': key },
    body: JSON.stringify({
      text,
      language_code: lang,
      model: SARVAM_TTS_MODEL,
      speaker,
      pace,
      speech_sample_rate: SARVAM_TTS_SAMPLE_RATE,
      output_audio_codec: 'wav',
    }),
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  })
  if (!res.ok) return upstreamError(res)
  const data = (await res.json()) as { audios?: unknown }
  const audio = Array.isArray(data.audios) && typeof data.audios[0] === 'string' ? data.audios[0] : ''
  if (!audio) return json({ error: 'upstream', status: 502, message: 'Sarvam returned no audio.' }, 502)
  return json({ audio, mimeType: 'audio/wav', speaker, model: SARVAM_TTS_MODEL })
}

async function stt(body: Record<string, unknown>, key: string): Promise<Response> {
  const b64 = typeof body.audioBase64 === 'string' ? body.audioBase64 : ''
  const mimeType = typeof body.mimeType === 'string' && AUDIO_MIME_RE.test(body.mimeType) ? body.mimeType : ''
  if (!b64 || !mimeType) return json({ error: 'bad_audio' }, 400)
  let bytes: Uint8Array<ArrayBuffer>
  try {
    bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  } catch {
    return json({ error: 'bad_audio' }, 400)
  }
  const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'm4a' : 'webm'
  const form = new FormData()
  form.append('file', new Blob([bytes], { type: mimeType.split(';')[0] }), `speech.${ext}`)
  form.append('model', SARVAM_STT_MODEL)
  form.append('mode', SARVAM_STT_MODE)
  // "unknown" = let Sarvam detect the language (Auto in Settings).
  form.append('language_code', isLang(body.lang) ? body.lang : 'unknown')
  const res = await fetch(`${SARVAM_BASE}/speech-to-text`, {
    method: 'POST',
    headers: { 'api-subscription-key': key },
    body: form,
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  })
  if (!res.ok) return upstreamError(res)
  const data = (await res.json()) as { transcript?: unknown; language_code?: unknown }
  return json({
    transcript: typeof data.transcript === 'string' ? data.transcript : '',
    languageCode: typeof data.language_code === 'string' ? data.language_code : null,
    model: SARVAM_STT_MODEL,
  })
}

/** Handle one proxy request. `ip` is the caller's address (for the rate limit), as the host reports it. */
export async function handleSarvamRequest(req: Request, ip: string): Promise<Response> {
  if (req.method === 'GET') return json({ ok: true, hasKey: getKey() !== '' })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const key = getKey()
  if (!key) return json({ error: 'no_key' }, 503)
  if (rateLimited(ip)) return json({ error: 'rate_limited' }, 429)

  const raw = await req.text()
  const size = new TextEncoder().encode(raw).byteLength
  if (size > MAX_STT_BODY_BYTES) return json({ error: 'too_large' }, 413)
  let body: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object')
    body = parsed as Record<string, unknown>
  } catch {
    return json({ error: 'bad_json' }, 400)
  }

  try {
    if (body.op === 'tts') {
      if (size > MAX_TTS_BODY_BYTES) return json({ error: 'too_large' }, 413)
      return await tts(body, key)
    }
    if (body.op === 'stt') return await stt(body, key)
    return json({ error: 'bad_op' }, 400)
  } catch (e) {
    const timedOut = e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError')
    return json({ error: timedOut ? 'upstream_timeout' : 'upstream_unreachable' }, timedOut ? 504 : 502)
  }
}
