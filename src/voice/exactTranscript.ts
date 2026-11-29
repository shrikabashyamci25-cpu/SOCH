/**
 * Better recognition: Web Speech gives the live transcript; when Gemini is active, the same speech
 * (recorded with MediaRecorder) is sent to Gemini for the final, exact transcript. If that fails or
 * takes longer than 6 s, the Web Speech transcript is used.
 */
import type { LLMProvider } from '../llm/types.ts'
import { countWords } from './useSpeechRecognition.ts'
import type { RecognitionResult } from './useSpeechRecognition.ts'

export const EXACT_TRANSCRIPT_TIMEOUT_MS = 6000
const TARGET_RATE = 16000

/** Decode any recorded audio (webm/opus…) and re-encode as 16 kHz mono 16-bit PCM WAV. */
export async function toWav16kMono(blob: Blob): Promise<Blob> {
  const data = await blob.arrayBuffer()
  const ctx = new AudioContext()
  let decoded: AudioBuffer
  try {
    decoded = await ctx.decodeAudioData(data)
  } finally {
    void ctx.close()
  }
  const frames = Math.max(1, Math.ceil(decoded.duration * TARGET_RATE))
  const offline = new OfflineAudioContext(1, frames, TARGET_RATE)
  const src = offline.createBufferSource()
  src.buffer = decoded // multi-channel input is mixed down to mono by the 1-channel destination
  src.connect(offline.destination)
  src.start()
  const pcm = (await offline.startRendering()).getChannelData(0)

  const buf = new ArrayBuffer(44 + pcm.length * 2)
  const v = new DataView(buf)
  const text = (at: number, s: string) => [...s].forEach((ch, i) => v.setUint8(at + i, ch.charCodeAt(0)))
  text(0, 'RIFF')
  v.setUint32(4, 36 + pcm.length * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  v.setUint32(16, 16, true) // PCM chunk size
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, TARGET_RATE, true)
  v.setUint32(28, TARGET_RATE * 2, true) // byte rate
  v.setUint16(32, 2, true) // block align
  v.setUint16(34, 16, true) // bits per sample
  text(36, 'data')
  v.setUint32(40, pcm.length * 2, true)
  for (let i = 0; i < pcm.length; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Blob([buf], { type: 'audio/wav' })
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

export function canTranscribe(provider: LLMProvider): boolean {
  return typeof provider.transcribe === 'function'
}

/**
 * The final transcript for one utterance: Gemini's (from the recording) if it answers within 6 s with
 * some text, otherwise the Web Speech one. Gemini results carry no confidence score (null) and a language.
 */
export async function exactTranscript(
  provider: LLMProvider,
  heard: RecognitionResult,
  timeoutMs = EXACT_TRANSCRIPT_TIMEOUT_MS,
): Promise<RecognitionResult> {
  if (!heard.audio || !provider.transcribe) return heard
  const transcribe = provider.transcribe.bind(provider)
  const audio = heard.audio
  const attempt = (async () => {
    const wav = await toWav16kMono(audio)
    if (wav.size < 44 + TARGET_RATE * 2 * 0.3) return null // < 0.3 s: nothing worth sending
    return transcribe({ audioBase64: await blobToBase64(wav), mimeType: 'audio/wav' })
  })()
  let timer: number | undefined
  const timeout = new Promise<null>((resolve) => {
    timer = window.setTimeout(() => resolve(null), timeoutMs)
  })
  try {
    const res = await Promise.race([attempt, timeout])
    const transcript = res?.transcript.replace(/\s+/g, ' ').trim()
    if (!res || !transcript) return heard
    return { ...heard, transcript, confidence: null, wordCount: countWords(transcript), lang: res.lang }
  } catch {
    return heard
  } finally {
    window.clearTimeout(timer)
    attempt.catch(() => {}) // a late failure after the timeout is fine
  }
}
