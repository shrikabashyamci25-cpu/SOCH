/**
 * Demo fallback: when a real provider (Gemini / OpenAI) call fails, show a toast, switch this tab to
 * Demo mode and answer the same request from the scripted demo provider, so the lesson keeps going.
 * The saved settings are not changed; "Try AI again" (toast or Settings) switches back.
 */
import { useSyncExternalStore } from 'react'
import { showToast } from '../app/toast.ts'
import { demoProvider } from './demoProvider.ts'
import type { LLMProvider } from './types.ts'

export interface FallbackState {
  /** Provider that failed, e.g. "Google Gemini". */
  from: string
  reason: string
}

let state: FallbackState | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function getDemoFallback(): FallbackState | null {
  return state
}

export function clearDemoFallback(): void {
  if (!state) return
  state = null
  emit()
}

function activate(from: string, e: unknown) {
  const reason = e instanceof Error && e.message ? e.message : 'Unknown error.'
  const first = state === null
  state = { from, reason }
  emit()
  if (!first) return
  showToast({
    tone: 'error',
    title: `${from} didn't answer, so I switched to Demo mode`,
    body: `${reason} You'll get scripted demo answers until you try the AI again.`,
    durationMs: 0,
    actions: [
      { label: 'Try AI again', onClick: clearDemoFallback },
      { label: 'Settings', to: '/settings' },
    ],
  })
}

export function useDemoFallback(): FallbackState | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    getDemoFallback,
    getDemoFallback,
  )
}

type Method = Exclude<keyof LLMProvider, 'id' | 'label' | 'testConnection' | 'cleanupTranscript'>

/** Wraps a real provider: failures fall back to the demo provider (see file comment). */
export function withDemoFallback(real: LLMProvider): LLMProvider {
  function call<M extends Method>(method: M) {
    type Fn = (...args: Parameters<LLMProvider[M]>) => ReturnType<LLMProvider[M]>
    const run = async (...args: Parameters<LLMProvider[M]>) => {
      const demo = demoProvider[method] as unknown as Fn
      if (state) return demo.apply(demoProvider, args)
      try {
        return await (real[method] as unknown as Fn).apply(real, args)
      } catch (e) {
        activate(real.label, e)
        return demo.apply(demoProvider, args)
      }
    }
    return run as unknown as LLMProvider[M]
  }
  return {
    id: real.id,
    label: real.label,
    teach: call('teach'),
    reexplain: call('reexplain'),
    solve: call('solve'),
    checkAttempt: call('checkAttempt'),
    scoreExplanation: call('scoreExplanation'),
    guidingQuestion: call('guidingQuestion'),
    answer: call('answer'),
    neutralize: call('neutralize'),
    judgeHonesty: call('judgeHonesty'),
    vivaExtract: call('vivaExtract'),
    vivaScore: call('vivaScore'),
    // Best-effort already (returns the input on failure); skip it entirely once we're on demo.
    cleanupTranscript: (req) => (state ? Promise.resolve(req.text) : real.cleanupTranscript(req)),
    testConnection: () => real.testConnection(),
  }
}
