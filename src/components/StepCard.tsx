import type { TeachStep } from '../llm/types.ts'
import CodeBox from './CodeBox.tsx'
import { Icon, Loading, btn } from './ui.tsx'

interface StepCardProps {
  step: TeachStep
  index: number
  total: number
  /** Showing the simpler re-explanation. */
  simpler: boolean
  loading: boolean
  /** Loading because SOCH is answering the student's question. */
  answering?: boolean
  hint: string
  onNext: () => void
  onAgain: () => void
  onReplay: () => void
}

export default function StepCard({ step, index, total, simpler, loading, answering, hint, onNext, onAgain, onReplay }: StepCardProps) {
  const last = index === total - 1
  return (
    <article
      data-testid="step-card"
      className="soch-card soch-pop relative flex flex-col gap-2 overflow-hidden rounded-xl border border-primary/30 bg-surface-container-lowest p-5 pt-6 dark:bg-surface-container-low"
      aria-live="polite"
    >
      {/* Lesson progress: an animated marigold → violet bar along the top. */}
      <div className="absolute inset-x-0 top-0 h-1 bg-surface-container-highest/60" aria-hidden>
        <div className="soch-progress-flow h-full rounded-r-full transition-[width] duration-500 ease-out" style={{ width: `${((index + 1) / total) * 100}%` }} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-primary px-2 py-0.5 text-label-sm text-on-primary tabular-nums">
          Step {index + 1} of {total}
        </span>
        <div className="flex items-center gap-2">
          {simpler && <span className="rounded-full bg-warning-container px-2 py-0.5 text-label-sm text-on-warning-container">Simpler version</span>}
          <div className="flex items-center gap-1" aria-hidden>
            {Array.from({ length: total }, (_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${i === index ? 'w-5 bg-primary' : i < index ? 'w-2.5 bg-primary/50' : 'w-2.5 bg-surface-container-highest'}`}
              />
            ))}
          </div>
        </div>
      </div>

      <h2 className="text-title-lg">{step.title}</h2>
      {loading ? (
        <Loading label={answering ? 'Answering your doubt…' : 'Finding a simpler way to explain this…'} />
      ) : (
        <p className="text-body-lg text-pretty text-on-surface-variant">{step.say}</p>
      )}
      {step.code && !loading && (
        <div className="mt-2">
          <CodeBox code={step.code} title={simpler ? 'Example' : 'Look at this'} />
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={onAgain} disabled={loading} data-testid="step-again" className={btn.outline}>
          <Icon name="help" size={18} />
          Explain again
        </button>
        <button type="button" onClick={onReplay} disabled={loading} data-testid="step-replay" className={btn.icon} aria-label="Replay this step">
          <Icon name="volume_up" />
        </button>
        <button type="button" onClick={onNext} disabled={loading} data-testid="step-next" className={`${btn.primary} ml-auto`}>
          {last ? "Got it — let's do it" : 'Next'}
          <Icon name="arrow_forward" size={18} />
        </button>
      </div>
      <p className="text-label-sm font-normal text-on-surface-variant">
        {hint ||
          'Ask any doubt about this step (“why do we need this?”). Say “next / okay / haan / sari” to continue, or “why / samajh nahi aaya / gottilla” to hear it simpler.'}
      </p>
    </article>
  )
}
