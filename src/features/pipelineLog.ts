/**
 * PIPELINE LOG — records each step of one student request (transcript → glossary fix → AI answer →
 * honesty check → score, plus cleanup / fallback / tts when they happen) so the "Under the hood"
 * drawer (components/UnderTheHood.tsx) can show what ran, how long it took, which provider answered
 * and whether the demo fallback kicked in.
 *
 * - In memory only (last MAX_REQUESTS requests), never persisted.
 * - Redacted: text fields are truncated; callers pass student text and summaries only, never keys,
 *   auth headers or audio.
 * - subscribe / notify like llm/fallback.ts; usePipelineLog() is the React hook.
 */
import { useSyncExternalStore } from 'react'
import { describeAsk, getLastAsk } from '../llm/ask.ts'
import type { AskResult } from '../llm/ask.ts'
import { getFallbackNote } from '../llm/fallback.ts'
import type { LLMProvider } from '../llm/types.ts'
import { VOICE_ENGINE_LABEL, lastSpokenText, onVoiceStatus } from '../voice/voice.ts'
import type { VoiceStatus } from '../voice/voice.ts'

export type PipelineStepKind =
  | 'listen'
  | 'stt'
  | 'term-correction'
  | 'command'
  | 'cleanup'
  | 'llm'
  | 'parse'
  | 'fallback'
  | 'honesty'
  | 'score'
  | 'tts'
  | 'storage'

export type PipelineStepStatus = 'running' | 'ok' | 'error' | 'fallback' | 'skipped'

export interface PipelineStep {
  id: string
  requestId: string
  kind: PipelineStepKind
  /** Human label, e.g. "AI answer · teach plan". */
  label: string
  status: PipelineStepStatus
  startedAt: number
  endedAt?: number
  /** endedAt - startedAt, once finished. */
  ms?: number
  /** Provider / engine that ran it, e.g. "Gemini", "Web Speech", "Demo", "Dictionary". */
  provider?: string
  model?: string
  /** True when the real provider failed and the scripted demo answered instead. */
  fallbackUsed?: boolean
  /** Short, redacted previews. */
  input?: string
  output?: string
  error?: string
  meta?: Record<string, string | number | boolean>
}

/** One student request (e.g. "asked a doubt", "explained it back"). */
export interface PipelineRequest {
  id: string
  label: string
  startedAt: number
  endedAt?: number
  steps: PipelineStep[]
}

export interface StepResult {
  status: Exclude<PipelineStepStatus, 'running'>
  output?: string
  error?: string
  provider?: string
  model?: string
  fallbackUsed?: boolean
  meta?: PipelineStep['meta']
}

const MAX_REQUESTS = 20
const MAX_TEXT = 2000

let requests: PipelineRequest[] = [] // newest first
let snapshot: PipelineRequest[] = []
let seq = 0
const listeners = new Set<() => void>()

function emit() {
  // New array identities so useSyncExternalStore sees the change.
  snapshot = requests.map((r) => ({ ...r, steps: r.steps.slice() }))
  listeners.forEach((l) => l())
}

function nextId(prefix: string): string {
  seq += 1
  return `${prefix}${Date.now().toString(36)}-${seq}`
}

/** Truncates long text so the log stays small (and full documents never sit in it). */
export function clip(text: string | undefined, max = MAX_TEXT): string | undefined {
  if (text === undefined) return undefined
  const t = text.trim()
  return t.length > max ? `${t.slice(0, max)}…` : t
}

function findStep(stepId: string): PipelineStep | undefined {
  for (const r of requests) {
    const s = r.steps.find((x) => x.id === stepId)
    if (s) return s
  }
  return undefined
}

/** Start a request. Returns its id. */
export function beginRequest(label: string): string {
  const id = nextId('req-')
  requests = [{ id, label, startedAt: Date.now(), steps: [] }, ...requests].slice(0, MAX_REQUESTS)
  emit()
  return id
}

/** Mark a request finished (steps still running are marked skipped). */
export function endRequest(requestId: string): void {
  const r = requests.find((x) => x.id === requestId)
  if (!r || r.endedAt) return
  const now = Date.now()
  r.endedAt = now
  r.steps = r.steps.map((s) => (s.status === 'running' ? { ...s, status: 'skipped', endedAt: now, ms: now - s.startedAt } : s))
  emit()
}

/** Start a step inside a request. Returns the step id ("" if the request is gone). */
export function startStep(requestId: string, kind: PipelineStepKind, label: string, input?: string, provider?: string): string {
  const r = requests.find((x) => x.id === requestId)
  if (!r) return ''
  const id = nextId('step-')
  r.steps = [...r.steps, { id, requestId, kind, label, status: 'running', startedAt: Date.now(), input: clip(input), provider }]
  emit()
  return id
}

/** Finish a step. */
export function endStep(stepId: string, result: StepResult): void {
  const s = findStep(stepId)
  if (!s) return
  const r = requests.find((x) => x.id === s.requestId)
  if (!r) return
  const endedAt = Date.now()
  const done: PipelineStep = {
    ...s,
    ...result,
    provider: result.provider ?? s.provider,
    output: clip(result.output),
    error: clip(result.error, 400),
    endedAt,
    ms: endedAt - s.startedAt,
  }
  r.steps = r.steps.map((x) => (x.id === stepId ? done : x))
  emit()
}

/** Log a step that already happened (e.g. the transcript, a dictionary fix) in one call. */
export function logStep(
  requestId: string,
  kind: PipelineStepKind,
  label: string,
  step: { input?: string; ms?: number } & Partial<StepResult>,
): void {
  const id = startStep(requestId, kind, label, step.input, step.provider)
  if (!id) return
  const s = findStep(id)
  if (s && step.ms !== undefined) s.startedAt = Date.now() - step.ms
  endStep(id, { status: step.status ?? 'ok', ...step })
}

/** Convenience: time an async step — start, await, end with ok / error (rethrows errors). */
export async function traceStep<T>(
  requestId: string,
  kind: PipelineStepKind,
  label: string,
  run: () => Promise<T>,
  describe?: (value: T) => Partial<StepResult>,
  input?: string,
  provider?: string,
): Promise<T> {
  const id = startStep(requestId, kind, label, input, provider)
  try {
    const value = await run()
    endStep(id, { status: 'ok', ...describe?.(value) })
    return value
  } catch (e) {
    endStep(id, { status: 'error', error: e instanceof Error ? e.message : String(e) })
    throw e
  }
}

/** Display name of an LLM provider. */
export function providerName(p: Pick<LLMProvider, 'id' | 'label'>): string {
  switch (p.id) {
    case 'demo':
      return 'Demo (scripted)'
    case 'openai':
      return 'OpenAI-compatible'
    case 'server':
      return p.label === 'Connecting…' ? 'Connecting…' : 'Gemini (SOCH server)'
    default:
      return 'Gemini (your key)'
  }
}

/** Step fields for one ask.ts call: the engine that really answered, its model, timing and any fallback. */
export function askStepResult(r: AskResult<unknown>): StepResult {
  const failed = r.attempts.filter((a) => !a.ok)
  return {
    status: r.offline ? 'fallback' : r.fellBack ? 'fallback' : 'ok',
    provider: r.fellBack || r.offline ? describeAsk(r) : r.label,
    model: r.model,
    error: failed.length ? failed.map((a) => `${a.label}: ${a.error ?? 'failed'}`).join(' · ') : undefined,
    meta: { 'AI time': `${r.ms} ms`, ...(r.attempts.length > 1 ? { tries: r.attempts.length } : {}) },
  }
}

/**
 * traceStep for one LLM call through the app's provider. Reads which engine really answered from ask.ts
 * (Gemini / server / backup, with model and timing), and whether the per-call demo fallback
 * (llm/fallback.ts) answered instead because every AI failed.
 */
export async function traceLLM<T>(
  requestId: string,
  kind: PipelineStepKind,
  label: string,
  provider: Pick<LLMProvider, 'id' | 'label'>,
  input: string | undefined,
  run: () => Promise<T>,
  summarize: (value: T) => string,
): Promise<T> {
  const name = providerName(provider)
  const id = startStep(requestId, kind, label, input, name)
  const before = getLastAsk()
  try {
    const value = await run()
    const after = getLastAsk()
    const real = provider.id !== 'demo' && after && after !== before ? after : null
    const note = provider.id === 'demo' ? null : getFallbackNote()
    if (note && real?.offline) {
      endStep(id, {
        status: 'fallback',
        output: summarize(value),
        provider: `${describeAsk(real)} → Demo (scripted)`,
        fallbackUsed: true,
        error: note.reason,
      })
    } else if (real) {
      endStep(id, { ...askStepResult(real), output: summarize(value) })
    } else {
      endStep(id, {
        status: note ? 'fallback' : 'ok',
        output: summarize(value),
        provider: note ? `${name} → Demo` : name,
        fallbackUsed: !!note,
        error: note ? note.reason : undefined,
      })
    }
    return value
  } catch (e) {
    endStep(id, { status: 'error', error: e instanceof Error ? e.message : String(e) })
    throw e
  }
}

// ───────────── voice engine steps (logged automatically from voice.ts) ─────────────

/** Speech belongs to the newest request if it started this recently (a lesson step is spoken right after). */
const VOICE_ATTACH_MS = 3 * 60_000

function voiceTarget(): PipelineRequest | null {
  const r = requests[0]
  return r && Date.now() - r.startedAt < VOICE_ATTACH_MS ? r : null
}

let lastSpeakSeen: VoiceStatus['lastSpeak'] = null

/** Every finished speak() (Sarvam / browser voice) becomes a "Voice reply" step on the newest request. */
function onVoice(v: VoiceStatus) {
  const sp = v.lastSpeak
  if (!sp || sp === lastSpeakSeen) return
  lastSpeakSeen = sp
  const r = voiceTarget()
  if (!r || sp.engine === 'none') return
  const spoken = lastSpokenText()?.text
  logStep(r.id, 'tts', 'Voice reply', {
    input: spoken ? clip(spoken, 200) : undefined,
    output: sp.completed ? 'Spoken in full.' : 'Interrupted (barge-in or stop).',
    provider: sp.fellBack ? `Sarvam ✗ → ${VOICE_ENGINE_LABEL[sp.engine]}` : sp.engine === 'sarvam' ? 'Sarvam Bulbul' : VOICE_ENGINE_LABEL[sp.engine],
    status: sp.fellBack ? 'fallback' : 'ok',
    error: sp.error,
    ms: sp.ms,
    meta: sp.firstAudioMs !== null ? { 'first audio': `${sp.firstAudioMs} ms` } : undefined,
  })
}

try {
  onVoiceStatus(onVoice)
} catch {
  // non-browser
}

/** Newest first. */
export function recentRequests(limit = MAX_REQUESTS): PipelineRequest[] {
  return snapshot.slice(0, limit)
}

export function latestRequest(): PipelineRequest | null {
  return snapshot[0] ?? null
}

export function clearPipelineLog(): void {
  requests = []
  emit()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

const getSnapshot = () => snapshot

/** React hook for the "Under the hood" drawer: recent requests (newest first), live-updating. */
export function usePipelineLog(limit = MAX_REQUESTS): PipelineRequest[] {
  const all = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return limit >= all.length ? all : all.slice(0, limit)
}
