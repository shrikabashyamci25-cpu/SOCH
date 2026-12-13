/**
 * SHARED LLM CALL (skeleton) — one generic ask() for new features (Rubber Duck, Lecture Capture,
 * Mastery Map, Scheduler…) behind a provider + fallback interface.
 *
 * Status: signatures only. The existing task-specific interface (LLMProvider in types.ts: teach,
 * scoreExplanation, judgeHonesty, …) is unchanged and still used by Code / Subject / Viva / Build.
 *
 * TODO(llm):
 *  - Providers: wrap the existing Gemini direct (geminiShared.ts), server proxy (serverProvider.ts)
 *    and OpenAI-compatible (openaiProvider.ts) HTTP calls; demo provider answers from src/demo/*.json.
 *  - Auto chain like provider.ts: own Gemini key → Gemini; else proxy with a key → Server; else Demo.
 *  - withAskFallback(): next provider on error / timeout; Demo last so it never fails with zero keys.
 *  - askJson(): ask for JSON, strip ``` fences, try/catch parse, retry once (see json.ts), then validate.
 *  - Every prompt text goes in prompts.ts. Never log or persist keys.
 *  - Record each call in features/pipelineLog.ts (kinds "llm", "parse", "fallback").
 */
import { notImplemented } from '../app/notImplemented.ts'
import type { ProviderId, ReplyLanguage } from './types.ts'

export interface AskRequest {
  /** User-turn text (built by a function in prompts.ts). */
  prompt: string
  /** System instruction (also from prompts.ts). */
  system?: string
  /** Ask the model for JSON output. */
  json?: boolean
  /** Reply language / mix; technical terms always stay in English. */
  language?: ReplyLanguage
  /** Per-call time limit before falling back (default 20000). */
  timeoutMs?: number
  /** Turn off model "thinking" for speed where supported. */
  fast?: boolean
  /** Short label for the "Under the hood" drawer, e.g. "rubber-duck: next question". */
  tag?: string
  signal?: AbortSignal
}

export interface AskResult<T = string> {
  /** Raw model text. */
  text: string
  /** Parsed + validated value (askJson only). */
  data: T
  /** Which provider actually answered. */
  provider: ProviderId
  model?: string
  /** True when an earlier provider in the chain failed and a later one answered. */
  fellBack: boolean
  ms: number
}

/** One model backend for ask(). */
export interface AskProvider {
  id: ProviderId
  label: string
  /** Rejects with LLMError (types.ts) on failure. */
  ask(req: AskRequest): Promise<{ text: string; model?: string }>
}

/** Tries `providers` in order (see file comment). */
export function withAskFallback(providers: AskProvider[]): AskProvider {
  return notImplemented('withAskFallback', providers)
}

/** The provider chain for the current Settings (same rules as provider.ts → resolveProviderId). */
export function currentAskChain(): AskProvider[] {
  return notImplemented('currentAskChain')
}

/** Free-text answer. */
export function ask(req: AskRequest): Promise<AskResult<string>> {
  return notImplemented('ask', req)
}

/** JSON answer, parsed defensively and checked by `validate` (throw inside it to reject). */
export function askJson<T>(req: AskRequest, validate: (raw: unknown) => T): Promise<AskResult<T>> {
  return notImplemented('askJson', req, validate)
}
