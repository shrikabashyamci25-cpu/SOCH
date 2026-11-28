import { useEffect, useState } from 'react'
import { EXPLAIN_MAX_SECONDS, MIN_EXPLAIN_WORDS } from '../features/explainBack.ts'
import type { ExplainBackScore } from '../llm/types.ts'
import ScoreRing from './ScoreRing.tsx'

export type ExplainStage = 'answering' | 'scoring' | 'scored'

interface ExplainPanelProps {
  question: string
  stage: ExplainStage
  /** Guiding question after a too-short / off-topic answer. */
  guide: string | null
  answer: string | null
  result: ExplainBackScore | null
  listening: boolean
  saved: boolean
  onNewQuestion: () => void
}

export default function ExplainPanel({ question, stage, guide, answer, result, listening, saved, onNewQuestion }: ExplainPanelProps) {
  return (
    <section className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/60 p-5" aria-live="polite">
      <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Explain it back</p>
      <p className="mt-2 text-xl font-semibold text-slate-900">{question}</p>

      {stage === 'answering' && (
        <div className="mt-3 space-y-3">
          {guide && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Hint</p>
              <p className="mt-1 text-slate-800">{guide}</p>
            </div>
          )}
          {listening ? (
            <ListenTimer seconds={EXPLAIN_MAX_SECONDS} />
          ) : (
            <p className="text-sm text-slate-600">
              Tap the mic and explain in your own words — at least {MIN_EXPLAIN_WORDS} words, up to {EXPLAIN_MAX_SECONDS}{' '}
              seconds. Tap again when you're done.
            </p>
          )}
        </div>
      )}

      {stage === 'scoring' && <p className="mt-3 animate-pulse text-slate-500">Checking how well you explained it…</p>}

      {stage === 'scored' && result && (
        <div className="mt-4">
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
            <ScoreRing score={result.score} />
            <div className="flex-1 space-y-3">
              {result.gotRight && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">✓ You got</p>
                  <p className="mt-0.5 text-slate-800">{result.gotRight}</p>
                </div>
              )}
              {result.toAdd && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">＋ One more thing</p>
                  <p className="mt-0.5 text-slate-800">{result.toAdd}</p>
                </div>
              )}
              {result.keyConcept && (
                <div className="rounded-xl bg-white p-3 ring-1 ring-indigo-100">
                  <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Key concept</p>
                  <p className="mt-0.5 text-sm text-slate-700">{result.keyConcept}</p>
                </div>
              )}
            </div>
          </div>
          {answer && (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-slate-500">What you said</summary>
              <p className="mt-1 rounded-lg bg-white p-3 text-slate-700">{answer}</p>
            </details>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500">{saved ? '✓ Saved to your Progress' : ''}</span>
            <button
              type="button"
              onClick={onNewQuestion}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Ask another doubt
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

/** Countdown shown while the student is explaining (remounts on each listen). */
function ListenTimer({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    const start = Date.now()
    const id = window.setInterval(() => {
      setLeft(Math.max(0, seconds - Math.floor((Date.now() - start) / 1000)))
    }, 250)
    return () => window.clearInterval(id)
  }, [seconds])
  return (
    <div>
      <div className="flex justify-between text-xs font-medium text-rose-700">
        <span>Listening… take your time</span>
        <span className="tabular-nums">0:{String(left).padStart(2, '0')} left</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-rose-100">
        <div className="h-full rounded-full bg-rose-500 transition-[width] duration-300" style={{ width: `${(left / seconds) * 100}%` }} />
      </div>
    </div>
  )
}
