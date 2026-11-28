import type { TeachStep } from '../llm/types.ts'
import CodeBox from './CodeBox.tsx'

interface StepCardProps {
  step: TeachStep
  index: number
  total: number
  /** Showing the simpler re-explanation. */
  simpler: boolean
  loading: boolean
  hint: string
  onNext: () => void
  onAgain: () => void
  onReplay: () => void
}

export default function StepCard({ step, index, total, simpler, loading, hint, onNext, onAgain, onReplay }: StepCardProps) {
  const last = index === total - 1
  return (
    <article className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm" aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5" aria-label={`Step ${index + 1} of ${total}`}>
          {Array.from({ length: total }, (_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${i === index ? 'w-6 bg-indigo-600' : i < index ? 'w-3 bg-indigo-300' : 'w-3 bg-slate-200'}`}
            />
          ))}
          <span className="ml-2 text-xs font-medium text-slate-500">
            Step {index + 1} of {total}
          </span>
        </div>
        {simpler && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Simpler version</span>}
      </div>

      <h2 className="mt-3 text-xl font-semibold">{step.title}</h2>
      {loading ? (
        <p className="mt-2 animate-pulse text-slate-400">Finding a simpler way to explain this…</p>
      ) : (
        <p className="mt-2 text-lg leading-relaxed text-slate-700">{step.say}</p>
      )}
      {step.code && !loading && (
        <div className="mt-4">
          <CodeBox code={step.code} title={simpler ? 'Example' : 'Look at this'} />
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onAgain}
          disabled={loading}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          🤔 Explain again
        </button>
        <button
          type="button"
          onClick={onReplay}
          disabled={loading}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          🔊 Replay
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={loading}
          className="ml-auto rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {last ? "Got it — let's do it →" : 'Next →'}
        </button>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        {hint || 'Say “next / okay / haan / sari” to continue, or “why / samajh nahi aaya / gottilla” to hear it simpler.'}
      </p>
    </article>
  )
}
