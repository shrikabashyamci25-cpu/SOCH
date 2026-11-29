import { useMemo } from 'react'
import { getSettings, useSettings } from '../store/settings.ts'
import type { Settings } from '../store/settings.ts'
import { demoProvider } from './demoProvider.ts'
import { useDemoFallback, withDemoFallback } from './fallback.ts'
import { GeminiProvider } from './geminiProvider.ts'
import { OpenAIProvider } from './openaiProvider.ts'
import type { LLMProvider } from './types.ts'

export * from './types.ts'

/** True when the selected real provider has a key. Demo never needs one. */
export function hasApiKey(s: Settings): boolean {
  if (s.provider === 'gemini') return s.geminiApiKey.trim() !== ''
  if (s.provider === 'openai') return s.openaiApiKey.trim() !== ''
  return true
}

/** The provider exactly as configured (may throw "missing key" on use). Used by Test connection. */
export function createProvider(s: Settings): LLMProvider {
  switch (s.provider) {
    case 'gemini':
      return new GeminiProvider({ apiKey: s.geminiApiKey, model: s.geminiModel })
    case 'openai':
      return new OpenAIProvider({ apiKey: s.openaiApiKey, baseUrl: s.openaiBaseUrl, model: s.openaiModel })
    default:
      return demoProvider
  }
}

/** The provider the app should use: falls back to Demo when no key is set. */
export function getActiveProvider(s: Settings): LLMProvider {
  return hasApiKey(s) ? createProvider(s) : demoProvider
}

/**
 * The provider screens use. Real providers are wrapped so a failed call falls back to Demo mode
 * (toast + scripted answer); while that fallback is active this returns the demo provider.
 */
export function useProvider(): LLMProvider {
  const { provider, geminiApiKey, geminiModel, openaiApiKey, openaiBaseUrl, openaiModel } = useSettings()
  const fallback = useDemoFallback()
  // Only rebuild when provider config changes (not on voice/language tweaks).
  const active = useMemo(() => {
    const p = getActiveProvider({ ...getSettings(), provider, geminiApiKey, geminiModel, openaiApiKey, openaiBaseUrl, openaiModel })
    return p.id === 'demo' ? p : withDemoFallback(p)
  }, [provider, geminiApiKey, geminiModel, openaiApiKey, openaiBaseUrl, openaiModel])
  return fallback ? demoProvider : active
}
