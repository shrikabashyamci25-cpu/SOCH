/**
 * Shared pipeline-log helpers for a student turn (Session + Rubber Duck): remembers how the last input
 * arrived (voice / typed) and logs the "transcript" and "glossary fix" steps when a request begins.
 */
import type { RecognitionResult } from '../voice/useSpeechRecognition.ts'
import type { CorrectionResult } from '../voice/termCorrection.ts'
import { beginRequest, logStep } from './pipelineLog.ts'

export interface HeardInput {
  source: 'voice' | 'typed'
  raw: string
  confidence: number | null
  /** "Web Speech" or "Web Speech → Gemini exact transcript". */
  engine: string
  at: number
}

export function heardFromVoice(r: RecognitionResult): HeardInput {
  return {
    source: 'voice',
    raw: r.transcript,
    confidence: r.confidence,
    // exactTranscript() sets `lang` when Gemini's transcript replaced the Web Speech one.
    engine: r.lang !== undefined ? 'Web Speech → Gemini transcript' : 'Web Speech (Chrome)',
    at: Date.now(),
  }
}

export function heardFromTyping(text: string): HeardInput {
  return { source: 'typed', raw: text, confidence: null, engine: 'Typed fallback', at: Date.now() }
}

/** Inputs older than this aren't the source of the current request (e.g. a button tap). */
const FRESH_MS = 60_000

/**
 * Begin a request and log its transcript + glossary-fix steps.
 * `heard` is the last raw input (null / stale → the text came from a tap, e.g. a sample question).
 */
export function beginTurn(label: string, heard: HeardInput | null, corrected: CorrectionResult): string {
  const id = beginRequest(label)
  const fresh = heard && Date.now() - heard.at < FRESH_MS ? heard : null
  if (fresh) {
    const conf = fresh.confidence === null ? 'n/a' : `${Math.round(fresh.confidence * 100)}%`
    logStep(id, 'stt', 'Transcript', {
      input: fresh.source === 'voice' ? '(speech)' : '(typed)',
      output: fresh.raw,
      provider: fresh.engine,
      meta: fresh.source === 'voice' ? { confidence: conf, words: fresh.raw.trim().split(/\s+/).length } : undefined,
    })
  } else {
    logStep(id, 'stt', 'Transcript', { status: 'skipped', output: corrected.text, provider: 'Tapped a suggestion' })
  }
  const n = corrected.corrections.length
  logStep(id, 'term-correction', 'Glossary fix', {
    input: fresh?.raw ?? corrected.text,
    output: n ? corrected.corrections.map((c) => `${c.from} → ${c.to}`).join(', ') : 'No coding terms needed fixing.',
    provider: 'Term dictionary',
    meta: { fixes: n },
  })
  return id
}
