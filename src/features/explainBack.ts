/* Pure helpers for "Explain it back". */
import type { ExplainBackScore } from '../llm/types.ts'
import { countWords } from '../voice/useSpeechRecognition.ts'

/** Below this the answer isn't scored; SOCH asks a guiding question instead. */
export const MIN_EXPLAIN_WORDS = 10
export const EXPLAIN_MAX_SECONDS = 60

export function isTooShort(explanation: string): boolean {
  return countWords(explanation) < MIN_EXPLAIN_WORDS
}

/** "4 out of 5! You got X. One more thing: Y." */
export function feedbackSpeech(r: ExplainBackScore): string {
  const parts = [`${r.score} out of 5!`, r.gotRight.trim()]
  if (r.toAdd.trim()) parts.push(`One more thing: ${r.toAdd.trim()}`)
  return parts.filter(Boolean).join(' ')
}

export const FALLBACK_GUIDE = 'Can you say a little more? Explain the why, in your own words.'
