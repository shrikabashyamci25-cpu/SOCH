/**
 * PIPELINE LOG (skeleton) — records each step of one student request (listen → speech-to-text →
 * term correction → LLM cleanup → LLM call → JSON parse → fallback → honesty check → TTS) so an
 * "Under the hood" drawer can show what happened, how long each step took and which provider answered.
 *
 * Status: signatures only. Nothing records into it yet.
 *
 * TODO(pipelineLog):
 *  - In-memory ring buffer (last ~20 requests), not persisted; subscribe/notify like fallback.ts.
 *  - Redact: never store API keys, auth headers or full audio; truncate long text (e.g. 2 KB per field).
 *  - Call sites: voice/voice.ts, llm/ask.ts, llm/fallback.ts, features/useCoreLoop.ts, features/tryDemo.ts.
 *  - Drawer UI: components/UnderTheHood.tsx (timeline of steps with status + ms).
 */
import { notImplemented } from '../app/notImplemented.ts'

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
  /** Human label, e.g. "Gemini · teach plan". */
  label: string
  status: PipelineStepStatus
  startedAt: number
  endedAt?: number
  /** Provider / engine that ran it, e.g. "gemini", "web-speech", "demo". */
  provider?: string
  model?: string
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
  meta?: PipelineStep['meta']
}

/** Start a request. Returns its id. */
export function beginRequest(label: string): string {
  return notImplemented('beginRequest', label)
}

/** Mark a request finished. */
export function endRequest(requestId: string): void {
  notImplemented('endRequest', requestId)
}

/** Start a step inside a request. Returns the step id. */
export function startStep(requestId: string, kind: PipelineStepKind, label: string, input?: string): string {
  return notImplemented('startStep', requestId, kind, label, input)
}

/** Finish a step. */
export function endStep(stepId: string, result: StepResult): void {
  notImplemented('endStep', stepId, result)
}

/** Convenience: time an async step — start, await, end with ok / error (rethrows errors). */
export function traceStep<T>(
  requestId: string,
  kind: PipelineStepKind,
  label: string,
  run: () => Promise<T>,
  describe?: (value: T) => Partial<StepResult>,
): Promise<T> {
  return notImplemented('traceStep', requestId, kind, label, run, describe)
}

/** Newest first. */
export function recentRequests(limit?: number): PipelineRequest[] {
  return notImplemented('recentRequests', limit)
}

export function clearPipelineLog(): void {
  notImplemented('clearPipelineLog')
}

/** React hook for the "Under the hood" drawer: recent requests, live-updating. */
export function usePipelineLog(limit?: number): PipelineRequest[] {
  return notImplemented('usePipelineLog', limit)
}
