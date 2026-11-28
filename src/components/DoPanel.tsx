import type { Work } from '../features/useCoreLoop.ts'
import CodeBox from './CodeBox.tsx'

interface DoPanelProps {
  work: Work
  /** True while the Do step is the active phase (buttons shown). */
  active: boolean
  onReveal: () => void
  onContinue: () => void
}

const TITLES = { learn: '🧠 Learn: build it yourself', copilot: '🤝 Co-pilot: your turn', fast: '⚡ Fast: full answer' }

export default function DoPanel({ work, active, onReveal, onContinue }: DoPanelProps) {
  const { solution, accepted, solved, checking, revealed } = work
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{TITLES[solution.style]}</h2>
        {solved && !revealed && solution.style !== 'fast' && (
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">Solved ✓</span>
        )}
      </div>

      {solution.style === 'fast' && (
        <div className="mt-3 space-y-3">
          <CodeBox code={solution.answer} title="Full answer" />
          <ol className="list-decimal space-y-1 pl-5 text-slate-700">
            {solution.recap.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </div>
      )}

      {solution.style === 'copilot' && (
        <div className="mt-3 space-y-3">
          {!solved && <p className="text-slate-700">{solution.prompt}</p>}
          <CodeBox code={solution.solution} title="Solution" fill={solved ? solution.blank : undefined} />
        </div>
      )}

      {solution.style === 'learn' && (
        <div className="mt-3 space-y-3">
          {!solved && <p className="text-slate-700">{solution.prompt}</p>}
          {accepted.length > 0 && (
            <div>
              <div className="mb-1 text-xs font-medium text-slate-500">What you said so far</div>
              <ol className="space-y-1 rounded-xl bg-slate-50 p-3 font-mono text-sm">
                {accepted.map((line, i) => (
                  <li key={i}>
                    <span className="mr-2 text-slate-400">{i + 1}</span>
                    {line} <span className="text-emerald-600">✓</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {solved && <CodeBox code={solution.reference} title="Full solution" />}
        </div>
      )}

      {checking && <p className="mt-3 animate-pulse text-sm text-slate-500">Checking your answer…</p>}

      {active && (
        <div className="mt-4 flex flex-wrap gap-2">
          {!solved && (
            <button
              type="button"
              onClick={onReveal}
              disabled={checking}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Show me the answer
            </button>
          )}
          {solved && (
            <button
              type="button"
              onClick={onContinue}
              className="ml-auto rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Explain it back →
            </button>
          )}
        </div>
      )}
    </section>
  )
}
