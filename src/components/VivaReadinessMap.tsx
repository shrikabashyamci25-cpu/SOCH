import { READINESS_LABEL, finalScore, readinessOf } from '../features/viva.ts'
import type { PartResult, Readiness } from '../features/viva.ts'
import { Icon, btn } from './ui.tsx'

const CHIP: Record<Readiness, { cls: string; icon: string }> = {
  can: { cls: 'bg-success-container text-on-success-container', icon: 'check_circle' },
  shaky: { cls: 'bg-warning-container text-on-warning-container', icon: 'error' },
  cant: { cls: 'bg-error-container text-on-error-container', icon: 'cancel' },
}

/** Average final score as a 0–100 readiness percentage. */
export function readinessPercent(results: PartResult[]): number {
  if (!results.length) return 0
  return Math.round((results.reduce((sum, r) => sum + finalScore(r), 0) / (results.length * 5)) * 100)
}

export function ReadinessChip({ k, score }: { k: Readiness; score?: number }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-label-sm ${CHIP[k].cls}`}>
      <Icon name={CHIP[k].icon} size={14} />
      {READINESS_LABEL[k]}
      {score !== undefined && <span className="tabular-nums">· {score}/5</span>}
    </span>
  )
}

/** One row per part: name, readiness chip, feedback / what to revise. */
export function ReadinessList({ results, detailed = false, tinted = false }: { results: PartResult[]; detailed?: boolean; tinted?: boolean }) {
  const rowBg = tinted ? 'bg-surface-container-low dark:bg-surface-container' : 'soch-card border border-outline-variant/40 bg-surface-container-lowest dark:bg-surface-container-low'
  return (
    <ul className="flex flex-col gap-2">
      {results.map((r, i) => {
        const k = readinessOf(finalScore(r))
        return (
          <li key={r.part.id} className={`flex flex-col gap-1 rounded-xl p-4 ${rowBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-title-md">
                {detailed ? '' : `${i + 1}. `}
                {r.part.name}
              </h3>
              <ReadinessChip k={k} score={detailed ? finalScore(r) : undefined} />
            </div>
            <p className="text-body-md text-on-surface-variant">
              {k !== 'can' && r.revise ? `Revise: ${r.revise}` : (r.followUp?.feedback ?? r.first.feedback)}
            </p>
            {detailed && k !== 'can' && r.revise && (
              <p className="text-body-md text-on-surface-variant">{r.followUp?.feedback ?? r.first.feedback}</p>
            )}
            {detailed && (
              <details className="text-body-md">
                <summary className="cursor-pointer text-label-sm text-primary">Questions and your answers</summary>
                <div className="mt-2 flex flex-col gap-2">
                  {[r.first, ...(r.followUp ? [r.followUp] : [])].map((a, j) => (
                    <div key={j} className="rounded-lg bg-surface-container-low p-3 dark:bg-surface-container">
                      <p className="text-label-lg">
                        {j === 1 ? 'Follow-up: ' : 'Q: '}
                        {a.question} <span className="text-on-surface-variant">({a.score}/5)</span>
                      </p>
                      <p className="mt-1 text-on-surface-variant">You: {a.answer}</p>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </li>
        )
      })}
    </ul>
  )
}

interface VivaReadinessMapProps {
  project: string
  results: PartResult[]
  onPracticeAgain: () => void
  onNewDocument: () => void
}

const ORDER: Readiness[] = ['can', 'shaky', 'cant']

export default function VivaReadinessMap({ project, results, onPracticeAgain, onNewDocument }: VivaReadinessMapProps) {
  const count = (k: Readiness) => results.filter((r) => readinessOf(finalScore(r)) === k).length
  // Weakest first: that's what to revise.
  const sorted = [...results].sort((a, b) => finalScore(a) - finalScore(b))

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-xl soch-card border border-outline-variant/40 bg-surface-container-lowest p-card lg:p-card-lg dark:bg-surface-container-low">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-headline-md">Viva readiness</h2>
            <p className="text-body-md text-on-surface-variant">
              {project} · {results.length} parts
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-primary-container px-4 py-1 font-display text-headline-md text-on-primary-container tabular-nums">
            {readinessPercent(results)}%
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {ORDER.map((k) => (
            <div key={k} className={`rounded-lg px-2 py-3 ${CHIP[k].cls}`}>
              <div className="font-display text-headline-md tabular-nums">{count(k)}</div>
              <div className="text-label-sm">{READINESS_LABEL[k]}</div>
            </div>
          ))}
        </div>
      </div>

      <ReadinessList results={sorted} detailed />

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onPracticeAgain} className={btn.primary}>
          <Icon name="replay" size={18} />
          Practice again
        </button>
        <button type="button" onClick={onNewDocument} className={btn.outline}>
          New document
        </button>
      </div>
    </section>
  )
}
