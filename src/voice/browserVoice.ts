/**
 * The browser's own speech engine (Web Speech API: speechSynthesis + webkitSpeechRecognition), as plain
 * promise functions. voice.ts uses it as the fallback after Sarvam; the React hooks share its helpers.
 */
import { countWords } from './useSpeechRecognition.ts'
import type { RecognitionResult } from './useSpeechRecognition.ts'

export const speechSynthesisSupported = typeof window !== 'undefined' && 'speechSynthesis' in window

export interface VoiceChoice {
  voice: SpeechSynthesisVoice | null
  /** True when no voice for the requested language exists and we fell back. */
  fellBack: boolean
}

const normLang = (l: string) => l.replace('_', '-').toLowerCase()

function bestOf(list: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  return (
    list.find((v) => /google/i.test(v.name)) ??
    list.find((v) => /natural|online/i.test(v.name)) ??
    list[0]
  )
}

/** Exact match → same base language → en-IN → any English → browser default. */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: string): VoiceChoice {
  const want = normLang(lang)
  const base = want.split('-')[0]

  const exact = bestOf(voices.filter((v) => normLang(v.lang) === want))
  if (exact) return { voice: exact, fellBack: false }

  const sameBase = bestOf(voices.filter((v) => normLang(v.lang).split('-')[0] === base))
  if (sameBase) return { voice: sameBase, fellBack: false }

  const enIN = bestOf(voices.filter((v) => normLang(v.lang) === 'en-in'))
  if (enIN) return { voice: enIN, fellBack: true }

  const anyEn = bestOf(voices.filter((v) => normLang(v.lang).startsWith('en')))
  return { voice: anyEn ?? null, fellBack: true }
}

/**
 * Split text into sentence-sized chunks. Chrome silently cuts off utterances longer than ~15 s;
 * Sarvam starts playing sooner on short chunks.
 */
export function splitForSpeech(text: string, maxLen = 180): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return []
  const sentences = clean.split(/(?<=[.!?।])\s+/)
  const pieces = sentences.flatMap((s) => (s.length > maxLen ? s.split(/(?<=[,;:])\s+/) : [s]))
  const chunks: string[] = []
  let cur = ''
  for (const p of pieces) {
    const joined = cur ? `${cur} ${p}` : p
    if (joined.length <= maxLen) {
      cur = joined
    } else {
      if (cur) chunks.push(cur)
      cur = p
    }
  }
  if (cur) chunks.push(cur)
  return chunks
}

// ---------- Speaking ----------

// Hold a reference to the live utterance: Chrome can GC it and never fire onend.
let liveUtterance: SpeechSynthesisUtterance | null = null
let speakToken = 0

/** Stop browser speech now. */
export function browserStopSpeaking(): void {
  speakToken++
  liveUtterance = null
  if (speechSynthesisSupported) window.speechSynthesis.cancel()
}

/**
 * Speak `chunks` one after another. Resolves true when finished, false when interrupted
 * (browserStopSpeaking or another browserSpeak). Without TTS support it resolves true at once.
 */
export function browserSpeak(chunks: string[], lang: string, rate: number): Promise<boolean> {
  if (!speechSynthesisSupported || !chunks.length) return Promise.resolve(true)
  const synth = window.speechSynthesis
  const token = ++speakToken
  synth.cancel()
  const { voice } = pickVoice(synth.getVoices(), lang)
  return new Promise<boolean>((resolve) => {
    let i = 0
    const next = () => {
      if (token !== speakToken) return resolve(false)
      if (i >= chunks.length) {
        liveUtterance = null
        return resolve(true)
      }
      const u = new SpeechSynthesisUtterance(chunks[i++])
      u.lang = voice?.lang ?? lang
      if (voice) u.voice = voice
      u.rate = rate
      u.onend = next
      u.onerror = next
      liveUtterance = u
      synth.speak(u)
    }
    next()
  })
}

/** True while browserSpeak is talking (keeps the utterance referenced for Chrome). */
export function browserSpeaking(): boolean {
  return liveUtterance !== null
}

// ---------- Listening (one utterance) ----------

interface SRAlternative {
  readonly transcript: string
  readonly confidence: number
}
interface SRResult {
  readonly isFinal: boolean
  readonly length: number
  readonly [index: number]: SRAlternative
}
interface SRResultEvent extends Event {
  readonly results: { readonly length: number; readonly [index: number]: SRResult }
}
interface SRInstance {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: SRResultEvent) => void) | null
  onerror: ((e: Event & { readonly error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type SRConstructor = new () => SRInstance

function recognitionCtor(): SRConstructor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: SRConstructor; webkitSpeechRecognition?: SRConstructor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const browserCanListen = (): boolean => recognitionCtor() !== null

export type BrowserListenError = 'unsupported' | 'permission-denied' | 'network' | 'audio-capture' | 'unknown'

export interface BrowserListenOptions {
  lang: string
  continuous?: boolean
  silenceMs: number
  maxMs: number
  onInterim?: (text: string) => void
  signal?: AbortSignal
}

/**
 * One utterance through webkitSpeechRecognition (interimResults on). Resolves with the transcript
 * (empty after silence or when stopped before any speech); rejects with a BrowserListenError string.
 */
export function browserListen(opts: BrowserListenOptions): Promise<RecognitionResult> {
  const Ctor = recognitionCtor()
  if (!Ctor) return Promise.reject<RecognitionResult>('unsupported' satisfies BrowserListenError)
  return new Promise<RecognitionResult>((resolve, reject) => {
    const rec = new Ctor()
    rec.lang = opts.lang
    rec.continuous = !!opts.continuous
    rec.interimResults = true
    rec.maxAlternatives = 1
    let finalText = ''
    let confidences: number[] = []
    let heard = false
    let error: BrowserListenError | null = null
    let silenceTimer: number | undefined
    const maxTimer = window.setTimeout(() => rec.stop(), opts.maxMs)
    const armSilence = () => {
      window.clearTimeout(silenceTimer)
      silenceTimer = window.setTimeout(() => (heard ? rec.stop() : rec.abort()), opts.silenceMs)
    }
    const onAbort = () => rec.abort()
    opts.signal?.addEventListener('abort', onAbort, { once: true })

    rec.onresult = (e) => {
      heard = true
      armSilence()
      let fin = ''
      let live = ''
      confidences = []
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i]
        const alt = r[0]
        if (!alt) continue
        if (r.isFinal) {
          fin += alt.transcript + ' '
          if (alt.confidence > 0) confidences.push(alt.confidence)
        } else live += alt.transcript + ' '
      }
      finalText = fin.replace(/\s+/g, ' ').trim()
      opts.onInterim?.((fin + live).replace(/\s+/g, ' ').trim())
    }
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') error = 'permission-denied'
      else if (e.error === 'network') error = 'network'
      else if (e.error === 'audio-capture') error = 'audio-capture'
      else error = 'unknown'
    }
    rec.onend = () => {
      window.clearTimeout(silenceTimer)
      window.clearTimeout(maxTimer)
      opts.signal?.removeEventListener('abort', onAbort)
      if (error) return reject(error)
      const confidence = confidences.length ? confidences.reduce((a, b) => a + b, 0) / confidences.length : null
      resolve({ transcript: finalText, confidence, wordCount: countWords(finalText) })
    }
    try {
      rec.start()
      armSilence()
    } catch {
      window.clearTimeout(maxTimer)
      reject('unknown' satisfies BrowserListenError)
    }
  })
}
