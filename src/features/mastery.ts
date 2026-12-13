/**
 * One place every explain-back score goes after it is shown (Session, Do it for me, Rubber Duck,
 * Try it in 60s, Commute Mode): updates the Mastery Map concept and its next Scheduler review.
 * Best-effort: a storage problem must never break the lesson.
 */
import { recordConceptScore } from '../store/repo.ts'
import type { ConceptRecord } from '../store/repo.ts'
import type { HelpStyle, SessionMode } from '../llm/types.ts'

export interface ExplainBackRecord {
  /** Short concept name (the lesson topic, a gap label…). */
  name: string
  score: number
  mode?: SessionMode
  keyConcept?: string
  sessionId?: string
  style?: HelpStyle
  at?: number
}

export function recordExplainBack(r: ExplainBackRecord): ConceptRecord | null {
  const name = r.name.trim().slice(0, 80)
  if (!name || !(r.score >= 1)) return null
  try {
    return recordConceptScore({ ...r, name })
  } catch {
    return null
  }
}
