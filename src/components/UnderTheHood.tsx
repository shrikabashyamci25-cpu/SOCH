/**
 * "Under the hood": a small button that opens a slide-up drawer showing, live, what SOCH did for the
 * latest request — transcript → glossary fix → AI answer → honesty check → score — with the provider,
 * timing and whether the demo fallback answered. Reads features/pipelineLog.ts.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { usePipelineLog } from '../features/pipelineLog.ts'
import type { PipelineRequest, PipelineStep, PipelineStepKind, PipelineStepStatus } from '../features/pipelineLog.ts'
import { currentAskChain, useLastAsk } from '../llm/ask.ts'
import type { AskProvider } from '../llm/ask.ts'
import { useFallbackNote } from '../llm/fallback.ts'
import { useServerDetail, useServerStatus } from '../llm/serverHealth.ts'
import { useSettings } from '../store/settings.ts'
import { Icon, Pill, Spinner, btn } from './ui.tsx'
import type { Tone } from './ui.tsx'

/** The six stages every request is shown against (a step of another kind is listed under its stage). */
const STAGES: { id: string; label: string; kinds: PipelineStepKind[] }[] = [
  { id: 'stt', label: 'Transcript', kinds: ['listen', 'stt'] },
  { id: 'glossary', label: 'Glossary fix', kinds: ['term-correction', 'cleanup'] },
  { id: 'answer', label: 'AI answer', kinds: ['llm', 'parse', 'fallback', 'command'] },
  { id: 'honesty', label: 'Honesty check', kinds: ['honesty'] },
  { id: 'score', label: 'Score', kinds: ['score'] },
  { id: 'voice', label: 'Voice reply', kinds: ['tts'] },
]

const STATUS: Record<PipelineStepStatus, { tone: Tone; icon: string; text: string }> = {
  running: { tone: 'primary', icon: 'hourglass_top', text: 'Running' },
  ok: { tone: 'success', icon: 'check_circle', text: 'Done' },
  fallback: { tone: 'warning', icon: 'warning', text: 'Fallback' },
  error: { tone: 'error', icon: 'error', text: 'Failed' },
  skipped: { tone: 'neutral', icon: 'skip_next', text: 'Skipped' },
}

const STAGE_DOT: Record<PipelineStepStatus | 'none', string> = {
  running: 'border-primary bg-primary-container text-on-primary-container',
  ok: 'border-success bg-success-container text-on-success-container',
  fallback: 'border-warning bg-warning-container text-on-warning-container',
  error: 'border-error bg-error-container text-on-error-container',
  skipped: 'border-outline-variant bg-surface-container-low text-on-surface-variant',
  none: 'border-dashed border-outline-variant bg-transparent text-on-surface-variant',
}

/** Worst status wins for a stage with several steps. */
function stageStatus(steps: PipelineStep[]): PipelineStepStatus | 'none' {
  if (!steps.length) return 'none'
  for (const s of ['running', 'error', 'fallback', 'ok', 'skipped'] as const) if (steps.some((x) => x.status === s)) return s
  return 'none'
}

function ms(n: number | undefined): string {
  if (n === undefined) return ''
  return n < 1000 ? `${n} ms` : `${(n / 1000).toFixed(1)} s`
}

function time(t: number): string {
  try {
    return new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  } catch {
    return ''
  }
}

function StageRail({ request }: { request: PipelineRequest }) {
  return (
    <ol className="flex items-start gap-1 overflow-x-auto pb-1" aria-label="Pipeline stages">
      {STAGES.map((stage, i) => {
        const st = stageStatus(request.steps.filter((s) => stage.kinds.includes(s.kind)))
        const label = st === 'none' ? 'not in this request' : STATUS[st].text.toLowerCase()
        return (
          <li key={stage.id} className="flex min-w-0 flex-1 items-start gap-1">
            <div className="flex min-w-16 flex-1 flex-col items-center gap-1 text-center">
              <span className={`flex h-8 w-8 items-center justify-center rounded-full border-2 ${STAGE_DOT[st]}`} aria-hidden>
                {st === 'running' ? <Spinner size={14} /> : st === 'none' ? null : <Icon name={STATUS[st].icon} size={16} />}
              </span>
              <span className="text-label-sm">{stage.label}</span>
              <span className="sr-only">: {label}</span>
            </div>
            {i < STAGES.length - 1 && <span className="mt-4 h-0.5 w-3 shrink-0 bg-outline-variant" aria-hidden />}
          </li>
        )
      })}
    </ol>
  )
}

function StepRow({ step }: { step: PipelineStep }) {
  const s = STATUS[step.status]
  const hasDetail = step.input || step.output || step.error || step.meta
  return (
    <li className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest p-3 dark:bg-surface-container-low">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-label-lg">
          {step.status === 'running' ? <Spinner size={16} className="text-primary" /> : <Icon name={s.icon} size={18} />}
          <span className="truncate">{step.label}</span>
        </span>
        <span className="flex flex-wrap items-center gap-1">
          {step.fallbackUsed && <Pill tone="warning">Demo fallback</Pill>}
          <Pill tone={s.tone}>{s.text}</Pill>
          {step.ms !== undefined && <span className="text-label-sm text-on-surface-variant tabular-nums">{ms(step.ms)}</span>}
        </span>
      </div>
      {step.provider && <p className="mt-1 text-label-sm text-on-surface-variant">via {step.provider}</p>}
      {hasDetail && (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-body-md">
          {step.input && (
            <>
              <dt className="text-label-sm text-on-surface-variant">In</dt>
              <dd className="line-clamp-3 break-words">{step.input}</dd>
            </>
          )}
          {step.output && (
            <>
              <dt className="text-label-sm text-on-surface-variant">Out</dt>
              <dd className="line-clamp-4 break-words">{step.output}</dd>
            </>
          )}
          {step.error && (
            <>
              <dt className="text-label-sm text-error">{step.fallbackUsed ? 'Why' : 'Error'}</dt>
              <dd className="break-words text-error">{step.error}</dd>
            </>
          )}
          {step.meta && (
            <>
              <dt className="text-label-sm text-on-surface-variant">Info</dt>
              <dd className="text-on-surface-variant">
                {Object.entries(step.meta)
                  .map(([k, v]) => `${k}: ${String(v)}`)
                  .join(' · ')}
              </dd>
            </>
          )}
        </dl>
      )}
    </li>
  )
}

function providerName(p: AskProvider): string {
  if (p.id === 'server') return 'Gemini via SOCH server'
  if (p.id === 'gemini') return 'Gemini (your key)'
  return p.label
}

/**
 * Which AI is live right now — or, when SOCH is on Demo, the real reason for each live option
 * (proxy not running, no key, last call's error), so a Demo answer is never a mystery.
 */
function AiConnection() {
  const settings = useSettings()
  const server = useServerStatus()
  const serverWhy = useServerDetail()
  const note = useFallbackNote()
  const last = useLastAsk()
  const chain = currentAskChain(settings)

  const reasons: string[] = []
  if (!chain.length) {
    if (settings.provider === 'demo') reasons.push('Demo is chosen in Settings → Provider.')
    else {
      if (server === 'checking') reasons.push('Still checking the SOCH server…')
      else if (serverWhy) reasons.push(`SOCH server: ${serverWhy}`)
      if (!settings.geminiApiKey.trim()) reasons.push('Your own Gemini key: none saved in Settings.')
      if (!settings.openaiApiKey.trim()) reasons.push('Backup AI: no OpenAI-compatible key in Settings.')
    }
  }
  const failedAttempts = last?.offline ? last.attempts.filter((a) => !a.ok) : []

  return (
    <div
      className={`flex flex-col gap-1 rounded-lg p-3 text-body-md ${chain.length ? 'bg-surface-container-low dark:bg-surface-container' : 'bg-warning-container text-on-warning-container'}`}
      role="status"
    >
      <p className="flex flex-wrap items-center gap-2 text-label-lg">
        <Icon name={chain.length ? 'cloud_done' : 'cloud_off'} size={18} />
        {chain.length ? `Live AI: ${chain.map(providerName).join(' → ')}` : 'Demo mode: no live AI is available'}
      </p>
      {reasons.length > 0 && (
        <ul className="ml-6 list-disc">
          {reasons.map((r) => (
            <li key={r} className="break-words">
              {r}
            </li>
          ))}
        </ul>
      )}
      {note && (
        <p className="break-words text-error">
          Last answer came from Demo because {note.from} failed: {note.reason}
        </p>
      )}
      {failedAttempts.length > 0 && (
        <p className="break-words text-error">
          Last request, every live AI failed: {failedAttempts.map((a) => `${a.label}${a.model ? ` (${a.model})` : ''}: ${a.error ?? 'failed'}`).join(' · ')}
        </p>
      )}
    </div>
  )
}

function Drawer({ onClose }: { onClose: () => void }) {
  const requests = usePipelineLog()
  const [pickedId, setPickedId] = useState<string | null>(null)
  // Follow the latest request live unless the student picked an older one.
  const request = (pickedId && requests.find((r) => r.id === pickedId)) || requests[0] || null
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  // Slide up on open (no motion under prefers-reduced-motion).
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(raf)
  }, [])

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [onClose])

  const total = request?.endedAt ? request.endedAt - request.startedAt : undefined
  const fellBack = request?.steps.some((s) => s.fallbackUsed)

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button type="button" aria-label="Close Under the hood" onClick={onClose} className="absolute inset-0 bg-on-surface/30" tabIndex={-1} />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`relative flex max-h-[80vh] w-full max-w-2xl flex-col gap-4 rounded-t-2xl border border-outline-variant/40 bg-surface p-card shadow-card transition-transform duration-200 ease-out motion-reduce:transition-none lg:p-card-lg ${shown ? 'translate-y-0' : 'translate-y-full'}`}
      >
        <span className="mx-auto h-1 w-10 rounded-full bg-outline-variant" aria-hidden />
        <header className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id={titleId} className="font-display text-headline-md">
              Under the hood
            </h2>
            <p className="text-body-md text-on-surface-variant">What SOCH did with your last request, step by step.</p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} className={btn.icon} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>

        <AiConnection />

        {!request ? (
          <p className="rounded-lg bg-surface-container-low p-4 text-body-md text-on-surface-variant dark:bg-surface-container">
            Nothing yet. Ask something out loud and watch each step appear here live.
          </p>
        ) : (
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-col">
                <span className="text-title-md">{request.label}</span>
                <span className="text-label-sm text-on-surface-variant">
                  {time(request.startedAt)}
                  {total !== undefined ? ` · ${ms(total)} total` : ' · running…'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {fellBack && <Pill tone="warning">Used demo fallback</Pill>}
                {requests.length > 1 && (
                  <label className="flex items-center gap-2 text-label-sm text-on-surface-variant">
                    <span className="sr-only">Show request</span>
                    <select
                      value={pickedId ?? ''}
                      onChange={(e) => setPickedId(e.target.value || null)}
                      className="min-h-11 rounded-full border border-outline-variant bg-surface-container-lowest px-3 text-label-sm text-on-surface dark:bg-surface-container-low"
                    >
                      <option value="">Latest (live)</option>
                      {requests.slice(1).map((r) => (
                        <option key={r.id} value={r.id}>
                          {time(r.startedAt)} · {r.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </div>
            <StageRail request={request} />
            <ul className="flex flex-col gap-2" aria-live="polite" aria-label="Steps">
              {request.steps.map((s) => (
                <StepRow key={s.id} step={s} />
              ))}
            </ul>
            <p className="text-label-sm text-on-surface-variant">Kept in memory on this device only. API keys and audio are never logged.</p>
          </div>
        )}
      </section>
    </div>
  )
}

/** Small "Under the hood" button + its drawer. Drop it anywhere (header actions work well). */
export default function UnderTheHood({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const latest = usePipelineLog(1)[0]
  const running = !!latest && !latest.endedAt
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${btn.outline} relative px-3 lg:px-4`}
        aria-label="Under the hood: see each step SOCH ran"
        title="Under the hood"
      >
        <Icon name="construction" size={18} />
        <span className={compact ? 'sr-only' : 'hidden sm:inline'}>Under the hood</span>
        {running && <span className="absolute top-1.5 right-1.5 h-2 w-2 animate-pulse rounded-full bg-primary" aria-hidden />}
      </button>
      {open && <Drawer onClose={() => setOpen(false)} />}
    </>
  )
}
