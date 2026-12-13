/**
 * Browser side of the Sarvam voice proxy (server/sarvamProxy.ts). The key never reaches the browser:
 * this only talks to /.netlify/functions/sarvam (same URL on Netlify, Vercel and Docker).
 *
 * Health: one GET on first use → 'ready' (proxy has SARVAM_API_KEY) | 'no-key' | 'unavailable' (plain `vite`, other hosts).
 * After a failed call Sarvam is skipped for a short cool-down, so a dead network doesn't add a delay to every sentence.
 */
import { useSyncExternalStore } from 'react'
import { blobToBase64, toWav16kMono } from './exactTranscript.ts'
import { detectUserLang } from './language.ts'
import type { SpeechLang } from './language.ts'
import type { ReplyLanguage } from '../llm/types.ts'

export const SARVAM_FUNCTION_URL = '/.netlify/functions/sarvam'
/** Sarvam REST takes ≤ 30 s per STT request; keep a margin. */
export const SARVAM_MAX_STT_MS = 29_000
/** Sarvam takes ≤ 2,500 chars per TTS request; shorter chunks start playing sooner. */
export const SARVAM_TTS_CHUNK_CHARS = 450
const COOLDOWN_MS = 60_000
const TTS_TIMEOUT_MS = 12_000
const STT_TIMEOUT_MS = 8_000

export type SarvamStatus = 'checking' | 'ready' | 'no-key' | 'unavailable'

let status: SarvamStatus = 'checking'
let inflight: Promise<SarvamStatus> | null = null
let coolUntil = 0
const listeners = new Set<() => void>()

function set(s: SarvamStatus) {
  if (s === status) return
  status = s
  listeners.forEach((l) => l())
}

async function probe(): Promise<SarvamStatus> {
  try {
    const res = await fetch(SARVAM_FUNCTION_URL, { method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(5000) })
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('application/json')) return 'unavailable'
    const data = (await res.json()) as { ok?: unknown; hasKey?: unknown }
    if (data?.ok !== true) return 'unavailable'
    return data.hasKey === true ? 'ready' : 'no-key'
  } catch {
    return 'unavailable'
  }
}

/** Starts (or, with force, re-runs) the health check. */
export function checkSarvam(force = false): Promise<SarvamStatus> {
  if (inflight && !force) return inflight
  if (force) set('checking')
  inflight = probe().then((s) => {
    set(s)
    return s
  })
  return inflight
}

// Check once at app load, so the first listen/speak can already use Sarvam.
if (typeof window !== 'undefined' && typeof fetch !== 'undefined') queueMicrotask(() => void checkSarvam())

export function getSarvamStatus(): SarvamStatus {
  if (!inflight && typeof window !== 'undefined') void checkSarvam()
  return status
}

/** True when Sarvam can be tried right now (health check passed and not cooling down after a failure). */
export function sarvamUsable(): boolean {
  return getSarvamStatus() === 'ready' && Date.now() >= coolUntil
}

/** Waits for the health check if it is still running. */
export async function sarvamUsableSoon(): Promise<boolean> {
  if (getSarvamStatus() === 'checking') await checkSarvam()
  return sarvamUsable()
}

function markFailed() {
  coolUntil = Date.now() + COOLDOWN_MS
  listeners.forEach((l) => l())
}

export function useSarvamStatus(): SarvamStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    getSarvamStatus,
    getSarvamStatus,
  )
}

const countWords = (t: string) => t.trim().split(/\s+/).filter(Boolean).length

export class SarvamError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'SarvamError'
    this.status = status
  }
}

async function post<T>(body: unknown, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  const signals = [AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])]
  let res: Response
  try {
    res = await fetch(SARVAM_FUNCTION_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.any(signals),
    })
  } catch (e) {
    if (signal?.aborted) throw e // cancelled by the caller: not Sarvam's fault
    markFailed()
    throw new SarvamError('Could not reach the Sarvam voice service.', 0)
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string; message?: string }) | null
  if (!res.ok || !data) {
    // A bad request is about this one call; anything else (no key, quota, outage) pauses Sarvam for a while.
    if (res.status !== 400 && res.status !== 413) markFailed()
    if (res.status === 503 && data?.error === 'no_key') set('no-key')
    throw new SarvamError(data?.message ?? data?.error ?? `Sarvam voice failed (HTTP ${res.status}).`, res.status)
  }
  return data
}

// ---------- Text → speech ----------

export interface SarvamAudio {
  /** Base64 WAV. */
  audio: string
  mimeType: string
  speaker: string
  model: string
}

/** One chunk (≤ 2,500 chars) of speech. `pace` 0.5–2 follows the Settings voice speed. */
export function sarvamTts(text: string, lang: SpeechLang, pace: number, signal?: AbortSignal): Promise<SarvamAudio> {
  return post<SarvamAudio>({ op: 'tts', text, lang, pace }, TTS_TIMEOUT_MS, signal)
}

export function base64ToBlob(b64: string, mimeType: string): Blob {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mimeType })
}

// ---------- Speech → text ----------

export interface SarvamTranscript {
  transcript: string
  wordCount: number
  /** Language of what was said, as SOCH's reply language (script + markers decide the Latin mixes). */
  lang: ReplyLanguage | null
  /** BCP-47 code Sarvam detected, e.g. "kn-IN". */
  languageCode: string | null
}

/** Sarvam's language code → reply language, using the transcript's script/words to tell "kn" from "mixed-kn". */
export function replyLangFrom(transcript: string, languageCode: string | null): ReplyLanguage | null {
  const byText = detectUserLang(transcript)
  if (byText !== 'en') return byText
  if (languageCode?.startsWith('kn')) return 'mixed-kn'
  if (languageCode?.startsWith('hi')) return 'mixed-hi'
  return transcript.trim() ? 'en' : null
}

/**
 * Transcribe recorded speech (codemix mode). `lang` null = let Sarvam detect it (Auto in Settings).
 * Audio: base64 of a 16 kHz mono WAV (see exactTranscript.ts → toWav16kMono) or the recorder's own webm/ogg.
 */
export async function sarvamStt(
  audioBase64: string,
  mimeType: string,
  lang: SpeechLang | null,
  signal?: AbortSignal,
): Promise<SarvamTranscript> {
  const data = await post<{ transcript: string; languageCode: string | null }>(
    { op: 'stt', audioBase64, mimeType, lang: lang ?? 'unknown' },
    STT_TIMEOUT_MS,
    signal,
  )
  const transcript = (data.transcript ?? '').replace(/\s+/g, ' ').trim()
  return {
    transcript,
    wordCount: countWords(transcript),
    lang: replyLangFrom(transcript, data.languageCode),
    languageCode: data.languageCode,
  }
}

/** 16 kHz mono 16-bit WAV: 32,000 bytes per second after the 44-byte header. */
const WAV_BYTES_PER_SEC = 32_000
const WAV_HEADER = 44

/** Cut a 16 kHz mono WAV (from toWav16kMono) into pieces of at most `maxSec`, each with its own header. */
export async function splitWav(wav: Blob, maxSec: number): Promise<Blob[]> {
  const data = new Uint8Array(await wav.arrayBuffer()).subarray(WAV_HEADER)
  const step = Math.floor(maxSec * WAV_BYTES_PER_SEC) & ~1
  const parts: Blob[] = []
  for (let at = 0; at < data.length; at += step) {
    const pcm = data.subarray(at, Math.min(data.length, at + step))
    const head = new DataView(new ArrayBuffer(WAV_HEADER))
    const text = (o: number, t: string) => [...t].forEach((c, i) => head.setUint8(o + i, c.charCodeAt(0)))
    text(0, 'RIFF')
    head.setUint32(4, 36 + pcm.length, true)
    text(8, 'WAVE')
    text(12, 'fmt ')
    head.setUint32(16, 16, true)
    head.setUint16(20, 1, true)
    head.setUint16(22, 1, true)
    head.setUint32(24, 16000, true)
    head.setUint32(28, WAV_BYTES_PER_SEC, true)
    head.setUint16(32, 2, true)
    head.setUint16(34, 16, true)
    text(36, 'data')
    head.setUint32(40, pcm.length, true)
    parts.push(new Blob([head.buffer, pcm.slice()], { type: 'audio/wav' }))
  }
  return parts
}

/**
 * Transcribe any recorded clip (webm/ogg from MediaRecorder): re-encoded as 16 kHz mono WAV, and cut into
 * ≤ 29 s pieces (Sarvam's REST limit) that are transcribed in parallel and joined. Long explain-back
 * answers (up to 60 s) therefore work too.
 */
export async function sarvamTranscribeBlob(audio: Blob, lang: SpeechLang | null, signal?: AbortSignal): Promise<SarvamTranscript> {
  const wav = await toWav16kMono(audio)
  if (wav.size < WAV_HEADER + WAV_BYTES_PER_SEC * 0.3) {
    return { transcript: '', wordCount: 0, lang: null, languageCode: null } // < 0.3 s: nothing worth sending
  }
  const pieces = await splitWav(wav, SARVAM_MAX_STT_MS / 1000)
  const results = await Promise.all(
    pieces.map(async (p) => sarvamStt(await blobToBase64(p), 'audio/wav', lang, signal)),
  )
  const transcript = results.map((r) => r.transcript).filter(Boolean).join(' ')
  const languageCode = results.find((r) => r.languageCode)?.languageCode ?? null
  return { transcript, wordCount: countWords(transcript), lang: replyLangFrom(transcript, languageCode), languageCode }
}
