import { useState } from 'react'
import type { ReactNode } from 'react'
import LanguageChip from '../components/LanguageChip.tsx'
import { DEMO_SCENARIOS } from '../demo/index.ts'
import { DEFAULT_GEMINI_MODEL } from '../llm/geminiProvider.ts'
import { OPENAI_PRESETS } from '../llm/openaiProvider.ts'
import { createProvider, hasApiKey } from '../llm/provider.ts'
import { DEFAULT_SETTINGS, updateSettings, useSettings } from '../store/settings.ts'
import type { Language, ProviderId, Settings as SettingsType } from '../store/settings.ts'
import { recognitionLang } from '../voice/language.ts'
import { useSpeechSynthesis } from '../voice/useSpeechSynthesis.ts'

type TestState =
  | { status: 'idle' }
  | { status: 'testing' }
  | { status: 'ok'; message: string }
  | { status: 'error'; message: string }

const PROVIDERS: { id: ProviderId; name: string; blurb: string }[] = [
  { id: 'demo', name: 'Demo mode', blurb: 'No key needed. Scripted answers for sample doubts. Works offline.' },
  { id: 'gemini', name: 'Google Gemini', blurb: 'Free tier available. Paste a key from Google AI Studio.' },
  { id: 'openai', name: 'OpenAI-compatible', blurb: 'OpenAI, Groq, or any /chat/completions endpoint.' },
]

const PREVIEW_TEXT: Record<Language, string> = {
  auto: "Hi, I'm SOCH! Doubt idre kelu, step by step explain maadtini.",
  en: "Hi, I'm SOCH! Ask me any doubt out loud and I'll explain it step by step.",
  hi: 'नमस्ते, मैं SOCH हूँ! अपना doubt बोलकर पूछो, मैं step by step समझाऊँगा।',
  kn: 'ನಮಸ್ಕಾರ, ನಾನು SOCH! ನಿಮ್ಮ doubt ಅನ್ನು ಮಾತಾಡಿ ಕೇಳಿ, step by step ಹೇಳ್ತೀನಿ.',
}

const INPUT =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100'

export default function Settings() {
  const s = useSettings()
  const tts = useSpeechSynthesis(s.voiceRate)
  const [test, setTest] = useState<TestState>({ status: 'idle' })

  /** Provider-related change: also clears any old test result. */
  const setProviderConfig = (patch: Partial<SettingsType>) => {
    updateSettings(patch)
    setTest({ status: 'idle' })
  }

  const runTest = async () => {
    setTest({ status: 'testing' })
    try {
      const message = await createProvider(s).testConnection()
      setTest({ status: 'ok', message })
    } catch (e) {
      setTest({ status: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }

  const removeKeys = () => setProviderConfig({ geminiApiKey: '', openaiApiKey: '' })
  const anyKeySaved = s.geminiApiKey !== '' || s.openaiApiKey !== ''

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Settings</h1>

      <Card title="AI provider">
        <div role="radiogroup" aria-label="AI provider" className="grid gap-3 sm:grid-cols-3">
          {PROVIDERS.map((p) => {
            const active = s.provider === p.id
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setProviderConfig({ provider: p.id })}
                className={`rounded-xl border p-4 text-left transition ${
                  active ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="font-semibold">{p.name}</div>
                <div className="mt-1 text-xs text-slate-600">{p.blurb}</div>
              </button>
            )
          })}
        </div>

        {s.provider === 'demo' && (
          <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
            <p className="font-medium">Try saying one of these in a session:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {DEMO_SCENARIOS.map((d) => (
                <li key={d.id}>
                  “{d.sampleQuestion}” <span className="text-slate-400">({d.languageMix})</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {s.provider === 'gemini' && (
          <div className="mt-4 space-y-4">
            <KeyField
              label="Gemini API key"
              value={s.geminiApiKey}
              onChange={(geminiApiKey) => setProviderConfig({ geminiApiKey })}
              getKeyUrl="https://aistudio.google.com/apikey"
            />
            <Field label="Model" hint={`Default: ${DEFAULT_GEMINI_MODEL}`}>
              <input
                className={INPUT}
                value={s.geminiModel}
                placeholder={DEFAULT_GEMINI_MODEL}
                onChange={(e) => setProviderConfig({ geminiModel: e.target.value })}
                spellCheck={false}
              />
            </Field>
          </div>
        )}

        {s.provider === 'openai' && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-600">Presets:</span>
              {OPENAI_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => setProviderConfig({ openaiBaseUrl: p.baseUrl, openaiModel: p.model })}
                  className={`rounded-full border px-3 py-1 ${
                    s.openaiBaseUrl === p.baseUrl ? 'border-indigo-400 bg-indigo-50 text-indigo-700' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
            <Field label="Base URL" hint="Must support POST {base}/chat/completions">
              <input
                className={INPUT}
                value={s.openaiBaseUrl}
                placeholder={DEFAULT_SETTINGS.openaiBaseUrl}
                onChange={(e) => setProviderConfig({ openaiBaseUrl: e.target.value })}
                spellCheck={false}
              />
            </Field>
            <KeyField
              label="API key"
              value={s.openaiApiKey}
              onChange={(openaiApiKey) => setProviderConfig({ openaiApiKey })}
              getKeyUrl={OPENAI_PRESETS.find((p) => p.baseUrl === s.openaiBaseUrl)?.keyUrl}
            />
            <Field label="Model">
              <input
                className={INPUT}
                value={s.openaiModel}
                onChange={(e) => setProviderConfig({ openaiModel: e.target.value })}
                spellCheck={false}
              />
            </Field>
          </div>
        )}

        {!hasApiKey(s) && (
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            No key yet. SOCH will use Demo mode until you add one.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={runTest}
            disabled={test.status === 'testing'}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {test.status === 'testing' ? 'Testing…' : 'Test connection'}
          </button>
          {test.status === 'ok' && <span className="text-sm text-emerald-700">✓ {test.message}</span>}
          {test.status === 'error' && <span className="text-sm text-rose-700">✕ {test.message}</span>}
        </div>

        <div className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500">
          <p>
            🔒 Your key is stored only in this browser (localStorage) and sent only to the provider you chose. It is never
            uploaded anywhere else. On a shared computer, remove it when you're done.
          </p>
          {anyKeySaved && (
            <button type="button" onClick={removeKeys} className="mt-2 font-medium text-rose-700 hover:underline">
              Remove saved keys
            </button>
          )}
        </div>
      </Card>

      <Card title="Voice & language">
        <div className="space-y-4">
          <Field label="Speaking language" hint="Auto listens in Indian English, which handles Hinglish and Kanglish well.">
            <LanguageChip value={s.language} onChange={(language) => updateSettings({ language })} />
          </Field>
          <Field label={`Voice speed: ${s.voiceRate.toFixed(1)}×`}>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.1}
                value={s.voiceRate}
                onChange={(e) => updateSettings({ voiceRate: Number(e.target.value) })}
                className="w-48 accent-indigo-600"
              />
              <button
                type="button"
                onClick={() => (tts.speaking ? tts.stop() : void tts.speak(PREVIEW_TEXT[s.language], recognitionLang(s.language)))}
                disabled={!tts.supported}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-50"
              >
                {tts.speaking ? '■ Stop' : '▶ Preview voice'}
              </button>
            </div>
          </Field>
        </div>
      </Card>

      <Card title="Progress">
        <Toggle
          label="Show demo data"
          description="Preload 8 weeks of sample sessions on the Progress screen."
          checked={s.showDemoData}
          onChange={(showDemoData) => updateSettings({ showDemoData })}
        />
      </Card>
    </section>
  )
}

// ---------- small building blocks ----------

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-lg font-semibold">{title}</h2>
      {children}
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-sm font-medium text-slate-700">{label}</div>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  )
}

interface KeyFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  getKeyUrl?: string
}

function KeyField({ label, value, onChange, getKeyUrl }: KeyFieldProps) {
  const [show, setShow] = useState(false)
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <input
          type={show ? 'text' : 'password'}
          className={INPUT}
          value={value}
          onChange={(e) => onChange(e.target.value.trim())}
          placeholder="Paste your key"
          autoComplete="off"
          spellCheck={false}
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="rounded-lg border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-50"
        >
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
      {getKeyUrl && (
        <a href={getKeyUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs text-indigo-600 hover:underline">
          Get a key ↗
        </a>
      )}
    </Field>
  )
}

interface ToggleProps {
  label: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
}

function Toggle({ label, description, checked, onChange }: ToggleProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="text-sm font-medium text-slate-700">{label}</div>
        <div className="text-xs text-slate-500">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-indigo-600' : 'bg-slate-300'}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition ${checked ? 'translate-x-5' : ''}`}
        />
      </button>
    </div>
  )
}
