import { useSyncExternalStore } from 'react'
import { DEFAULT_FALLBACK_MODELS, OLD_FALLBACK_MODELS } from '../llm/geminiResilience.ts'

export type Language = 'auto' | 'en' | 'kn' | 'hi'
/**
 * Provider the student picked in Settings. "auto": their own Gemini key if saved, else SOCH's server
 * (when it has a key), else Demo.
 */
export type ProviderChoice = 'auto' | 'server' | 'demo' | 'gemini' | 'openai'

export interface Settings {
  provider: ProviderChoice
  geminiApiKey: string
  geminiModel: string
  /** Comma-separated Gemini models to try, in order, when the main one is busy or unavailable. */
  geminiFallbackModels: string
  openaiApiKey: string
  openaiBaseUrl: string
  openaiModel: string
  language: Language
  /** speechSynthesis rate, 0.5–2 */
  voiceRate: number
  showDemoData: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  provider: 'auto',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  geminiFallbackModels: DEFAULT_FALLBACK_MODELS,
  openaiApiKey: '',
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiModel: 'gpt-4o-mini',
  language: 'auto',
  voiceRate: 1,
  showDemoData: true,
}

const STORAGE_KEY = 'soch.settings.v2'
/** v1 had no "auto"; its default was "demo", so a stored "demo" there means "never chose". */
const LEGACY_KEY = 'soch.settings.v1'
const PROVIDERS: readonly ProviderChoice[] = ['auto', 'server', 'demo', 'gemini', 'openai']
const LANGUAGES: readonly Language[] = ['auto', 'en', 'kn', 'hi']

function str(v: unknown, fallback: string): string {
  return typeof v === 'string' ? v : fallback
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback
}

export function clampRate(v: number): number {
  return Math.min(2, Math.max(0.5, Math.round(v * 10) / 10))
}

/** Accepts anything (e.g. parsed localStorage) and returns a valid Settings object. */
function sanitize(raw: unknown): Settings {
  const d = DEFAULT_SETTINGS
  if (!raw || typeof raw !== 'object') return { ...d }
  const r = raw as Record<string, unknown>
  return {
    provider: oneOf(r.provider, PROVIDERS, d.provider),
    geminiApiKey: str(r.geminiApiKey, d.geminiApiKey),
    geminiModel: str(r.geminiModel, d.geminiModel),
    geminiFallbackModels: OLD_FALLBACK_MODELS.includes(str(r.geminiFallbackModels, ''))
      ? DEFAULT_FALLBACK_MODELS
      : str(r.geminiFallbackModels, d.geminiFallbackModels),
    openaiApiKey: str(r.openaiApiKey, d.openaiApiKey),
    openaiBaseUrl: str(r.openaiBaseUrl, d.openaiBaseUrl),
    openaiModel: str(r.openaiModel, d.openaiModel),
    language: oneOf(r.language, LANGUAGES, d.language),
    voiceRate: typeof r.voiceRate === 'number' && Number.isFinite(r.voiceRate) ? clampRate(r.voiceRate) : d.voiceRate,
    showDemoData: typeof r.showDemoData === 'boolean' ? r.showDemoData : d.showDemoData,
  }
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return sanitize(JSON.parse(raw))
    const legacy = localStorage.getItem(LEGACY_KEY)
    if (!legacy) return { ...DEFAULT_SETTINGS }
    const old = JSON.parse(legacy) as Record<string, unknown> | null
    return sanitize(old && old.provider === 'demo' ? { ...old, provider: 'auto' } : old)
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

let current: Settings = load()
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((l) => l())
}

export function getSettings(): Settings {
  return current
}

export function updateSettings(patch: Partial<Settings>): void {
  current = sanitize({ ...current, ...patch })
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
  } catch {
    // storage full / disabled — keep in-memory value
  }
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// Keep tabs in sync.
try {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      current = load()
      emit()
    }
  })
} catch {
  // non-browser environment
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings, getSettings)
}
