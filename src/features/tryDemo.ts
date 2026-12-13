/**
 * "Try it in 60s": a guided run of the real pipeline on one preloaded Kanglish doubt
 * (teach → explain-back → score → honesty check).
 *
 * Every call goes to the configured provider first (Gemini / server / OpenAI) with a time limit.
 * If it fails, times out, or returns something unusable, the same call is answered by the scripted
 * demo provider (the cached answers in src/demo/code-duplicates.json), so the guided demo never breaks.
 * With no key at all it simply runs on the demo provider.
 */
import script from '../demo/try-60s.json'
import { demoProvider } from '../llm/demoProvider.ts'
import { buildProvider, resolveProviderId } from '../llm/provider.ts'
import { checkServer, getServerStatus } from '../llm/serverHealth.ts'
import type { ExplainBackScore, LLMProvider, ReplyLanguage, TeachPlan } from '../llm/types.ts'
import { getSettings } from '../store/settings.ts'
import { runHonestyCheck } from './honesty.ts'
import type { HonestyResult } from './honesty.ts'

export const TRY_SCRIPT = {
  question: script.question,
  code: script.code,
  explanation: script.explanation,
  claim: script.claim,
  language: script.language as ReplyLanguage,
  maxSteps: script.maxSteps,
}

/** Where an answer came from: the live AI, the cached demo answer after a live failure, or Demo mode. */
export type AnswerSource = 'live' | 'cached' | 'demo'

export interface Sourced<T> {
  value: T
  source: AnswerSource
  /** Why the live call wasn't used (only when source is 'cached'). */
  reason?: string
}

const TIMEOUT_MS = { teach: 20000, score: 15000, honesty: 25000 }

/** The raw configured provider (no per-call demo fallback: this module does its own). */
export async function resolveTryProvider(): Promise<LLMProvider> {
  const s = getSettings()
  let id = resolveProviderId(s, getServerStatus())
  if (id === null) id = resolveProviderId(s, await checkServer()) ?? 'demo'
  return id === 'demo' ? demoProvider : buildProvider(id, s)
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = window.setTimeout(() => reject(new Error(`No answer within ${Math.round(ms / 1000)}s.`)), ms)
    p.then(
      (v) => {
        window.clearTimeout(t)
        resolve(v)
      },
      (e: unknown) => {
        window.clearTimeout(t)
        reject(e)
      },
    )
  })
}

/** Live call with a time limit and a validity check; the cached call if anything goes wrong. */
async function liveOrCached<T>(
  provider: LLMProvider,
  live: (p: LLMProvider) => Promise<T>,
  ms: number,
  valid: (v: T) => boolean,
): Promise<Sourced<T>> {
  if (provider.id === 'demo') return { value: await live(demoProvider), source: 'demo' }
  try {
    const value = await withTimeout(live(provider), ms)
    if (valid(value)) return { value, source: 'live' }
    return { value: await live(demoProvider), source: 'cached', reason: 'The live answer was incomplete.' }
  } catch (e) {
    const reason = e instanceof Error && e.message ? e.message : 'The live AI failed.'
    return { value: await live(demoProvider), source: 'cached', reason }
  }
}

/** Lesson context for the honesty check (same shape as the core loop's). */
function context(plan?: TeachPlan): string {
  const parts = [`Doubt: ${TRY_SCRIPT.question}`]
  if (plan) parts.push(`Topic: ${plan.topic}`, `Key concept: ${plan.keyConcept}`)
  parts.push(`Student's code:\n${TRY_SCRIPT.code}`)
  return parts.join('\n')
}

export function tryTeach(provider: LLMProvider): Promise<Sourced<TeachPlan>> {
  return liveOrCached(
    provider,
    (p) => p.teach({ mode: 'code', question: TRY_SCRIPT.question, code: TRY_SCRIPT.code, language: TRY_SCRIPT.language }),
    TIMEOUT_MS.teach,
    (plan) => plan.steps.length > 0 && !!plan.explainBackQuestion && !!plan.keyConcept,
  )
}

export function tryScore(provider: LLMProvider, plan: TeachPlan): Promise<Sourced<ExplainBackScore>> {
  return liveOrCached(
    provider,
    (p) =>
      p.scoreExplanation({
        question: TRY_SCRIPT.question,
        keyConcept: plan.keyConcept,
        explainBackQuestion: plan.explainBackQuestion,
        explanation: TRY_SCRIPT.explanation,
        language: TRY_SCRIPT.language,
      }),
    TIMEOUT_MS.score,
    // The sample answer is on topic; an "off-topic" verdict means the live call misfired.
    (r) => !r.offTopic && r.score >= 1 && r.score <= 5 && !!r.gotRight,
  ).then((r) => ({ ...r, value: { ...r.value, keyConcept: r.value.keyConcept || plan.keyConcept } }))
}

export function tryHonesty(provider: LLMProvider): Promise<Sourced<HonestyResult>> {
  return liveOrCached(
    provider,
    (p) => runHonestyCheck(p, TRY_SCRIPT.claim, context(), TRY_SCRIPT.language),
    TIMEOUT_MS.honesty,
    (r) => !!r.answerAsAsked && !!r.answerNeutral && (!r.disagrees || !!r.critique),
  )
}
