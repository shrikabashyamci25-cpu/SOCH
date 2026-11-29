import { useEffect, useState } from 'react'
import { EXPLAIN_MAX_SECONDS, MIN_EXPLAIN_WORDS } from '../features/explainBack.ts'
import type { ExplainBackScore } from '../llm/types.ts'
import ScoreRing from './ScoreRing.tsx'
import { Icon, Loading, btn } from './ui.tsx'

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
  /** XP this lesson earned (shown once saved). */
  xp?: number | null
  onNewQuestion: () => void
}

function headline(score: number): string {
  if (score >= 5) return 'Excellent!'
  if (score === 4) return 'Solid intuition!'
  if (score === 3) return 'Getting there'
  return "Let's go over it again"
}

export default function ExplainPanel({ question, stage, guide, answer, result, listening, saved, xp, onNewQuestion }: ExplainPanelProps) {
  return (
    <div className="flex flex-col gap-5" aria-live="polite">
      {/* Prompt */}
      <article className="flex flex-col gap-2 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-5 lg:p-7 dark:bg-surface-container-low">
        <span className="text-label-sm text-primary">Explain it back · SOCH asks</span>
        <h2 className="font-display text-headline-md text-balance lg:text-headline-lg">{question}</h2>
        <p className="text-body-md text-on-surface-variant">
          Speak naturally in English, Kannada, or Hindi. No textbook definitions needed.
        </p>
      </article>

      {stage === 'answering' && (
        <>
          {guide && (
            <div className="flex items-start gap-2 rounded-lg bg-warning-container p-4 text-on-warning-container">
              <Icon name="lightbulb" className="mt-0.5" />
              <div>
                <p className="text-label-lg">Hint</p>
                <p className="text-body-md">{guide}</p>
              </div>
            </div>
          )}
          {listening ? (
            <ListenTimer seconds={EXPLAIN_MAX_SECONDS} />
          ) : (
            <p className="text-center text-body-md text-on-surface-variant">
              Tap the mic and explain in your own words — at least {MIN_EXPLAIN_WORDS} words, up to {EXPLAIN_MAX_SECONDS}{' '}
              seconds. Tap again when you're done.
            </p>
          )}
        </>
      )}

      {stage === 'scoring' && (
        <Loading label="Checking how well you explained it…" className="self-center" />
      )}

      {stage === 'scored' && result && (
        <section
          aria-label="Your understanding result"
          className="flex flex-col gap-4 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-5 lg:p-7 dark:bg-surface-container-low"
        >
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <ScoreRing score={result.score} size={88} />
            <div className="flex flex-col">
              <h3 className="font-display text-headline-md">{headline(result.score)}</h3>
              {result.keyConcept && <p className="text-body-md text-on-surface-variant">{result.keyConcept}</p>}
            </div>
          </div>

          {result.gotRight && (
            <div className="flex items-start gap-2 rounded-lg bg-success-container p-4 text-on-success-container">
              <Icon name="check_circle" className="mt-0.5" />
              <div className="flex flex-col gap-1">
                <span className="text-label-lg">You got right</span>
                <p className="text-body-md">{result.gotRight}</p>
              </div>
            </div>
          )}
          {result.toAdd && (
            <div className="flex items-start gap-2 rounded-lg bg-warning-container p-4 text-on-warning-container">
              <Icon name="lightbulb" className="mt-0.5" />
              <div className="flex flex-col gap-1">
                <span className="text-label-lg">One more thing</span>
                <p className="text-body-md">{result.toAdd}</p>
              </div>
            </div>
          )}

          {answer && (
            <details className="text-body-md">
              <summary className="cursor-pointer text-on-surface-variant">What you said</summary>
              <p className="mt-1 rounded-lg bg-surface-container-low p-3 dark:bg-surface-container">{answer}</p>
            </details>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex flex-wrap items-center gap-2 text-label-sm text-on-surface-variant">
              {saved && xp ? (
                <span className="soch-xp-gain inline-flex items-center gap-1 rounded-full bg-secondary-container px-3 py-1 text-on-secondary-container">
                  <Icon name="bolt" size={16} fill />+{xp} XP
                </span>
              ) : null}
              {saved && (
                <span className="inline-flex items-center gap-1">
                  <Icon name="check" size={16} /> Saved to Progress and History
                </span>
              )}
            </span>
            <button type="button" onClick={onNewQuestion} className={btn.primary}>
              Ask another doubt
            </button>
          </div>
        </section>
      )}
    </div>
  )
}

/** Circular countdown shown while the student is explaining (remounts on each listen). */
function ListenTimer({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    const start = Date.now()
    const id = window.setInterval(() => {
      setLeft(Math.max(0, seconds - Math.floor((Date.now() - start) / 1000)))
    }, 250)
    return () => window.clearInterval(id)
  }, [seconds])
  const r = 54
  const c = 2 * Math.PI * r
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl bg-surface-container-low p-5 dark:bg-surface-container">
      <div className="relative flex h-[120px] w-[120px] items-center justify-center">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
          <circle cx="60" cy="60" r={r} fill="none" strokeWidth="6" className="stroke-surface-container-high" />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - left / seconds)}
            className="stroke-primary transition-[stroke-dashoffset] duration-300"
          />
        </svg>
        <span className="absolute font-display text-headline-md text-primary tabular-nums">
          0:{String(left).padStart(2, '0')}
        </span>
      </div>
      <p className="text-body-md text-on-surface-variant">left · Listening, take your time</p>
    </div>
  )
}
