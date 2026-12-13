import { useMemo } from 'react'
import { getSettings, useSettings } from '../store/settings.ts'
import type { Settings } from '../store/settings.ts'
import { askChainProvider } from './askProvider.ts'
import { demoProvider } from './demoProvider.ts'
import { withDemoFallback } from './fallback.ts'
import { GeminiProvider } from './geminiProvider.ts'
import { OpenAIProvider } from './openaiProvider.ts'
import { ServerProvider } from './serverProvider.ts'
import { checkServer, getServerStatus, useServerStatus } from './serverHealth.ts'
import type { ServerStatus } from './serverHealth.ts'
import type { LLMProvider, ProviderId } from './types.ts'

export * from './types.ts'

const hasGeminiKey = (s: Settings) => s.geminiApiKey.trim() !== ''
const hasOpenAIKey = (s: Settings) => s.openaiApiKey.trim() !== ''

/** True when the chosen provider can be used as-is (own-key providers need a key). */
export function hasApiKey(s: Settings): boolean {
  if (s.provider === 'gemini') return hasGeminiKey(s)
  if (s.provider === 'openai') return hasOpenAIKey(s)
  return true
}

/**
 * Which provider answers, given Settings and the server health check.
 * Auto: own Gemini key → Gemini direct; else server proxy with a key → Server; else Demo.
 * Returns null while Auto is still waiting for the health check.
 */
export function resolveProviderId(s: Settings, server: ServerStatus): ProviderId | null {
  switch (s.provider) {
    case 'demo':
      return 'demo'
    case 'server':
      return 'server'
    case 'gemini':
      return hasGeminiKey(s) ? 'gemini' : 'demo'
    case 'openai':
      return hasOpenAIKey(s) ? 'openai' : 'demo'
    default:
      if (hasGeminiKey(s)) return 'gemini'
      if (server === 'checking') return null
      return server === 'ready' ? 'server' : 'demo'
  }
}

/** The raw provider for an id (no demo fallback). Used by Test connection. */
export function buildProvider(id: ProviderId, s: Settings): LLMProvider {
  switch (id) {
    case 'gemini':
      return new GeminiProvider({ apiKey: s.geminiApiKey, model: s.geminiModel, fallbackModels: s.geminiFallbackModels })
    case 'openai':
      return new OpenAIProvider({ apiKey: s.openaiApiKey, baseUrl: s.openaiBaseUrl, model: s.openaiModel })
    case 'server':
      return new ServerProvider(s.geminiModel, s.geminiFallbackModels)
    default:
      return demoProvider
  }
}

/**
 * The app's provider for these Settings: every real call goes through ask.ts (Gemini → backup), and a turn
 * where all of them failed is answered by the scripted Demo provider (withDemoFallback). No AI set up → Demo.
 */
export function appProvider(s: Settings): LLMProvider {
  const chain = askChainProvider(s)
  return chain ? withDemoFallback(chain) : demoProvider
}

/** Same chain without the per-call Demo fallback (callers that do their own fallback, e.g. Try it in 60s). */
export async function rawAppProvider(): Promise<LLMProvider> {
  if (getServerStatus() === 'checking') await checkServer()
  return askChainProvider(getSettings()) ?? demoProvider
}

/** The provider as configured right now, waiting for the health check if Auto needs it. */
async function resolveNow(): Promise<LLMProvider> {
  if (getServerStatus() === 'checking') await checkServer()
  return appProvider(getSettings())
}

type Method = Exclude<keyof LLMProvider, 'id' | 'label' | 'transcribe'>

/** Stand-in while Auto waits for the health check (a few hundred ms on load): each call waits, then delegates. */
function pendingProvider(): LLMProvider {
  const later = <M extends Method>(m: M) =>
    (async (...args: unknown[]) => {
      const p = await resolveNow()
      return (p[m] as (...a: unknown[]) => unknown).apply(p, args)
    }) as unknown as LLMProvider[M]
  return {
    id: 'server',
    label: 'Connecting…',
    teach: later('teach'),
    reexplain: later('reexplain'),
    followUp: later('followUp'),
    build: later('build'),
    solve: later('solve'),
    checkAttempt: later('checkAttempt'),
    scoreExplanation: later('scoreExplanation'),
    guidingQuestion: later('guidingQuestion'),
    answer: later('answer'),
    neutralize: later('neutralize'),
    judgeHonesty: later('judgeHonesty'),
    vivaExtract: later('vivaExtract'),
    vivaScore: later('vivaScore'),
    cleanupTranscript: later('cleanupTranscript'),
    testConnection: later('testConnection'),
    transcribe: async (req) => {
      const p = await resolveNow()
      if (!p.transcribe) throw new Error('No transcription with this provider.')
      return p.transcribe(req)
    },
  }
}

/** The provider every feature uses. Real providers fall back to Demo for a failed turn (toast + note). */
export function useProvider(): LLMProvider {
  const { provider, geminiApiKey, geminiModel, geminiFallbackModels, openaiApiKey, openaiBaseUrl, openaiModel } = useSettings()
  const server = useServerStatus()
  return useMemo(() => {
    const s = { ...getSettings(), provider, geminiApiKey, geminiModel, geminiFallbackModels, openaiApiKey, openaiBaseUrl, openaiModel }
    if (resolveProviderId(s, server) === null) return pendingProvider()
    return appProvider(s)
  }, [provider, geminiApiKey, geminiModel, geminiFallbackModels, openaiApiKey, openaiBaseUrl, openaiModel, server])
}

/** Short name for badges: "Gemini" / "Demo" / "OpenAI" / "Connecting…". */
export function providerBadge(p: LLMProvider): string {
  if (p.id === 'demo') return 'Demo'
  if (p.id === 'openai') return 'OpenAI'
  if (p.label === 'Connecting…') return p.label
  return 'Gemini'
}
