import { READINESS_LABEL, finalScore, readinessOf } from '../features/viva.ts'
import type { PartResult, Readiness } from '../features/viva.ts'
import type { CSSProperties } from 'react'
import Confetti from './Confetti.tsx'
import { Icon, btn } from './ui.tsx'

/** Accent per readiness level (glow tiles, pips). */
const GLOW: Record<Readiness, string> = { can: 'var(--color-mint)', shaky: 'var(--color-marigold)', cant: 'var(--color-coral)' }

/** Five score pips, filled up to the score in the readiness colour. */
function Pips({ score, k }: { score: number; k: Readiness }) {
  return (
    <span className="inline-flex items-center gap-1" role="img" aria-label={`${score} out of 5`} style={{ '--glow': GLOW[k] } as CSSProperties}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={`h-2 w-2 rounded-full ${n <= score ? 'soch-glow-dot' : 'bg-surface-container-highest'}`} />
      ))}
    </span>
  )
}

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
          <li key={r.part.id} className={`soch-pop flex flex-col gap-1 rounded-xl p-4 ${rowBg}`} style={{ '--i': i } as CSSProperties}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-title-md">
                {detailed ? '' : `${i + 1}. `}
                {r.part.name}
              </h3>
              <span className="flex items-center gap-3">
                {detailed && <Pips score={finalScore(r)} k={k} />}
                <ReadinessChip k={k} />
              </span>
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

  const pct = readinessPercent(results)
  const allReady = results.length > 0 && count('can') === results.length

  return (
    <section className="flex flex-col gap-4" data-testid="viva-readiness">
      <div
        className={`soch-pop relative flex flex-col gap-5 overflow-hidden rounded-xl soch-card border bg-surface-container-lowest p-card lg:p-card-lg dark:bg-surface-container-low ${
          allReady ? 'soch-glow-pulse border-marigold/60' : 'border-outline-variant/40'
        }`}
      >
        {allReady && <Confetti />}
        {allReady && (
          <p className="flex items-center gap-2 self-start rounded-full bg-gradient-to-r from-marigold to-[#ffc35c] px-4 py-1 text-label-lg text-ink" data-testid="viva-ready-banner">
            <Icon name="celebration" size={18} />
            Viva ready!
          </p>
        )}
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-headline-md">Viva readiness</h2>
            <p className="text-body-md text-on-surface-variant">
              {project} · {results.length} parts
            </p>
          </div>
          {/* Conic dial */}
          <span
            role="img"
            aria-label={`${pct}% ready`}
            className="relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full"
            style={{
              background: `conic-gradient(var(--color-marigold) 0 ${pct * 0.6}%, var(--color-violet) ${pct}%, var(--color-surface-container-highest) ${pct}% 100%)`,
              boxShadow: '0 0 28px -8px color-mix(in srgb, var(--color-marigold) 70%, transparent)',
            }}
          >
            <span className="flex h-[62px] w-[62px] items-center justify-center rounded-full bg-surface-container-lowest font-display text-title-lg tabular-nums dark:bg-surface-container-low">
              {pct}%
            </span>
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {ORDER.map((k, i) => (
            <div
              key={k}
              className="soch-tile soch-pop rounded-lg px-2 py-3"
              style={{ '--glow': GLOW[k], '--i': i + 1 } as CSSProperties}
            >
              <div className="font-display text-headline-md tabular-nums" style={{ color: GLOW[k], textShadow: `0 0 18px ${GLOW[k]}` }}>
                {count(k)}
              </div>
              <div className="text-label-sm text-on-surface-variant">{READINESS_LABEL[k]}</div>
            </div>
          ))}
        </div>
      </div>

      <ReadinessList results={sorted} detailed />

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onPracticeAgain} data-testid="viva-practice-again" className={btn.primary}>
          <Icon name="replay" size={18} />
          Practice again
        </button>
        <button type="button" onClick={onNewDocument} data-testid="viva-new-document" className={btn.outline}>
          New document
        </button>
      </div>
    </section>
  )
}
