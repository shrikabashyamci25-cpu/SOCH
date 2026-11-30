/**
 * Gemini resilience: retry busy / rate-limited calls with backoff, then walk a fallback model list.
 * The first fallback model that works is remembered for the rest of the session (this tab).
 */
import { useSyncExternalStore } from 'react'
import { LLMError } from './types.ts'

export const DEFAULT_FALLBACK_MODELS = 'gemini-2.5-flash, gemini-flash-latest, gemini-flash-lite-latest, gemini-3.5-flash-lite'
/** Earlier defaults (with models Google has since retired): saved settings with one of these get the new list. */
export const OLD_FALLBACK_MODELS = ['gemini-2.5-flash, gemini-2.0-flash, gemini-2.5-flash-lite, gemini-flash-latest']

/** "Quota exceeded … per day": waiting seconds won't help, so skip straight to the next model. */
export function isDailyQuota(message: string): boolean {
  return /per ?day|PerDay/i.test(message)
}
/** Waits before retry 1 and retry 2 of the same model. */
export const RETRY_DELAYS_MS = [1000, 3000]
const RETRY_STATUSES = new Set([429, 500, 503])

/** "a, b\nc" → ["a", "b", "c"] */
export function parseModelList(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((m) => m.trim())
    .filter(Boolean)
}

// ---------- session memory ----------
let sessionModel: string | null = null

export function rememberedModel(): string | null {
  return sessionModel
}

/** Order to try: the model that worked earlier this session, the configured model, then the fallbacks (no duplicates). */
export function modelChain(primary: string, fallbacks: string): string[] {
  const chain = [primary, ...parseModelList(fallbacks)].filter(Boolean)
  if (sessionModel && chain.includes(sessionModel)) chain.unshift(sessionModel)
  return [...new Set(chain)]
}

// ---------- "retrying" status for the UI ----------
let retrying = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function useGeminiRetrying(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    () => retrying > 0,
    () => retrying > 0,
  )
}

// ---------- classification ----------
/**
 * Gemini busy (503), server error (500) or rate limit (429): worth retrying. Not SOCH's own per-IP limit
 * ("rate_limited") and not the server's "no_key" (also a 503).
 */
export function isRetryable(e: unknown): boolean {
  return (
    e instanceof LLMError &&
    e.kind !== 'no-key' &&
    e.status !== undefined &&
    RETRY_STATUSES.has(e.status) &&
    !e.message.includes('rate_limited')
  )
}

/** Worth waiting and retrying the same model (not when its daily quota is used up). */
function retrySameModel(e: unknown): boolean {
  return isRetryable(e) && !(e instanceof LLMError && isDailyQuota(e.message))
}

/** Failures that are about this model (busy, or not found / retired), so another model may work. */
function tryNextModel(e: unknown): boolean {
  return isRetryable(e) || (e instanceof LLMError && e.kind === 'not-found')
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export interface ResilienceOptions {
  /** Retry the same model on 429/500/503 (false when the server function already retried). */
  retry: boolean
  /** For tests. */
  delays?: number[]
}

/**
 * Runs `call(model)` across the model chain. Errors that aren't about the model (bad key, no key,
 * network, 400, too large…) are thrown at once; otherwise the last error is thrown after every model failed.
 */
export async function withModelFallback(
  models: string[],
  call: (model: string) => Promise<string>,
  { retry, delays = RETRY_DELAYS_MS }: ResilienceOptions,
): Promise<string> {
  let lastError: unknown = new LLMError('bad-response', 'No Gemini model configured.')
  let waiting = false
  const setWaiting = (on: boolean) => {
    if (on === waiting) return
    waiting = on
    retrying += on ? 1 : -1
    emit()
  }
  try {
    for (const [i, model] of models.entries()) {
      for (let attempt = 0; ; attempt++) {
        try {
          const out = await call(model)
          // A fallback worked: use it first for the rest of the session.
          if (i > 0 || sessionModel === model) sessionModel = model
          return out
        } catch (e) {
          lastError = e
          if (!tryNextModel(e)) throw e
          if (!retry || !retrySameModel(e) || attempt >= delays.length) break
          setWaiting(true)
          await sleep(delays[attempt])
        }
      }
      if (sessionModel === model) sessionModel = null // it stopped working
      if (i < models.length - 1) setWaiting(true)
    }
    throw lastError
  } finally {
    setWaiting(false)
  }
}
