/**
 * SHARED LLM CALL: one generic ask() / askJson() for new features (Rubber Duck, Lecture Capture, Mastery Map,
 * Scheduler…) behind a provider chain:
 *
 *   Gemini (the student's own key, and/or SOCH's server proxy) → backup (OpenAI-compatible: OpenAI, Groq…)
 *   → a friendly offline message (never throws for ask(); askJson() needs an `offline` value or throws AskOfflineError)
 *
 * The task-specific interface (LLMProvider in types.ts: teach, scoreExplanation, judgeHonesty, …) is unchanged
 * and still used by Code / Subject / Viva / Build.
 *
 * Every result says which provider answered, whether it fell back, how long it took, and every attempt made
 * (AskResult.attempts), so callers can log it (this module never writes to features/pipelineLog.ts).
 * Prompt texts come from prompts.ts (callers build them there). Keys are never logged or returned.
 */
import { useSyncExternalStore } from 'react'
import { getSettings } from '../store/settings.ts'
import type { Settings } from '../store/settings.ts'
import { GeminiProvider } from './geminiProvider.ts'
import { parseJsonLoose } from './json.ts'
import { OpenAIProvider } from './openaiProvider.ts'
import type { ChatOptions } from './promptedProvider.ts'
import { JSON_RETRY_SUFFIX } from './prompts.ts'
import type { ChatPrompt } from './prompts.ts'
import { checkServer, getServerStatus } from './serverHealth.ts'
import { ServerProvider } from './serverProvider.ts'
import { LLMError } from './types.ts'
import type { LLMErrorKind, ProviderId, ReplyLanguage } from './types.ts'

export interface AskRequest {
  /** User-turn text (built by a function in prompts.ts). */
  prompt: string
  /** System instruction (also from prompts.ts). */
  system?: string
  /** Ask the model for JSON output. */
  json?: boolean
  /** Reply language / mix (the prompt itself carries the language rules); also picks the offline message language. */
  language?: ReplyLanguage
  /** Per-provider time limit before falling back (default 20000). */
  timeoutMs?: number
  /** Turn off model "thinking" for speed where supported. */
  fast?: boolean
  /** Best-effort call: one try on the main model, no retries or fallback models (e.g. transcript cleanup). */
  quick?: boolean
  temperature?: number
  /** Short label for logs, e.g. "rubber-duck: next question". */
  tag?: string
  signal?: AbortSignal
}

/** Who answered: a real provider, or the built-in offline message. */
export type AskProviderId = ProviderId | 'offline'

export const ASK_PROVIDER_LABEL: Record<AskProviderId, string> = {
  gemini: 'Gemini',
  server: 'Gemini',
  openai: 'Backup AI',
  demo: 'Demo',
  offline: 'Offline',
}

export interface AskAttempt {
  provider: AskProviderId
  label: string
  model?: string
  ok: boolean
  ms: number
  /** Why it failed (friendly message, never a key). */
  error?: string
  /** LLMError kind of the failure, when known. */
  kind?: LLMErrorKind
  /** The quick retry after a network blip. */
  retry?: boolean
}

export interface AskResult<T = string> {
  /** Raw model text (or the offline message). */
  text: string
  /** Parsed + validated value (askJson only; equals `text` for ask()). */
  data: T
  /** Which provider actually answered. */
  provider: AskProviderId
  /** Human label, e.g. "Gemini" / "Backup AI (api.groq.com)" / "Offline". */
  label: string
  model?: string
  /** True when an earlier provider in the chain failed and a later one answered. */
  fellBack: boolean
  /** True when no AI answered and `text` is the friendly offline message. */
  offline: boolean
  /** Total wall time. */
  ms: number
  /** Every provider tried, in order. */
  attempts: AskAttempt[]
  tag?: string
}

/** One model backend for ask(). */
export interface AskProvider {
  id: ProviderId
  label: string
  model?: string
  /** Rejects with LLMError (types.ts) on failure. */
  ask(req: AskRequest): Promise<{ text: string; model?: string }>
}

// ───────────────────────────── providers ─────────────────────────────

const toPrompt = (req: AskRequest, retry = false): ChatPrompt => ({
  system: req.system ?? '',
  user: retry ? req.prompt + JSON_RETRY_SUFFIX : req.prompt,
  temperature: req.temperature,
  noThinking: req.fast,
})

// These subclasses only expose the providers' protected chat() (model fallback, retries, error mapping included).
class GeminiAsk extends GeminiProvider {
  run(p: ChatPrompt, o: ChatOptions) {
    return this.chat(p, o)
  }
}
class ServerAsk extends ServerProvider {
  run(p: ChatPrompt, o: ChatOptions) {
    return this.chat(p, o)
  }
}
class OpenAIAsk extends OpenAIProvider {
  run(p: ChatPrompt, o: ChatOptions) {
    return this.chat(p, o)
  }
}

function wrap(
  id: ProviderId,
  label: string,
  model: string,
  run: (p: ChatPrompt, o: ChatOptions) => Promise<string>,
): AskProvider {
  return {
    id,
    label,
    model,
    async ask(req) {
      return { text: await run(toPrompt(req), { json: !!req.json, quick: req.quick }), model }
    },
  }
}

export function geminiAskProvider(s: Settings): AskProvider {
  const p = new GeminiAsk({ apiKey: s.geminiApiKey, model: s.geminiModel, fallbackModels: s.geminiFallbackModels })
  return wrap('gemini', 'Gemini', s.geminiModel, (pr, o) => p.run(pr, o))
}

export function serverAskProvider(s: Settings): AskProvider {
  const p = new ServerAsk(s.geminiModel, s.geminiFallbackModels)
  return wrap('server', 'Gemini', s.geminiModel, (pr, o) => p.run(pr, o))
}

export function backupAskProvider(s: Settings): AskProvider {
  const p = new OpenAIAsk({ apiKey: s.openaiApiKey, baseUrl: s.openaiBaseUrl, model: s.openaiModel })
  const host = (() => {
    try {
      return new URL(s.openaiBaseUrl).host
    } catch {
      return ''
    }
  })()
  return wrap('openai', host ? `Backup AI (${host})` : 'Backup AI', s.openaiModel, (pr, o) => p.run(pr, o))
}

const hasGemini = (s: Settings) => s.geminiApiKey.trim() !== ''
const hasBackup = (s: Settings) => s.openaiApiKey.trim() !== ''

/**
 * The provider chain for the current Settings (sync; uses the last server health check).
 * Gemini first (own key and SOCH's server, in the order the Settings choice implies), then the
 * OpenAI-compatible backup if it has a key. "demo" in Settings → empty chain (offline message).
 */
export function currentAskChain(s: Settings = getSettings()): AskProvider[] {
  if (s.provider === 'demo') return []
  const server = getServerStatus() === 'ready' ? [serverAskProvider(s)] : []
  const own = hasGemini(s) ? [geminiAskProvider(s)] : []
  const backup = hasBackup(s) ? [backupAskProvider(s)] : []
  switch (s.provider) {
    case 'server':
      return [...server, ...own, ...backup]
    case 'openai':
      return [...backup, ...own, ...server]
    default: // auto, gemini
      return [...own, ...server, ...backup]
  }
}

/** Same, but waits for the first server health check if it is still running. */
async function chainNow(): Promise<AskProvider[]> {
  if (getServerStatus() === 'checking') await checkServer()
  return currentAskChain()
}

// ───────────────────────────── offline message ─────────────────────────────

/** Spoken + shown when no AI could answer. Technical terms stay English; no prompt text here. */
const OFFLINE_MESSAGE: Record<ReplyLanguage, string> = {
  en: "I can't reach the AI right now, so I can't answer this one. Check your internet, or add a Gemini key in Settings, and try again in a moment.",
  'mixed-hi': 'Abhi main AI se connect nahi ho pa raha, isliye iska answer nahi de sakta. Internet check karo, ya Settings mein Gemini key daalo, phir thodi der mein try karo.',
  hi: 'अभी मैं AI से connect नहीं हो पा रहा, इसलिए इसका जवाब नहीं दे सकता। Internet check करो, या Settings में Gemini key डालो, फिर थोड़ी देर में try करो।',
  'mixed-kn': 'Ivaga AI ge connect aagtilla, adakke idakke answer kodokke aagalla. Internet check maadi, illa Settings alli Gemini key haaki, swalpa hottu bittu try maadi.',
  kn: 'ಈಗ AI ಗೆ connect ಆಗ್ತಿಲ್ಲ, ಅದಕ್ಕೆ ಇದಕ್ಕೆ ಉತ್ತರ ಕೊಡೋಕೆ ಆಗಲ್ಲ. Internet check ಮಾಡಿ, ಇಲ್ಲ Settings ಅಲ್ಲಿ Gemini key ಹಾಕಿ, ಸ್ವಲ್ಪ ಹೊತ್ತು ಬಿಟ್ಟು try ಮಾಡಿ.',
}

export function offlineMessage(lang: ReplyLanguage = 'en'): string {
  return OFFLINE_MESSAGE[lang] ?? OFFLINE_MESSAGE.en
}

/** askJson() found no AI and had no `offline` value. `message` is the friendly offline text (safe to speak). */
export class AskOfflineError extends LLMError {
  readonly attempts: AskAttempt[]
  constructor(message: string, attempts: AskAttempt[]) {
    super('network', message)
    this.name = 'AskOfflineError'
    this.attempts = attempts
  }
}

// ───────────────────────────── status store (StatusPill) ─────────────────────────────

let lastAsk: AskResult<unknown> | null = null
const listeners = new Set<() => void>()

export function getLastAsk(): AskResult<unknown> | null {
  return lastAsk
}

export function useLastAsk(): AskResult<unknown> | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    getLastAsk,
    getLastAsk,
  )
}

function record<T>(r: AskResult<T>): AskResult<T> {
  lastAsk = r
  listeners.forEach((l) => l())
  return r
}

// ───────────────────────────── the chain ─────────────────────────────

function withTimeout<T>(p: Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new LLMError('timeout', `No answer within ${Math.round(ms / 1000)} s.`)),
      ms,
    )
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'))
    signal?.addEventListener('abort', onAbort, { once: true })
    p.then(resolve, reject).finally(() => {
      window.clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    })
  })
}

const errorText = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Unknown error.')

/**
 * Tries `providers` in order; each gets `once` (which may make its own retries) within the time limit.
 * Resolves with the first success, or null when all failed (attempts are filled in either way).
 */
async function runChain<T>(
  providers: AskProvider[],
  req: AskRequest,
  once: (p: AskProvider) => Promise<{ text: string; data: T; model?: string }>,
  attempts: AskAttempt[],
): Promise<({ text: string; data: T; model?: string } & { provider: AskProvider }) | null> {
  const timeout = req.timeoutMs ?? 20_000
  for (const p of providers) {
    // Each provider gets one quick retry after a network blip (dropped connection, Wi-Fi switch, phone
    // waking up), so the student still gets a live answer that matches their question, not Demo.
    for (let retry = 0; retry < 2; retry++) {
      if (req.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      if (retry) await pause(BLIP_RETRY_DELAY_MS, req.signal)
      const t = performance.now()
      try {
        const out = await withTimeout(once(p), retry ? Math.min(timeout, BLIP_RETRY_TIMEOUT_MS) : timeout, req.signal)
        attempts.push({ provider: p.id, label: p.label, model: out.model ?? p.model, ok: true, ms: Math.round(performance.now() - t), retry: retry > 0 })
        return { ...out, provider: p }
      } catch (e) {
        if (req.signal?.aborted) throw e
        const kind = e instanceof LLMError ? e.kind : undefined
        attempts.push({
          provider: p.id,
          label: p.label,
          model: p.model,
          ok: false,
          ms: Math.round(performance.now() - t),
          error: errorText(e),
          kind,
          retry: retry > 0,
        })
        if (!isBlip(e, kind)) break
      }
    }
  }
  return null
}

/** One retry of the same provider, after this pause, with this (shorter) time limit. */
const BLIP_RETRY_DELAY_MS = 600
const BLIP_RETRY_TIMEOUT_MS = 15_000

/** A transient network failure worth one more try (not a bad key, quota, bad request or bad reply). */
function isBlip(e: unknown, kind: LLMErrorKind | undefined): boolean {
  if (kind === 'network' || kind === 'timeout') return true
  // fetch() itself failing (connection reset, ERR_NETWORK_IO_SUSPENDED…) surfaces as a TypeError.
  return kind === undefined && e instanceof TypeError
}

function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = window.setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        window.clearTimeout(t)
        reject(new DOMException('Aborted', 'AbortError'))
      },
      { once: true },
    )
  })
}

/** An earlier, different provider failed and a later one answered (a successful retry of the same one isn't a fallback). */
function didFallBack(attempts: AskAttempt[], answeredBy: ProviderId): boolean {
  return attempts.some((a) => !a.ok && a.provider !== answeredBy)
}

/** Free-text answer. Never rejects (except when aborted): with no AI it returns the friendly offline message. */
export async function ask(req: AskRequest, providers?: AskProvider[]): Promise<AskResult<string>> {
  const start = performance.now()
  const chain = providers ?? (await chainNow())
  const attempts: AskAttempt[] = []
  const hit = await runChain(
    chain,
    req,
    async (p) => {
      const { text, model } = await p.ask({ ...req, json: false })
      if (!text.trim()) throw new LLMError('bad-response', 'The AI sent an empty reply.')
      return { text: text.trim(), data: text.trim(), model }
    },
    attempts,
  )
  const ms = Math.round(performance.now() - start)
  if (hit) {
    return record({
      text: hit.text,
      data: hit.data,
      provider: hit.provider.id,
      label: hit.provider.label,
      model: hit.model,
      fellBack: didFallBack(attempts, hit.provider.id),
      offline: false,
      ms,
      attempts,
      tag: req.tag,
    })
  }
  const text = offlineMessage(req.language)
  return record({ text, data: text, provider: 'offline', label: 'Offline', fellBack: chain.length > 0, offline: true, ms, attempts, tag: req.tag })
}

/**
 * JSON answer, parsed defensively (fences stripped) and checked by `validate` (throw inside it to reject).
 * A bad reply is retried once on the same provider with a "JSON only" reminder, then the next provider is tried.
 * With no AI: `offline()` supplies the value if given (result.offline = true), else AskOfflineError is thrown.
 */
export async function askJson<T>(
  req: AskRequest,
  validate: (raw: unknown) => T,
  opts: { offline?: () => T; providers?: AskProvider[] } = {},
): Promise<AskResult<T>> {
  const start = performance.now()
  const chain = opts.providers ?? (await chainNow())
  const attempts: AskAttempt[] = []
  const hit = await runChain(
    chain,
    req,
    async (p) => {
      let lastErr: unknown
      for (let attempt = 0; attempt < 2; attempt++) {
        const { text, model } = await p.ask({ ...req, json: true, prompt: toPrompt(req, attempt === 1).user })
        const parsed = parseJsonLoose(text)
        try {
          if (parsed === undefined) throw new Error('not JSON')
          return { text, data: validate(parsed), model }
        } catch (e) {
          lastErr = e
        }
      }
      throw new LLMError('bad-response', `The AI's reply didn't make sense (${errorText(lastErr)}).`)
    },
    attempts,
  )
  const ms = Math.round(performance.now() - start)
  if (hit) {
    return record({
      text: hit.text,
      data: hit.data,
      provider: hit.provider.id,
      label: hit.provider.label,
      model: hit.model,
      fellBack: didFallBack(attempts, hit.provider.id),
      offline: false,
      ms,
      attempts,
      tag: req.tag,
    })
  }
  const text = offlineMessage(req.language)
  if (!opts.offline) throw new AskOfflineError(text, attempts)
  return record({
    text,
    data: opts.offline(),
    provider: 'offline',
    label: 'Offline',
    fellBack: chain.length > 0,
    offline: true,
    ms,
    attempts,
    tag: req.tag,
  })
}

/**
 * Raw text through the chain, for callers that do their own parsing (the task provider in askProvider.ts).
 * `json` is passed to the model as-is. Unlike ask(), it rejects when no provider answered: with an LLMError
 * whose kind is the last failure's (so callers can still show "model not found" etc.).
 */
export async function askStrict(req: AskRequest, providers?: AskProvider[]): Promise<AskResult<string>> {
  const start = performance.now()
  const chain = providers ?? (await chainNow())
  const attempts: AskAttempt[] = []
  const hit = await runChain(
    chain,
    req,
    async (p) => {
      const { text, model } = await p.ask(req)
      if (!text.trim()) throw new LLMError('bad-response', 'The AI sent an empty reply.')
      return { text, data: text, model }
    },
    attempts,
  )
  const ms = Math.round(performance.now() - start)
  if (hit) {
    return record({
      text: hit.text,
      data: hit.data,
      provider: hit.provider.id,
      label: hit.provider.label,
      model: hit.model,
      fellBack: didFallBack(attempts, hit.provider.id),
      offline: false,
      ms,
      attempts,
      tag: req.tag,
    })
  }
  const text = offlineMessage(req.language)
  record({ text, data: text, provider: 'offline', label: 'Offline', fellBack: chain.length > 0, offline: true, ms, attempts, tag: req.tag })
  const last = attempts[attempts.length - 1]
  if (!last) throw new AskOfflineError(text, attempts)
  const why = attempts.length > 1 ? attempts.map((a) => `${a.label}: ${a.error ?? 'failed'}`).join(' · ') : (last.error ?? 'The AI failed.')
  throw new LLMError(last.kind ?? 'network', why)
}

/** One line describing how a call was answered, e.g. "Gemini ✗ → Backup AI (api.groq.com)". For logs. */
export function describeAsk(r: Pick<AskResult<unknown>, 'attempts' | 'label' | 'offline'>): string {
  if (!r.attempts.length) return r.label
  return r.attempts.map((a) => `${a.label}${a.retry ? ' (retry)' : ''}${a.ok ? '' : ' ✗'}`).join(' → ') + (r.offline ? ' → Offline' : '')
}

/** The provider ask() would try first right now ('offline' when none is set up). For status UI. */
export function expectedAskProvider(): { id: AskProviderId; label: string } {
  const first = currentAskChain()[0]
  if (first) return { id: first.id, label: first.label }
  if (getSettings().provider !== 'demo' && getServerStatus() === 'checking') return { id: 'server', label: 'Connecting…' }
  // No AI set up: the app runs in Demo mode (scripted answers, offline fallbacks).
  return { id: 'demo', label: 'Demo' }
}
