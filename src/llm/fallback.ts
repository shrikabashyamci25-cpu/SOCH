/**
 * Per-turn demo fallback: when a real provider call fails, show a toast with the real reason, answer
 * that call from the scripted demo provider, and keep a visible note until a real call succeeds again.
 * The next call always tries the real provider first.
 */
import { useSyncExternalStore } from 'react'
import { showToast } from '../app/toast.ts'
import { updateSettings } from '../store/settings.ts'
import { demoProvider } from './demoProvider.ts'
import { FALLBACK_GEMINI_MODEL } from './geminiShared.ts'
import { LLMError } from './types.ts'
import type { LLMErrorKind, LLMProvider } from './types.ts'

export interface FallbackNote {
  /** Provider that failed, e.g. "Gemini". */
  from: string
  reason: string
  kind: LLMErrorKind | 'unknown'
}

let note: FallbackNote | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function getFallbackNote(): FallbackNote | null {
  return note
}

export function clearFallbackNote(): void {
  if (!note) return
  note = null
  emit()
}

function shortName(p: LLMProvider): string {
  return p.id === 'openai' ? 'The AI' : 'Gemini'
}

function recordFailure(p: LLMProvider, e: unknown) {
  const kind = e instanceof LLMError ? e.kind : 'unknown'
  const reason = e instanceof Error && e.message ? e.message : 'Unknown error.'
  note = { from: shortName(p), reason, kind }
  emit()
  const fixModel = kind === 'not-found' && p.id !== 'openai'
  showToast({
    tone: 'error',
    title: `${note.from} failed, so this answer is from Demo mode`,
    body: reason,
    durationMs: 12000,
    actions: fixModel
      ? [{ label: `Use ${FALLBACK_GEMINI_MODEL}`, onClick: () => updateSettings({ geminiModel: FALLBACK_GEMINI_MODEL }) }]
      : [{ label: 'Settings', to: '/settings' }],
  })
}

export function useFallbackNote(): FallbackNote | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    getFallbackNote,
    getFallbackNote,
  )
}

type Method = Exclude<keyof LLMProvider, 'id' | 'label' | 'testConnection' | 'cleanupTranscript' | 'transcribe'>

/** Wraps a real provider: a failed call falls back to the demo provider for that call (see file comment). */
export function withDemoFallback(real: LLMProvider): LLMProvider {
  function call<M extends Method>(method: M) {
    type Fn = (...args: Parameters<LLMProvider[M]>) => ReturnType<LLMProvider[M]>
    const run = async (...args: Parameters<LLMProvider[M]>) => {
      try {
        const out = await (real[method] as unknown as Fn).apply(real, args)
        clearFallbackNote()
        return out
      } catch (e) {
        recordFailure(real, e)
        return (demoProvider[method] as unknown as Fn).apply(demoProvider, args)
      }
    }
    return run as unknown as LLMProvider[M]
  }
  return {
    id: real.id,
    label: real.label,
    teach: call('teach'),
    reexplain: call('reexplain'),
    followUp: call('followUp'),
    build: call('build'),
    solve: call('solve'),
    checkAttempt: call('checkAttempt'),
    scoreExplanation: call('scoreExplanation'),
    guidingQuestion: call('guidingQuestion'),
    answer: call('answer'),
    neutralize: call('neutralize'),
    judgeHonesty: call('judgeHonesty'),
    vivaExtract: call('vivaExtract'),
    vivaScore: call('vivaScore'),
    // Best-effort already: returns the input text on failure.
    cleanupTranscript: (req) => real.cleanupTranscript(req),
    testConnection: () => real.testConnection(),
    // Transcription failures are silent: the caller just keeps the Web Speech transcript.
    ...(real.transcribe ? { transcribe: real.transcribe.bind(real) } : {}),
  }
}
