/**
 * STRICT MODE (Code + Subject sessions): no Fast style, no "Do it for me", no code until the student
 * explains their approach out loud, every hint costs score, and answers are timed.
 * Pure helpers + the on/off preference (localStorage, wrapped in try/catch).
 */
import type { ExplainBackScore } from '../llm/types.ts'

const KEY = 'soch.strictMode'

export function loadStrict(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function saveStrict(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    /* storage blocked: the toggle still works for this tab */
  }
}

/** What each kind of help costs, in score points (out of 5). */
export const STRICT_COST = {
  /** Re-explain simpler, a wrong-attempt hint, a guiding question. */
  hint: 0.5,
  /** Show the full solution. */
  reveal: 2,
  /** Ran out of time on an answer. */
  timeout: 1,
} as const

/** Seconds allowed per answer. */
export const STRICT_SECONDS = {
  approach: 90,
  do: 90,
  explain: 60,
} as const

export type TimedAnswer = keyof typeof STRICT_SECONDS

export interface StrictTally {
  hints: number
  reveals: number
  timeouts: number
}

export const EMPTY_TALLY: StrictTally = { hints: 0, reveals: 0, timeouts: 0 }

export function strictPenalty(t: StrictTally): number {
  return t.hints * STRICT_COST.hint + t.reveals * STRICT_COST.reveal + t.timeouts * STRICT_COST.timeout
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

export function tallyText(t: StrictTally): string {
  const parts: string[] = []
  if (t.hints) parts.push(plural(t.hints, 'hint'))
  if (t.reveals) parts.push(plural(t.reveals, 'reveal'))
  if (t.timeouts) parts.push(plural(t.timeouts, 'timeout'))
  return parts.length ? parts.join(', ') : 'no help used'
}

/** Applies the help penalty to an explain-back score (never below 1) and says why in `toAdd`. */
export function applyStrictPenalty(r: ExplainBackScore, t: StrictTally): ExplainBackScore {
  const penalty = strictPenalty(t)
  if (penalty <= 0) return r
  const score = Math.max(1, Math.round(r.score - penalty))
  if (score === r.score) return r
  const note = `Strict mode: ${r.score} became ${score} for ${tallyText(t)}.`
  return { ...r, score, toAdd: [r.toAdd.trim(), note].filter(Boolean).join(' ') }
}

/** Fixed lines SOCH speaks in strict mode. */
export const STRICT_LINES = {
  approach: "Strict mode. Before I show any code or working, tell me out loud how you would approach this. What would you do first, and why?",
  approachMore: 'Say a bit more. Which steps, in what order, and why does that work?',
  approachOk: "Good, that's your plan. Now let's do it, step by step.",
  approachTimeUp: "Time's up. Strict mode needs your plan first. Tap the mic and say it in a sentence or two.",
  doTimeUp: "Time's up. Here's the solution. That costs points in strict mode.",
  explainTimeUp: "Time's up. Strict mode scores what you said in time.",
  noFast: 'Fast mode is off in strict mode. Switch strict mode off to use it.',
  noDoItForMe: '"Do it for me" is off in strict mode.',
} as const
