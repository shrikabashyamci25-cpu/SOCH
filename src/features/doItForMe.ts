/**
 * "DO IT FOR ME" (Code + Subject sessions): SOCH completes the task fully (Fast solution), then gives a
 * short spoken walkthrough of how to do it yourself, then ONE scored check question (the lesson's
 * explain-back question). It is saved as a Fast session, so the dependence nudge still sees it.
 */
import type { TeachPlan } from '../llm/types.ts'

export const DO_IT_LINES = {
  thinking: 'Doing it for you…',
  done: "Done. Here's the full answer.",
  check: 'One quick check, so it sticks.',
} as const

function lower(s: string): string {
  const t = s.trim().replace(/[.!?]+$/, '')
  return t ? t[0].toLowerCase() + t.slice(1) : t
}

/** "Next time, to do it yourself: first, …. Then, …. Finally, …." — built from the plan's step titles. */
export function walkthroughSpeech(plan: TeachPlan): string {
  const titles = plan.steps.map((s) => lower(s.title)).filter(Boolean).slice(0, 5)
  if (!titles.length) return `Next time, to do it yourself, remember the key idea: ${plan.keyConcept}`
  const words = ['First', 'Then', 'Next', 'After that', 'Then']
  const parts = titles.map((t, i) => `${i === titles.length - 1 && i > 0 ? 'Finally' : words[i]}, ${t}.`)
  return `Next time, to do it yourself: ${parts.join(' ')}`
}
