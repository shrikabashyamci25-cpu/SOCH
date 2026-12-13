/**
 * SHARED VOICE: promise-based speak() / listen() behind a provider chain, so screens don't each wire up
 * speech themselves.
 *
 *   speak():  Sarvam Bulbul (server proxy) → browser speechSynthesis → silent (the text is on screen anyway)
 *   listen(): Sarvam STT, codemix (records the mic, server proxy) → browser webkitSpeechRecognition → typed input
 *
 * Every call returns which engine did the work, whether it had to fall back, and how long it took
 * (SpeakResult / ListenResult). Nothing here writes to features/pipelineLog.ts: callers log the result.
 *
 * Rules:
 *  - Barge-in: listen() stops any current speech first; stopSpeaking() cuts audio immediately.
 *  - Silence: listen() resolves with an empty transcript after `silenceMs` (default 8 s), so callers can say
 *    "Take your time. Tap the mic when you're ready." It does NOT fall back to typing for silence.
 *  - Sarvam speaks sentence-sized chunks, fetching the next while the current one plays. If a chunk fails,
 *    the rest of the text is spoken by the browser voice (and Sarvam is skipped for a minute, see sarvam.ts).
 *  - Sarvam listening falls back to the browser recogniser only when it could not start (no key, offline,
 *    no MediaRecorder). If it already recorded the answer, it never silently asks the student to speak
 *    again: it uses the browser's parallel transcript if there is one, else asks for typing.
 *  - Mic permission denied → straight to typed input.
 *  - Typed input needs a UI: register one with setTypedInput(). Without it, listen() rejects with
 *    VoiceError('unsupported' | 'permission-denied') and the caller shows its own type box.
 *  - Global voice commands (commands.ts) see every transcript through setTranscriptInterceptor(); a matched
 *    command comes back as `result.command`, and the caller should not treat the transcript as a question.
 */
import { useSyncExternalStore } from 'react'
import { getSettings, clampRate } from '../store/settings.ts'
import type { SpeechLang } from './language.ts'
import type { RecognitionResult } from './useSpeechRecognition.ts'
import {
  browserCanListen,
  browserListen,
  browserSpeak,
  browserStopSpeaking,
  speechSynthesisSupported,
  splitForSpeech,
} from './browserVoice.ts'
import type { BrowserListenError } from './browserVoice.ts'
import { canRecord, recordUtterance } from './recorder.ts'
import type { RecordError } from './recorder.ts'
import {
  SARVAM_TTS_CHUNK_CHARS,
  base64ToBlob,
  getSarvamStatus,
  sarvamTranscribeBlob,
  sarvamTts,
  sarvamUsable,
  sarvamUsableSoon,
} from './sarvam.ts'

export type { SpeechLang }

/** Which engine spoke or listened. "none": no engine could (speech is skipped; text stays on screen). */
export type VoiceEngine = 'sarvam' | 'browser' | 'typed' | 'none'

export const VOICE_ENGINE_LABEL: Record<VoiceEngine, string> = {
  sarvam: 'Sarvam',
  browser: 'Browser voice',
  typed: 'Typing',
  none: 'No voice',
}

export interface SpeakOptions {
  lang: SpeechLang
  /** 0.5–2; defaults to the Settings voice speed. */
  rate?: number
  /** Abort = stop speaking now (barge-in). */
  signal?: AbortSignal
  /**
   * Cancel what is playing (and anything queued) and speak this now. Only for a user action
   * (replay, repeat). Default false: the line waits for the current one to finish.
   */
  interrupt?: boolean
}

export interface SpeakResult {
  /** The line this result is for. */
  text: string
  /** True when it finished, false when stopped (stop / barge-in / a user action) or cancelled while queued. */
  completed: boolean
  /** The engine that spoke (the last one, if it fell back mid-way). */
  engine: VoiceEngine
  /** True when an earlier engine failed and a later one took over. */
  fellBack: boolean
  /** Wall time from call to end of speech. */
  ms: number
  /** Time until the first audio started (Sarvam: network + synthesis of the first chunk). */
  firstAudioMs: number | null
  /** Why the earlier engine failed, when fellBack. */
  error?: string
}

export interface ListenOptions {
  lang: SpeechLang
  /** null / omitted with Sarvam = auto-detect the language (Settings → Auto). Default: from Settings. */
  detectLanguage?: boolean
  /** Keep listening across pauses (long explain-back answers). Default false. */
  continuous?: boolean
  /** Give up after this much silence before any speech (default 8000). */
  silenceMs?: number
  /** Hard cap on one answer (default 60000). */
  maxMs?: number
  /** Live partial transcript (browser recogniser; Sarvam itself only gives the final text). */
  onInterim?: (text: string) => void
  /** Why typing is being offered, for the typed-input UI. */
  typedPrompt?: string
  signal?: AbortSignal
}

export interface ListenResult extends RecognitionResult {
  engine: VoiceEngine
  fellBack: boolean
  /** Wall time from call to final transcript. */
  ms: number
  /** Time spent turning audio into text after the student stopped (Sarvam), if any. */
  sttMs?: number
  /** Why the earlier engine failed, when fellBack. */
  error?: string
  /** Id of a global voice command (commands.ts) the transcript matched, e.g. "global.next". */
  command?: string
}

export type VoiceErrorKind = 'unsupported' | 'permission-denied' | 'no-speech' | 'network' | 'aborted' | 'unknown'

export class VoiceError extends Error {
  readonly kind: VoiceErrorKind
  /** speak(): text not spoken yet, for the next engine. */
  readonly remainingText?: string
  /** listen(): the student already spoke (don't make them repeat it to another mic engine). */
  readonly heard?: boolean
  /** listen(): a transcript from a parallel engine, usable as the fallback. */
  readonly partial?: RecognitionResult | null
  constructor(
    kind: VoiceErrorKind,
    message: string,
    extra: { remainingText?: string; heard?: boolean; partial?: RecognitionResult | null } = {},
  ) {
    super(message)
    this.name = 'VoiceError'
    this.kind = kind
    this.remainingText = extra.remainingText
    this.heard = extra.heard
    this.partial = extra.partial
  }
}

/** Internal listen options with defaults filled in. */
interface ListenRun extends Required<Pick<ListenOptions, 'lang' | 'continuous' | 'silenceMs' | 'maxMs'>> {
  detectLanguage: boolean
  onInterim?: (text: string) => void
  typedPrompt?: string
  signal: AbortSignal
}

interface SpeakRun extends Required<Pick<SpeakOptions, 'lang' | 'rate'>> {
  signal: AbortSignal
  /** Call when audio actually starts. */
  onStart: () => void
}

/** One speech engine. speak() resolves true/false (finished/interrupted) or throws VoiceError. */
export interface VoiceProvider {
  id: VoiceEngine
  label: string
  /** Can this provider speak / listen right now? */
  canSpeak(): boolean
  canListen(): boolean
  speak(text: string, opts: SpeakRun): Promise<boolean>
  stopSpeaking(): void
  /** Rejects with VoiceError. */
  listen(opts: ListenRun): Promise<RecognitionResult & { sttMs?: number }>
}

// ───────────────────────────── status store (StatusPill, hooks) ─────────────────────────────

export interface VoiceStatus {
  speaking: boolean
  listening: boolean
  lastSpeak: SpeakResult | null
  lastListen: Omit<ListenResult, 'audio'> | null
}

let state: VoiceStatus = { speaking: false, listening: false, lastSpeak: null, lastListen: null }
const listeners = new Set<() => void>()
function patch(p: Partial<VoiceStatus>) {
  state = { ...state, ...p }
  listeners.forEach((l) => l())
}

export function getVoiceStatus(): VoiceStatus {
  return state
}

/** Subscribe to voice status changes outside React (e.g. the pipeline log). Returns an unsubscribe function. */
export function onVoiceStatus(listener: (status: VoiceStatus) => void): () => void {
  const l = () => listener(state)
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useVoiceStatus(): VoiceStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    getVoiceStatus,
    getVoiceStatus,
  )
}

/** The engine speak() would try first right now (for status UI before anything was said). */
export function expectedSpeakEngine(): VoiceEngine {
  return providers.find((p) => p.canSpeak())?.id ?? 'none'
}

/** The engine listen() would try first right now. */
export function expectedListenEngine(): VoiceEngine {
  return providers.find((p) => p.canListen())?.id ?? 'none'
}

// ───────────────────────────── providers ─────────────────────────────

/** Sarvam Bulbul (speech) + Saaras codemix (recognition) through SOCH's server proxy. */
export function sarvamVoice(): VoiceProvider {
  let current: HTMLAudioElement | null = null
  let currentUrl: string | null = null

  const release = () => {
    current?.pause()
    current = null
    if (currentUrl) URL.revokeObjectURL(currentUrl)
    currentUrl = null
  }

  /** Plays one clip: true at the end, false if aborted; rejects if the browser refuses to play it. */
  const play = (blob: Blob, signal: AbortSignal) =>
    new Promise<boolean>((resolve, reject) => {
      release()
      if (signal.aborted) return resolve(false)
      currentUrl = URL.createObjectURL(blob)
      const audio = new Audio(currentUrl)
      current = audio
      const onAbort = () => {
        release()
        resolve(false)
      }
      signal.addEventListener('abort', onAbort, { once: true })
      audio.onended = () => {
        signal.removeEventListener('abort', onAbort)
        release()
        resolve(true)
      }
      audio.onerror = () => {
        signal.removeEventListener('abort', onAbort)
        release()
        reject(new Error('The audio could not be played.'))
      }
      audio.play().catch((e: unknown) => {
        signal.removeEventListener('abort', onAbort)
        release()
        reject(e instanceof Error ? e : new Error('Playback was blocked.'))
      })
    })

  return {
    id: 'sarvam',
    label: 'Sarvam',
    canSpeak: () => sarvamUsable() && typeof Audio !== 'undefined',
    canListen: () => sarvamUsable() && canRecord(),
    stopSpeaking: release,

    async speak(text, { lang, rate, signal, onStart }) {
      const chunks = splitForSpeech(text, SARVAM_TTS_CHUNK_CHARS)
      const fetchChunk = (i: number) => {
        const p = sarvamTts(chunks[i], lang, rate, signal)
        p.catch(() => {}) // handled when awaited; avoids an unhandled rejection if we stop early
        return p
      }
      let next = chunks.length ? fetchChunk(0) : null
      for (let i = 0; i < chunks.length; i++) {
        const remaining = () => chunks.slice(i).join(' ')
        let clip
        try {
          clip = await next!
        } catch (e) {
          if (signal.aborted) return false
          throw new VoiceError('network', e instanceof Error ? e.message : 'Sarvam voice failed.', { remainingText: remaining() })
        }
        next = i + 1 < chunks.length ? fetchChunk(i + 1) : null
        try {
          if (i === 0) onStart()
          if (!(await play(base64ToBlob(clip.audio, clip.mimeType), signal))) return false
        } catch (e) {
          throw new VoiceError('unknown', e instanceof Error ? e.message : 'Playback failed.', { remainingText: remaining() })
        }
      }
      return true
    },

    async listen(opts) {
      // Run the browser recogniser alongside for live interim text and as a backup transcript.
      // Not on Android: recording and recognising at once can take the mic away from one of them.
      const parallel = browserCanListen() && !/Android/i.test(navigator.userAgent)
      const stopParallel = new AbortController()
      const backup = parallel
        ? browserListen({
            lang: opts.lang,
            continuous: true,
            silenceMs: opts.maxMs,
            maxMs: opts.maxMs,
            onInterim: opts.onInterim,
            signal: AbortSignal.any([stopParallel.signal, opts.signal]),
          }).catch(() => null)
        : Promise.resolve(null)

      let rec
      try {
        rec = await recordUtterance({
          silenceMs: opts.silenceMs,
          endSilenceMs: opts.continuous ? 3500 : 1500,
          maxMs: opts.maxMs,
          signal: opts.signal,
        })
      } catch (e) {
        stopParallel.abort()
        const kind = e === ('permission-denied' satisfies RecordError) ? 'permission-denied' : 'unsupported'
        throw new VoiceError(kind, kind === 'permission-denied' ? 'Microphone permission was denied.' : 'Could not record audio.')
      } finally {
        // Give the recogniser a moment to finalise what it heard, then stop it.
        window.setTimeout(() => stopParallel.abort(), 400)
      }
      if (opts.signal.aborted) throw new VoiceError('aborted', 'Stopped.')
      if (!rec.audio) return { transcript: '', confidence: null, wordCount: 0 }

      const sttStart = performance.now()
      try {
        const out = await sarvamTranscribeBlob(rec.audio, opts.detectLanguage ? null : opts.lang, opts.signal)
        if (!out.transcript) {
          const b = await backup
          if (b?.transcript) return b // Sarvam heard nothing; the browser did
        }
        return {
          transcript: out.transcript,
          confidence: null,
          wordCount: out.wordCount,
          lang: out.lang,
          sttMs: Math.round(performance.now() - sttStart),
        }
      } catch (e) {
        if (opts.signal.aborted) throw new VoiceError('aborted', 'Stopped.')
        throw new VoiceError('network', e instanceof Error ? e.message : 'Sarvam could not transcribe that.', {
          heard: true,
          partial: await backup,
        })
      }
    },
  }
}

/** The browser's Web Speech API (Chrome desktop + Android). */
export function webSpeechVoice(): VoiceProvider {
  return {
    id: 'browser',
    label: 'Browser voice',
    canSpeak: () => speechSynthesisSupported,
    canListen: browserCanListen,
    stopSpeaking: browserStopSpeaking,
    async speak(text, { lang, rate, signal, onStart }) {
      onStart()
      const onAbort = () => browserStopSpeaking()
      signal.addEventListener('abort', onAbort, { once: true })
      try {
        return await browserSpeak(splitForSpeech(text), lang, rate)
      } finally {
        signal.removeEventListener('abort', onAbort)
      }
    },
    async listen(opts) {
      try {
        return await browserListen(opts)
      } catch (e) {
        const err = e as BrowserListenError
        if (opts.signal.aborted) throw new VoiceError('aborted', 'Stopped.')
        if (err === 'permission-denied') throw new VoiceError('permission-denied', 'Microphone permission was denied.')
        if (err === 'unsupported') throw new VoiceError('unsupported', 'This browser has no speech recognition.')
        throw new VoiceError(err === 'network' ? 'network' : 'unknown', `Speech recognition failed (${err}).`)
      }
    },
  }
}

/** Asks the student to type. Registered by the app (see setTypedInput). Resolves null if they cancel. */
export type TypedInputHandler = (req: { lang: SpeechLang; reason: string; signal: AbortSignal }) => Promise<string | null>

let typedInput: TypedInputHandler | null = null

/** Register the UI that collects typed input when no mic engine works. Returns an unregister function. */
export function setTypedInput(handler: TypedInputHandler | null): () => void {
  typedInput = handler
  return () => {
    if (typedInput === handler) typedInput = null
  }
}

/** Typed input: the last resort for listen(). Never speaks. */
export function typedVoice(): VoiceProvider {
  return {
    id: 'typed',
    label: 'Typing',
    canSpeak: () => false,
    canListen: () => typedInput !== null,
    stopSpeaking: () => {},
    speak: async () => true,
    async listen(opts) {
      if (!typedInput) throw new VoiceError('unsupported', 'No typed input is available here.')
      const text = (await typedInput({ lang: opts.lang, reason: opts.typedPrompt ?? '', signal: opts.signal }))?.trim() ?? ''
      return { transcript: text, confidence: 1, wordCount: text ? text.split(/\s+/).length : 0 }
    },
  }
}

let providers: VoiceProvider[] = [sarvamVoice(), webSpeechVoice(), typedVoice()]

/** Set the provider chain used by speak() / listen(). Default: Sarvam → browser → typed. */
export function setVoiceProviders(next: VoiceProvider[]): void {
  stopAll()
  providers = next
}

export function getVoiceProviders(): readonly VoiceProvider[] {
  return providers
}

// ───────────────────────────── speak ─────────────────────────────

let speakCtrl: AbortController | null = null
let lastSpoken: { text: string; lang: SpeechLang } | null = null

/** Lines wait in this chain so SOCH never talks over (or cuts off) itself. */
let speechQueue: Promise<void> = Promise.resolve()
/** Bumped by stopSpeaking(): queued lines from before the stop are dropped. */
let queueGen = 0

/** Stop speaking now and drop anything queued (barge-in, stop, leaving a screen, a user action). */
export function stopSpeaking(): void {
  queueGen++
  speakCtrl?.abort()
  speakCtrl = null
  providers.forEach((p) => p.stopSpeaking())
  if (state.speaking) patch({ speaking: false })
}

/**
 * Speak through the provider chain. Never rejects. Lines are queued: a new line waits for the current
 * one to finish instead of cutting it off. Only stopSpeaking() / `interrupt: true` (user actions) cancel.
 */
export async function speak(text: string, opts: SpeakOptions): Promise<SpeakResult> {
  if (opts.interrupt) stopSpeaking()
  const gen = queueGen
  const waitFor = speechQueue
  let done!: () => void
  speechQueue = new Promise<void>((r) => (done = r))
  const queuedAt = performance.now()
  try {
    await waitFor
    if (gen !== queueGen || opts.signal?.aborted) {
      // Cancelled while waiting its turn.
      return { text, completed: false, engine: 'none', fellBack: false, ms: Math.round(performance.now() - queuedAt), firstAudioMs: null }
    }
    return await speakNow(text, opts)
  } finally {
    done()
  }
}

async function speakNow(text: string, opts: SpeakOptions): Promise<SpeakResult> {
  const start = performance.now()
  const ctrl = new AbortController()
  speakCtrl = ctrl
  const signal = opts.signal ? AbortSignal.any([ctrl.signal, opts.signal]) : ctrl.signal
  const rate = clampRate(opts.rate ?? getSettings().voiceRate)
  lastSpoken = { text, lang: opts.lang }

  // Let the first Sarvam health check finish (only the very first call waits, ~100 ms).
  if (getSarvamStatus() === 'checking') await sarvamUsableSoon()

  let rest = text
  let fellBack = false
  let error: string | undefined
  let engine: VoiceEngine = 'none'
  let firstAudioMs: number | null = null
  let completed = true
  if (rest.trim()) patch({ speaking: true })

  for (const p of providers) {
    if (!rest.trim() || signal.aborted) break
    if (!p.canSpeak()) continue
    engine = p.id
    try {
      const onStart = () => {
        firstAudioMs ??= Math.round(performance.now() - start)
      }
      completed = await p.speak(rest, { lang: opts.lang, rate, signal, onStart })
      rest = ''
      break
    } catch (e) {
      fellBack = true
      error = e instanceof Error ? e.message : String(e)
      if (e instanceof VoiceError && e.remainingText !== undefined) rest = e.remainingText
    }
  }
  if (signal.aborted) completed = false
  if (speakCtrl === ctrl) {
    speakCtrl = null
    patch({ speaking: false })
  }
  const result: SpeakResult = { text, completed, engine, fellBack, ms: Math.round(performance.now() - start), firstAudioMs, error }
  patch({ lastSpeak: result })
  return result
}

/** Say the last spoken text again (the "repeat" voice command). Resolves null if nothing was said yet. */
export function repeatLast(rate?: number): Promise<SpeakResult> | null {
  return lastSpoken ? speak(lastSpoken.text, { lang: lastSpoken.lang, rate, interrupt: true }) : null
}

export function lastSpokenText(): { text: string; lang: SpeechLang } | null {
  return lastSpoken
}

// ───────────────────────────── listen ─────────────────────────────

let listenCtrl: AbortController | null = null

/** Returns a command id when a transcript is a global voice command (installed by commands.ts). */
export type TranscriptInterceptor = (transcript: string) => string | null
let interceptor: TranscriptInterceptor | null = null

export function setTranscriptInterceptor(fn: TranscriptInterceptor | null): () => void {
  interceptor = fn
  return () => {
    if (interceptor === fn) interceptor = null
  }
}

/** Run a transcript from any source (e.g. the older recognition hooks) through the global commands. */
export function interceptTranscript(transcript: string): string | null {
  try {
    return interceptor?.(transcript) ?? null
  } catch {
    return null
  }
}

/** Record a listen that happened outside listen() (the useSpeechRecognition hook), for the status pill. */
export function reportListen(r: { engine: VoiceEngine; fellBack: boolean; sttMs?: number }): void {
  patch({
    lastListen: { transcript: '', confidence: null, wordCount: 0, ms: 0, ...r },
  })
}

export function stopListening(): void {
  listenCtrl?.abort()
  listenCtrl = null
  if (state.listening) patch({ listening: false })
}

/**
 * Listen once through the provider chain (see the file comment for the fallback rules).
 * Rejects with VoiceError only when no engine at all could take the answer, or when stopped ('aborted').
 */
export async function listen(opts: ListenOptions): Promise<ListenResult> {
  stopSpeaking() // barge-in
  stopListening()
  const start = performance.now()
  const ctrl = new AbortController()
  listenCtrl = ctrl
  const signal = opts.signal ? AbortSignal.any([ctrl.signal, opts.signal]) : ctrl.signal
  const run: ListenRun = {
    lang: opts.lang,
    detectLanguage: opts.detectLanguage ?? getSettings().language === 'auto',
    continuous: opts.continuous ?? false,
    silenceMs: opts.silenceMs ?? 8000,
    maxMs: opts.maxMs ?? 60_000,
    onInterim: opts.onInterim,
    typedPrompt: opts.typedPrompt,
    signal,
  }
  if (getSarvamStatus() === 'checking') await sarvamUsableSoon()
  patch({ listening: true })

  let fellBack = false
  let error: string | undefined
  let lastError: VoiceError | null = null
  let micDead = false // permission denied or the answer was already heard: skip other mic engines
  const finish = (r: RecognitionResult & { sttMs?: number }, engine: VoiceEngine): ListenResult => {
    const result: ListenResult = { ...r, engine, fellBack, error, ms: Math.round(performance.now() - start) }
    const command = result.transcript ? interceptTranscript(result.transcript) : null
    if (command) result.command = command
    const { audio: _audio, ...status } = result
    patch({ lastListen: status })
    return result
  }

  try {
    for (const p of providers) {
      if (signal.aborted) break
      if (!p.canListen()) continue
      if (micDead && p.id !== 'typed') continue
      try {
        return finish(await p.listen(run), p.id)
      } catch (e) {
        const err = e instanceof VoiceError ? e : new VoiceError('unknown', String(e))
        if (err.kind === 'aborted' || signal.aborted) throw new VoiceError('aborted', 'Stopped.')
        lastError = err
        fellBack = true
        error = err.message
        if (err.partial?.transcript) return finish(err.partial, 'browser')
        if (err.kind === 'permission-denied' || err.heard) micDead = true
        if (err.heard) run.typedPrompt ??= "Sorry, I couldn't catch that. Please type it."
      }
    }
    if (signal.aborted) throw new VoiceError('aborted', 'Stopped.')
    throw lastError ?? new VoiceError('unsupported', 'No microphone or speech recognition is available. Please type instead.')
  } finally {
    if (listenCtrl === ctrl) {
      listenCtrl = null
      patch({ listening: false })
    }
  }
}

/** Stop both speaking and listening (e.g. leaving a screen, or the "stop" voice command). */
export function stopAll(): void {
  stopSpeaking()
  stopListening()
}
