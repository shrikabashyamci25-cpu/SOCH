import { useSyncExternalStore } from 'react'

export type Language = 'auto' | 'en' | 'kn' | 'hi'
export type ProviderId = 'demo' | 'gemini' | 'openai'

export interface Settings {
  provider: ProviderId
  geminiApiKey: string
  geminiModel: string
  openaiApiKey: string
  openaiBaseUrl: string
  openaiModel: string
  language: Language
  /** speechSynthesis rate, 0.5–2 */
  voiceRate: number
  showDemoData: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  provider: 'demo',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  openaiApiKey: '',
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiModel: 'gpt-4o-mini',
  language: 'auto',
  voiceRate: 1,
  showDemoData: true,
}

const STORAGE_KEY = 'soch.settings.v1'
const PROVIDERS: readonly ProviderId[] = ['demo', 'gemini', 'openai']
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
    return sanitize(raw ? JSON.parse(raw) : null)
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
