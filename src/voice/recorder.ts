/**
 * Record one spoken answer with the microphone and stop by itself: after `silenceMs` with no speech at all,
 * after `endSilenceMs` of quiet once the student has spoken, or at `maxMs`. Speech is detected from the
 * microphone level (RMS), so this works in any browser with MediaRecorder, with or without Web Speech.
 */

export interface RecordOptions {
  /** Give up if nothing is said for this long. */
  silenceMs: number
  /** Quiet after speech that ends the answer (longer for continuous answers). */
  endSilenceMs: number
  maxMs: number
  signal?: AbortSignal
  /** Called once, when speech is first heard. */
  onSpeech?: () => void
}

export interface Recorded {
  /** null when nothing was said. */
  audio: Blob | null
  heardSpeech: boolean
  ms: number
}

export type RecordError = 'unsupported' | 'permission-denied' | 'audio-capture'

/** RMS level (0–1) above which a frame counts as speech. Quiet rooms sit near 0.005–0.01. */
const SPEECH_LEVEL = 0.025
const FRAME_MS = 50

export const canRecord = (): boolean =>
  typeof MediaRecorder !== 'undefined' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

/** Rejects with a RecordError string. */
export async function recordUtterance(opts: RecordOptions): Promise<Recorded> {
  if (!canRecord()) throw 'unsupported' satisfies RecordError
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
  } catch (e) {
    const name = e instanceof DOMException ? e.name : ''
    throw (name === 'NotAllowedError' || name === 'SecurityError' ? 'permission-denied' : 'audio-capture') satisfies RecordError
  }
  if (opts.signal?.aborted) {
    stream.getTracks().forEach((t) => t.stop())
    return { audio: null, heardSpeech: false, ms: 0 }
  }

  const started = performance.now()
  const ctx = new AudioContext()
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 1024
  ctx.createMediaStreamSource(stream).connect(analyser)
  const buf = new Float32Array(analyser.fftSize)
  const recorder = new MediaRecorder(stream)
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data)
  }

  return new Promise<Recorded>((resolve) => {
    let heardSpeech = false
    let lastLoud = started
    let cancelled = false
    let done = false

    const finish = () => {
      if (done) return
      done = true
      window.clearInterval(timer)
      opts.signal?.removeEventListener('abort', onAbort)
      let closed = false
      const close = () => {
        if (closed) return
        closed = true
        stream.getTracks().forEach((t) => t.stop())
        ctx.close().catch(() => {})
        const ms = Math.round(performance.now() - started)
        const audio = heardSpeech && !cancelled && chunks.length ? new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }) : null
        resolve({ audio, heardSpeech, ms })
      }
      if (recorder.state === 'inactive') return close()
      recorder.onstop = close
      recorder.stop()
      window.setTimeout(close, 1500) // never hang on a stuck recorder
    }
    const onAbort = () => {
      cancelled = true
      finish()
    }
    opts.signal?.addEventListener('abort', onAbort, { once: true })

    const timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(buf)
      let sum = 0
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
      const now = performance.now()
      if (Math.sqrt(sum / buf.length) > SPEECH_LEVEL) {
        if (!heardSpeech) opts.onSpeech?.()
        heardSpeech = true
        lastLoud = now
      }
      const elapsed = now - started
      if (elapsed >= opts.maxMs) return finish()
      if (!heardSpeech && elapsed >= opts.silenceMs) return finish()
      if (heardSpeech && now - lastLoud >= opts.endSilenceMs) return finish()
    }, FRAME_MS)

    recorder.start()
  })
}
