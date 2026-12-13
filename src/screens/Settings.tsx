import { useState } from 'react'
import type { ReactNode } from 'react'
import { Icon, PageHeader, btn, input } from '../components/ui.tsx'
import { DEMO_SCENARIOS } from '../demo/index.ts'
import { DEFAULT_GEMINI_MODEL } from '../llm/geminiProvider.ts'
import { OPENAI_PRESETS } from '../llm/openaiProvider.ts'
import { clearFallbackNote, useFallbackNote } from '../llm/fallback.ts'
import { DEFAULT_FALLBACK_MODELS } from '../llm/geminiResilience.ts'
import { buildProvider, hasApiKey, resolveProviderId } from '../llm/provider.ts'
import type { ProviderId } from '../llm/provider.ts'
import { checkServer, useServerStatus } from '../llm/serverHealth.ts'
import type { ServerStatus } from '../llm/serverHealth.ts'
import { setHistoryEnabled, useHistory, useHistoryEnabled } from '../store/history.ts'
import { DEFAULT_SETTINGS, updateSettings, useSettings } from '../store/settings.ts'
import type { Language, ProviderChoice, Settings as SettingsType } from '../store/settings.ts'
import { LANGUAGE_OPTIONS, recognitionLang } from '../voice/language.ts'
import { useSpeechSynthesis } from '../voice/useSpeechSynthesis.ts'

type TestState =
  | { status: 'idle' }
  | { status: 'testing' }
  | { status: 'ok'; message: string }
  | { status: 'error'; message: string }

const PROVIDERS: { id: ProviderChoice; name: string; blurb: string }[] = [
  {
    id: 'auto',
    name: 'Auto (recommended)',
    blurb: "Uses your own Gemini key if you add one below, otherwise SOCH's server, otherwise Demo mode.",
  },
  { id: 'server', name: 'Server', blurb: "Real Gemini through SOCH's server. No key needed on your side." },
  { id: 'demo', name: 'Demo', blurb: 'No key needed. Scripted answers for sample doubts. Works offline.' },
  { id: 'gemini', name: 'Gemini (my key)', blurb: 'Your own key from Google AI Studio (free tier available), called from this browser.' },
  { id: 'openai', name: 'OpenAI-compatible', blurb: 'OpenAI, Groq, or any /chat/completions endpoint, with your own key.' },
]

const ACTIVE_NAME: Record<ProviderId, string> = {
  demo: 'Demo (scripted)',
  server: "Gemini via SOCH's server",
  gemini: 'Gemini with your key',
  openai: 'OpenAI-compatible with your key',
}

const SERVER_NOTE: Record<ServerStatus, string> = {
  checking: 'Checking the SOCH server…',
  ready: 'SOCH server is ready.',
  'no-key': 'SOCH server is running but has no GEMINI_API_KEY set.',
  unavailable: 'No SOCH server here (normal for `npm run dev`; use `npm run dev:netlify` or the live site).',
}

const PREVIEW_TEXT: Record<Language, string> = {
  auto: "Hi, I'm SOCH! Doubt idre kelu, step by step explain maadtini.",
  en: "Hi, I'm SOCH! Ask me any doubt out loud and I'll explain it step by step.",
  hi: 'नमस्ते, मैं SOCH हूँ! अपना doubt बोलकर पूछो, मैं step by step समझाऊँगा।',
  kn: 'ನಮಸ್ಕಾರ, ನಾನು SOCH! ನಿಮ್ಮ doubt ಅನ್ನು ಮಾತಾಡಿ ಕೇಳಿ, step by step ಹೇಳ್ತೀನಿ.',
}

const MONO_INPUT = `${input} font-code text-code-sm`

export default function Settings() {
  const s = useSettings()
  const tts = useSpeechSynthesis(s.voiceRate)
  const [test, setTest] = useState<TestState>({ status: 'idle' })
  const fallback = useFallbackNote()
  const historyOn = useHistoryEnabled()
  const historyCount = useHistory().length
  const server = useServerStatus()
  const activeId = resolveProviderId(s, server)

  /** Provider-related change: also clears any old test result. */
  const setProviderConfig = (patch: Partial<SettingsType>) => {
    updateSettings(patch)
    setTest({ status: 'idle' })
    clearFallbackNote()
  }

  const runTest = async () => {
    setTest({ status: 'testing' })
    try {
      // Re-check the server too, in case it was just configured.
      const status = s.provider === 'auto' || s.provider === 'server' ? await checkServer(true) : server
      const id = resolveProviderId(s, status) ?? 'demo'
      const message = await buildProvider(id, s).testConnection()
      setTest({ status: 'ok', message })
      clearFallbackNote()
    } catch (e) {
      setTest({ status: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }

  const removeKeys = () => setProviderConfig({ geminiApiKey: '', openaiApiKey: '' })
  const anyKeySaved = s.geminiApiKey !== '' || s.openaiApiKey !== ''
  const activeProvider = PROVIDERS.find((p) => p.id === s.provider) ?? PROVIDERS[0]

  return (
    <div className="flex flex-col gap-section lg:gap-section-lg">
      <PageHeader title="Settings" />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12 lg:gap-7">
        <Card title="AI provider" className="lg:col-span-6">
          <Field label="Provider" htmlFor="provider">
            <select
              id="provider"
              value={s.provider}
              onChange={(e) => setProviderConfig({ provider: e.target.value as ProviderChoice })}
              className={`${input} cursor-pointer`}
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <p className="text-body-md text-on-surface-variant">{activeProvider.blurb}</p>
          <p
            role="status"
            className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-container-low p-3 text-body-md dark:bg-surface-container"
          >
            <span className="text-label-lg">Active now:</span>
            <span className={`rounded-full px-3 py-0.5 text-label-sm ${activeId === 'demo' ? 'bg-secondary-container text-on-secondary-container' : 'bg-primary-container text-on-primary-container'}`}>
              {activeId ? ACTIVE_NAME[activeId] : 'Checking…'}
            </span>
            {(s.provider === 'auto' || s.provider === 'server') && (
              <span className="text-on-surface-variant">{SERVER_NOTE[server]}</span>
            )}
          </p>

          {s.provider === 'demo' && (
            <div className="rounded-lg bg-surface-container-low p-4 text-body-md dark:bg-surface-container">
              <p className="text-label-lg">Try saying one of these in a session:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-on-surface-variant">
                {DEMO_SCENARIOS.map((d) => (
                  <li key={d.id}>
                    <span className="text-on-surface">“{d.sampleQuestion}”</span> ({d.languageMix})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(s.provider === 'gemini' || s.provider === 'auto' || s.provider === 'server') && (
            <>
              {s.provider !== 'server' && (
                <KeyField
                  label={s.provider === 'auto' ? 'Your Gemini API key (optional)' : 'API key'}
                  value={s.geminiApiKey}
                  onChange={(geminiApiKey) => setProviderConfig({ geminiApiKey })}
                  getKeyUrl="https://aistudio.google.com/apikey"
                />
              )}
              <Field label="Model name" htmlFor="gemini-model" hint={`Default: ${DEFAULT_GEMINI_MODEL}`}>
                <input
                  id="gemini-model"
                  className={MONO_INPUT}
                  value={s.geminiModel}
                  placeholder={DEFAULT_GEMINI_MODEL}
                  onChange={(e) => setProviderConfig({ geminiModel: e.target.value })}
                  spellCheck={false}
                />
              </Field>
              <Field
                label="Fallback models, in order"
                htmlFor="gemini-fallbacks"
                hint="When Gemini is busy (503 / 429), SOCH retries twice, then tries these models in order. Comma-separated."
              >
                <input
                  id="gemini-fallbacks"
                  className={MONO_INPUT}
                  value={s.geminiFallbackModels}
                  placeholder={DEFAULT_FALLBACK_MODELS}
                  onChange={(e) => setProviderConfig({ geminiFallbackModels: e.target.value })}
                  spellCheck={false}
                />
              </Field>
              {s.geminiFallbackModels !== DEFAULT_FALLBACK_MODELS && (
                <button
                  type="button"
                  onClick={() => setProviderConfig({ geminiFallbackModels: DEFAULT_FALLBACK_MODELS })}
                  className={`${btn.text} -mt-2 self-start`}
                >
                  Reset fallback models
                </button>
              )}
            </>
          )}

          {s.provider === 'openai' && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-label-lg">Presets</span>
                {OPENAI_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setProviderConfig({ openaiBaseUrl: p.baseUrl, openaiModel: p.model })}
                    className={`min-h-9 rounded-full px-4 text-label-sm ${
                      s.openaiBaseUrl === p.baseUrl
                        ? 'bg-primary-container text-on-primary-container'
                        : 'border border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <Field label="Base URL" htmlFor="openai-base" hint="Must support POST {base}/chat/completions">
                <input
                  id="openai-base"
                  className={MONO_INPUT}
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
              <Field label="Model name" htmlFor="openai-model">
                <input
                  id="openai-model"
                  className={MONO_INPUT}
                  value={s.openaiModel}
                  onChange={(e) => setProviderConfig({ openaiModel: e.target.value })}
                  spellCheck={false}
                />
              </Field>
            </>
          )}

          {fallback && (
            <p role="status" className="flex items-start gap-2 rounded-lg bg-error-container p-3 text-body-md text-on-error-container">
              <Icon name="error" size={18} className="mt-0.5" />
              <span>
                <span className="text-title-md">Last AI call failed</span> and used Demo mode for that turn: {fallback.reason}
              </span>
            </p>
          )}

          {!hasApiKey(s) && (
            <p className="flex items-start gap-2 rounded-lg bg-warning-container p-3 text-body-md text-on-warning-container">
              <Icon name="info" size={18} className="mt-0.5" />
              No key yet. SOCH will use Demo mode until you add one.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3" aria-live="polite">
            <button type="button" onClick={runTest} disabled={test.status === 'testing'} className={btn.primary}>
              {test.status === 'testing' ? 'Testing…' : 'Test connection'}
            </button>
            {test.status === 'ok' && (
              <span className="inline-flex items-center gap-1 text-body-md text-success">
                <Icon name="check_circle" size={18} /> {test.message}
              </span>
            )}
            {test.status === 'error' && (
              <span className="inline-flex items-center gap-1 text-body-md text-error">
                <Icon name="error" size={18} /> {test.message}
              </span>
            )}
          </div>

          <div className="border-t border-outline-variant/40 pt-4 text-body-md text-on-surface-variant">
            <p className="flex items-start gap-1">
              <Icon name="lock" size={16} className="mt-0.5" />
              <span>
                Stored only on this device (localStorage) and sent only to the provider you chose. On a shared computer, remove it
                when you're done.
              </span>
            </p>
            {anyKeySaved && (
              <button type="button" onClick={removeKeys} className="mt-2 min-h-11 text-label-lg text-error hover:underline">
                Remove saved keys
              </button>
            )}
          </div>
        </Card>

        <Card title="Voice & language" className="lg:col-span-6">
          <Field label="Spoken language" htmlFor="language" hint="Auto listens in Indian English, which handles Hinglish and Kanglish well.">
            <select
              id="language"
              value={s.language}
              onChange={(e) => updateSettings({ language: e.target.value as Language })}
              className={`${input} cursor-pointer`}
            >
              {LANGUAGE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <label htmlFor="voice-speed" className="text-label-lg">
                Voice speed
              </label>
              <span className="text-label-lg text-primary tabular-nums">{s.voiceRate.toFixed(1)}×</span>
            </div>
            <input
              id="voice-speed"
              type="range"
              min={0.6}
              max={1.6}
              step={0.1}
              value={s.voiceRate}
              onChange={(e) => updateSettings({ voiceRate: Number(e.target.value) })}
              className="min-h-11 w-full cursor-pointer accent-primary"
            />
            <button
              type="button"
              onClick={() => (tts.speaking ? tts.stop() : void tts.speak(PREVIEW_TEXT[s.language], recognitionLang(s.language), { interrupt: true }))}
              disabled={!tts.supported}
              className={`${btn.outline} self-start`}
            >
              <Icon name={tts.speaking ? 'stop' : 'play_arrow'} size={18} />
              {tts.speaking ? 'Stop' : 'Preview voice'}
            </button>
          </div>

          <Toggle
            label="Show demo data"
            description="Preload 8 weeks of sample sessions on the Progress screen."
            checked={s.showDemoData}
            onChange={(showDemoData) => updateSettings({ showDemoData })}
          />
          <Toggle
            label="Save lesson history"
            description={`Keep each lesson's conversation on this device (${historyCount} saved). Turn off on a shared computer.`}
            checked={historyOn}
            onChange={setHistoryEnabled}
          />
        </Card>
      </div>
    </div>
  )
}

// ---------- small building blocks ----------

function Card({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section
      className={`flex flex-col gap-5 rounded-xl soch-card border border-outline-variant/40 bg-surface-container-lowest p-card lg:p-card-lg dark:bg-surface-container-low ${className}`}
    >
      <h2 className="text-title-lg">{title}</h2>
      {children}
    </section>
  )
}

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="text-label-lg">
        {label}
      </label>
      {children}
      {hint && <p className="text-body-md text-on-surface-variant">{hint}</p>}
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
    <Field label={label} htmlFor="api-key">
      <div className="relative flex items-center">
        <input
          id="api-key"
          type={show ? 'text' : 'password'}
          className={`${MONO_INPUT} pr-12`}
          value={value}
          onChange={(e) => onChange(e.target.value.trim())}
          placeholder="Paste your key"
          autoComplete="off"
          spellCheck={false}
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? 'Hide API key' : 'Show API key'}
          className="absolute right-0 inline-flex min-h-11 min-w-11 items-center justify-center text-on-surface-variant"
        >
          <Icon name={show ? 'visibility_off' : 'visibility'} />
        </button>
      </div>
      {getKeyUrl && (
        <a href={getKeyUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 self-start text-label-sm text-primary hover:underline">
          Get a key
          <Icon name="open_in_new" size={14} />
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
    <div className="flex items-center justify-between gap-4 pt-1">
      <div className="flex flex-col">
        <span className="text-label-lg">{label}</span>
        <span className="text-body-md text-on-surface-variant">{description}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="flex min-h-11 min-w-12 shrink-0 items-center justify-end"
      >
        <span className={`relative h-7 w-12 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-surface-container-highest'}`}>
          <span
            className={`absolute top-1 left-1 h-5 w-5 rounded-full transition-transform ${checked ? 'translate-x-5 bg-on-primary' : 'bg-outline'}`}
          />
        </span>
      </button>
    </div>
  )
}
