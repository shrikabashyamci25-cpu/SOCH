import { READINESS_LABEL, finalScore, readinessOf } from '../features/viva.ts'
import type { PartResult, Readiness } from '../features/viva.ts'

interface VivaReadinessMapProps {
  project: string
  results: PartResult[]
  onPracticeAgain: () => void
  onNewDocument: () => void
}

const STYLE: Record<Readiness, { card: string; chip: string; icon: string }> = {
  can: { card: 'border-emerald-200 bg-emerald-50', chip: 'bg-emerald-600 text-white', icon: '✓' },
  shaky: { card: 'border-amber-200 bg-amber-50', chip: 'bg-amber-500 text-white', icon: '~' },
  cant: { card: 'border-rose-200 bg-rose-50', chip: 'bg-rose-600 text-white', icon: '✕' },
}

const ORDER: Readiness[] = ['cant', 'shaky', 'can']

export default function VivaReadinessMap({ project, results, onPracticeAgain, onNewDocument }: VivaReadinessMapProps) {
  const count = (k: Readiness) => results.filter((r) => readinessOf(finalScore(r)) === k).length
  // Weakest first: that's what to revise.
  const sorted = [...results].sort((a, b) => finalScore(a) - finalScore(b))

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Viva readiness map</p>
        <h2 className="mt-1 text-xl font-semibold">{project}</h2>
        <div className="mt-4 grid grid-cols-3 gap-3 text-center">
          {(['can', 'shaky', 'cant'] as Readiness[]).map((k) => (
            <div key={k} className={`rounded-xl border p-3 ${STYLE[k].card}`}>
              <div className="text-3xl font-bold tabular-nums">{count(k)}</div>
              <div className="text-xs font-medium text-slate-700">{READINESS_LABEL[k]}</div>
            </div>
          ))}
        </div>
        {/* Bar: one segment per part, coloured by readiness */}
        <div className="mt-4 flex h-2.5 overflow-hidden rounded-full" aria-hidden>
          {ORDER.flatMap((k) =>
            results
              .filter((r) => readinessOf(finalScore(r)) === k)
              .map((r) => (
                <span
                  key={r.part.id}
                  className={`flex-1 ${k === 'can' ? 'bg-emerald-500' : k === 'shaky' ? 'bg-amber-400' : 'bg-rose-500'} border-r border-white last:border-0`}
                />
              )),
          )}
        </div>
      </div>

      <ul className="space-y-3">
        {sorted.map((r) => {
          const k = readinessOf(finalScore(r))
          return (
            <li key={r.part.id} className={`rounded-2xl border p-4 ${STYLE[k].card}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">{r.part.name}</h3>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STYLE[k].chip}`}>
                  {STYLE[k].icon} {READINESS_LABEL[k]} · {finalScore(r)}/5
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-700">{r.followUp?.feedback ?? r.first.feedback}</p>
              {k !== 'can' && r.revise && (
                <p className="mt-2 text-sm">
                  <span className="font-semibold text-slate-800">What to revise: </span>
                  <span className="text-slate-700">{r.revise}</span>
                </p>
              )}
              <details className="mt-2 text-xs text-slate-600">
                <summary className="cursor-pointer">Questions and your answers</summary>
                <div className="mt-2 space-y-2">
                  {[r.first, ...(r.followUp ? [r.followUp] : [])].map((a, i) => (
                    <div key={i} className="rounded-lg bg-white/70 p-2">
                      <p className="font-medium text-slate-800">
                        {i === 1 ? 'Follow-up: ' : 'Q: '}
                        {a.question} <span className="text-slate-500">({a.score}/5)</span>
                      </p>
                      <p className="mt-1">You: {a.answer}</p>
                    </div>
                  ))}
                </div>
              </details>
            </li>
          )
        })}
      </ul>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onPracticeAgain}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          Practice again
        </button>
        <button
          type="button"
          onClick={onNewDocument}
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          New document
        </button>
      </div>
    </section>
  )
}
