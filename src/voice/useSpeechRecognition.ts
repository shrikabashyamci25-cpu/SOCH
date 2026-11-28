import { useCallback, useEffect, useRef, useState } from 'react'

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
}

/** Per-listen overrides passed to start(). */
export interface ListenOverrides {
  continuous?: boolean
  silenceTimeoutMs?: number
  /** Hard cap on one listen (e.g. 60s for explain-back). */
  maxDurationMs?: number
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

    const session: ListenSession = { rec, manualStop: false }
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
      if (failed) return
      const opts = optsRef.current
      if (finalText) {
        const confidence = confidences.length
          ? confidences.reduce((a, b) => a + b, 0) / confidences.length
          : null
        opts.onResult?.({ transcript: finalText, confidence, wordCount: countWords(finalText) })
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
