import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReplyLanguage } from '../llm/types.ts'
import { getSettings } from '../store/settings.ts'
import { sarvamTranscribeBlob, sarvamUsable } from './sarvam.ts'
import { interceptTranscript, reportListen } from './voice.ts'
import type { SpeechLang } from './language.ts'

// --- Minimal Web Speech API typings (kept local to avoid clashing with lib.dom) ---
interface SRAlternative {
  readonly transcript: string
  readonly confidence: number
}
interface SRResult {
  readonly isFinal: boolean
  readonly length: number
  readonly [index: number]: SRAlternative
}
interface SRResultList {
  readonly length: number
  readonly [index: number]: SRResult
}
interface SRResultEvent extends Event {
  readonly resultIndex: number
  readonly results: SRResultList
}
interface SRErrorEvent extends Event {
  readonly error: string
}
interface SRInstance {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: SRResultEvent) => void) | null
  onerror: ((e: SRErrorEvent) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type SRConstructor = new () => SRInstance

function getRecognitionCtor(): SRConstructor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: SRConstructor; webkitSpeechRecognition?: SRConstructor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const speechRecognitionSupported = getRecognitionCtor() !== null

// --- Public types ---
export type MicPermission = 'unknown' | 'prompt' | 'granted' | 'denied'
export type RecognitionError = 'unsupported' | 'not-allowed' | 'audio-capture' | 'network' | 'other'

export interface RecognitionResult {
  transcript: string
  /** Average confidence of final segments, or null if the browser didn't report one (Chrome sometimes sends 0). */
  confidence: number | null
  wordCount: number
  /** The same speech recorded with MediaRecorder (when start() asked for it), for an exact Gemini transcript. */
  audio?: Blob | null
  /** Language reported by the Gemini / Sarvam transcript, if one replaced the Web Speech text. */
  lang?: ReplyLanguage | null
  /** Which engine produced `transcript` (set by this hook and voice.ts). */
  engine?: 'sarvam' | 'browser' | 'typed' | 'none'
  /** Id of a global voice command the transcript matched (only with `commands: true`, see commands.ts). */
  command?: string
}

export interface SpeechRecognitionOptions {
  /** BCP-47, e.g. en-IN / hi-IN / kn-IN */
  lang: string
  /** Keep listening across pauses (for long explain-back answers). Default false: stops at the first pause. */
  continuous?: boolean
  /** Stop if nothing is heard for this long. Default 8000ms. */
  silenceTimeoutMs?: number
  /** Called once per listen with the final transcript. */
  onResult?: (result: RecognitionResult) => void
  /** Called when listening ended because the user said nothing. */
  onSilence?: () => void
  /**
   * Match global voice commands (next / repeat / slower / switch language / stop, see commands.ts). A match
   * runs the command and sets `result.command`; the screen should then skip its own handling. Default false,
   * so screens that haven't been wired for it behave exactly as before.
   */
  commands?: boolean
}

/** Sarvam has this long to replace the Web Speech transcript before we use the Web Speech one. */
export const SARVAM_TRANSCRIPT_TIMEOUT_MS = 6000

/**
 * Sarvam codemix transcript of the recorded speech, or null (failed / empty / too slow).
 * Auto language in Settings → Sarvam detects the language itself.
 */
async function sarvamFinal(heard: RecognitionResult, audio: Blob, lang: string): Promise<RecognitionResult | null> {
  const started = performance.now()
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), SARVAM_TRANSCRIPT_TIMEOUT_MS)
  try {
    const want = getSettings().language === 'auto' ? null : (lang as SpeechLang)
    const out = await sarvamTranscribeBlob(audio, want, ctrl.signal)
    if (!out.transcript) return null
    reportListen({ engine: 'sarvam', fellBack: false, sttMs: Math.round(performance.now() - started) })
    // audio: null so the Gemini "exact transcript" pass (exactTranscript.ts) doesn't redo it.
    return { ...heard, transcript: out.transcript, confidence: null, wordCount: out.wordCount, lang: out.lang, audio: null, engine: 'sarvam' }
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

/** Per-listen overrides passed to start(). */
export interface ListenOverrides {
  continuous?: boolean
  silenceTimeoutMs?: number
  /** Hard cap on one listen (e.g. 60s for explain-back). */
  maxDurationMs?: number
  /** Also record the audio (MediaRecorder) so a better transcript can be made from it. */
  record?: boolean
}

/** Recordings are capped at 60 s (keeps uploads small). */
export const MAX_RECORDING_MS = 60_000
/** Set if recording alongside recognition breaks the mic on this device (some Android phones): stop recording. */
let recordingBroken = false

interface Recording {
  stream: MediaStream | null
  recorder: MediaRecorder | null
  chunks: Blob[]
  cancelled: boolean
  timer?: number
}

function startRecording(): Recording {
  const rec: Recording = { stream: null, recorder: null, chunks: [], cancelled: false }
  if (recordingBroken || typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return rec
  navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    .then((stream) => {
      if (rec.cancelled) return stream.getTracks().forEach((t) => t.stop())
      rec.stream = stream
      const recorder = new MediaRecorder(stream)
      rec.recorder = recorder
      recorder.ondataavailable = (e) => {
        if (e.data.size) rec.chunks.push(e.data)
      }
      recorder.start()
      rec.timer = window.setTimeout(() => recorder.state !== 'inactive' && recorder.stop(), MAX_RECORDING_MS)
    })
    .catch(() => {
      // No recording (permission / device): Web Speech still works on its own.
    })
  return rec
}

function releaseRecording(rec: Recording) {
  window.clearTimeout(rec.timer)
  rec.stream?.getTracks().forEach((t) => t.stop())
}

/** Stops the recorder and resolves with the audio (or null if nothing was recorded). */
function finishRecording(rec: Recording): Promise<Blob | null> {
  const recorder = rec.recorder
  if (!recorder) {
    rec.cancelled = true
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    const done = () => {
      releaseRecording(rec)
      resolve(rec.chunks.length ? new Blob(rec.chunks, { type: recorder.mimeType || 'audio/webm' }) : null)
    }
    if (recorder.state === 'inactive') return done()
    recorder.onstop = done
    recorder.stop()
    window.setTimeout(done, 1500) // safety: never hang on a stuck recorder
  })
}

function cancelRecording(rec: Recording | undefined) {
  if (!rec) return
  rec.cancelled = true
  if (rec.recorder && rec.recorder.state !== 'inactive') rec.recorder.stop()
  releaseRecording(rec)
}

export const MIN_CONFIDENCE = 0.6
export const MIN_WORDS = 3

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length
}

/** True when a result is too short or too uncertain to act on. */
export function isUnclear(r: RecognitionResult): boolean {
  return r.wordCount < MIN_WORDS || (r.confidence !== null && r.confidence < MIN_CONFIDENCE)
}

interface ListenSession {
  rec: SRInstance
  manualStop: boolean
  recording?: Recording
}

export function useSpeechRecognition(options: SpeechRecognitionOptions) {
  const optsRef = useRef(options)
  useEffect(() => {
    optsRef.current = options
  })

  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<RecognitionError | null>(null)
  const [permission, setPermission] = useState<MicPermission>('unknown')
  const sessionRef = useRef<ListenSession | null>(null)

  // Track mic permission where the Permissions API supports it (Chrome does).
  useEffect(() => {
    let status: PermissionStatus | null = null
    let cancelled = false
    const sync = () => {
      if (status) setPermission(status.state as MicPermission)
    }
    navigator.permissions
      ?.query({ name: 'microphone' as PermissionName })
      .then((s) => {
        if (cancelled) return
        status = s
        sync()
        s.addEventListener('change', sync)
      })
      .catch(() => {
        /* unsupported permission name */
      })
    return () => {
      cancelled = true
      status?.removeEventListener('change', sync)
    }
  }, [])

  const abort = useCallback(() => {
    const s = sessionRef.current
    sessionRef.current = null // detach first so onend is ignored
    s?.rec.abort()
    cancelRecording(s?.recording)
    setListening(false)
    setInterim('')
  }, [])

  const stop = useCallback(() => {
    const s = sessionRef.current
    if (!s) return
    s.manualStop = true
    s.rec.stop() // delivers whatever was heard
  }, [])

  const start = useCallback((overrides: ListenOverrides = {}) => {
    const Ctor = getRecognitionCtor()
    if (!Ctor) {
      setError('unsupported')
      return
    }
    abort()

    const { lang } = optsRef.current
    const continuous = overrides.continuous ?? optsRef.current.continuous ?? false
    const silenceTimeoutMs = overrides.silenceTimeoutMs ?? optsRef.current.silenceTimeoutMs ?? 8000
    const maxDurationMs = overrides.maxDurationMs
    const rec = new Ctor()
    rec.lang = lang
    rec.continuous = continuous
    rec.interimResults = true
    rec.maxAlternatives = 1

    // With Sarvam available, always record: its codemix transcript replaces the Web Speech one.
    const sarvam = sarvamUsable() && !recordingBroken
    const record = overrides.record || sarvam
    const session: ListenSession = { rec, manualStop: false, recording: record ? startRecording() : undefined }
    sessionRef.current = session

    let finalText = ''
    let confidences: number[] = []
    let heardSomething = false
    let silent = false
    let failed = false
    let timer: number | undefined
    let maxTimer: number | undefined

    const armSilenceTimer = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (heardSomething) {
          rec.stop() // long pause after speech: finish and deliver
        } else {
          silent = true
          rec.abort()
        }
      }, silenceTimeoutMs)
    }

    rec.onresult = (e) => {
      heardSomething = true
      armSilenceTimer()
      let fin = ''
      let live = ''
      confidences = []
      // Rebuild from the full list every time: robust across Chrome desktop/Android quirks.
      for (let i = 0; i < e.results.length; i++) {
        const result = e.results[i]
        const alt = result[0]
        if (!alt) continue
        if (result.isFinal) {
          fin += alt.transcript + ' '
          if (alt.confidence > 0) confidences.push(alt.confidence)
        } else {
          live += alt.transcript + ' '
        }
      }
      finalText = fin.replace(/\s+/g, ' ').trim()
      setInterim((fin + live).replace(/\s+/g, ' ').trim())
    }

    rec.onerror = (e) => {
      switch (e.error) {
        case 'no-speech':
          silent = true
          break
        case 'aborted':
          break
        case 'not-allowed':
        case 'service-not-allowed':
          failed = true
          setError('not-allowed')
          setPermission('denied')
          break
        case 'audio-capture':
          failed = true
          // Recording at the same time can take the mic away from recognition on some phones: stop recording.
          if (session.recording) recordingBroken = true
          setError('audio-capture')
          break
        case 'network':
          failed = true
          setError('network')
          break
        default:
          failed = true
          setError('other')
      }
    }

    rec.onend = () => {
      window.clearTimeout(timer)
      window.clearTimeout(maxTimer)
      if (sessionRef.current !== session) return // superseded or aborted on purpose
      sessionRef.current = null
      setListening(false)
      setInterim('')
      const opts = optsRef.current
      if (failed || !finalText) cancelRecording(session.recording)
      if (failed) return
      if (finalText) {
        const confidence = confidences.length
          ? confidences.reduce((a, b) => a + b, 0) / confidences.length
          : null
        const result: RecognitionResult = { transcript: finalText, confidence, wordCount: countWords(finalText), engine: 'browser' }
        const deliver = (r: RecognitionResult) => {
          const o = optsRef.current
          if (r.engine !== 'sarvam') reportListen({ engine: 'browser', fellBack: sarvam })
          const command = o.commands ? interceptTranscript(r.transcript) : null
          o.onResult?.(command ? { ...r, command } : r)
        }
        if (!session.recording) return deliver(result)
        void finishRecording(session.recording).then(async (audio) => {
          const better = sarvam && audio ? await sarvamFinal(result, audio, lang) : null
          // Without Sarvam, keep the audio for the Gemini exact-transcript pass the screen may run.
          deliver(better ?? { ...result, audio: overrides.record ? audio : null })
        })
      } else if (!session.manualStop && (silent || !heardSomething)) {
        opts.onSilence?.()
      }
    }

    setError(null)
    setInterim('')
    try {
      rec.start()
      setListening(true)
      armSilenceTimer()
      if (maxDurationMs) maxTimer = window.setTimeout(() => rec.stop(), maxDurationMs)
    } catch {
      sessionRef.current = null
      cancelRecording(session.recording)
      setError('other')
    }
  }, [abort])

  // Stop the mic when the component goes away.
  useEffect(() => abort, [abort])

  const clearError = useCallback(() => setError(null), [])

  return {
    supported: speechRecognitionSupported,
    listening,
    interim,
    error,
    permission,
    start,
    stop,
    abort,
    clearError,
  }
}
