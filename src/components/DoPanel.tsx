import type { Work } from '../features/useCoreLoop.ts'
import CodeBox from './CodeBox.tsx'
import { Icon, btn } from './ui.tsx'

interface DoPanelProps {
  work: Work
  /** True while the Do step is the active phase (buttons shown). */
  active: boolean
  onReveal: () => void
  onContinue: () => void
}

const TITLES = {
  learn: { icon: 'psychology', label: 'Learn: build it yourself' },
  copilot: { icon: 'handshake', label: 'Co-pilot: your turn' },
  fast: { icon: 'bolt', label: 'Fast: full answer' },
}

export default function DoPanel({ work, active, onReveal, onContinue }: DoPanelProps) {
  const { solution, accepted, solved, checking, revealed } = work
  const t = TITLES[solution.style]
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-5 dark:bg-surface-container-low">
      <div className="flex items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-title-lg">
          <Icon name={t.icon} className="text-primary" />
          {t.label}
        </h2>
        {solved && !revealed && solution.style !== 'fast' && (
          <span className="inline-flex items-center gap-1 rounded-full bg-success-container px-2 py-0.5 text-label-sm text-on-success-container">
            <Icon name="check_circle" size={14} />
            Solved
          </span>
        )}
      </div>

      {solution.style === 'fast' && (
        <>
          <CodeBox code={solution.answer} title="Full answer" />
          <ol className="list-decimal space-y-1 pl-5 text-body-md text-on-surface-variant">
            {solution.recap.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        </>
      )}

      {solution.style === 'copilot' && (
        <>
          {!solved && <p className="text-body-lg">{solution.prompt}</p>}
          <CodeBox code={solution.solution} title="Solution" fill={solved ? solution.blank : undefined} />
        </>
      )}

      {solution.style === 'learn' && (
        <>
          {!solved && <p className="text-body-lg">{solution.prompt}</p>}
          {accepted.length > 0 && (
            <div>
              <div className="mb-1 text-label-sm text-on-surface-variant">What you said so far</div>
              <ol className="space-y-1 rounded-lg bg-surface-container-low p-3 font-code text-code-sm dark:bg-surface-container">
                {accepted.map((line, i) => (
                  <li key={i}>
                    <span className="mr-2 text-on-surface-variant">{i + 1}</span>
                    {line} <span className="text-success">✓</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {solved && <CodeBox code={solution.reference} title="Full solution" />}
        </>
      )}

      {checking && <p className="animate-pulse text-body-md text-on-surface-variant">Checking your answer…</p>}

      {active && (
        <div className="flex flex-wrap gap-2 pt-1">
          {!solved && (
            <button type="button" onClick={onReveal} disabled={checking} className={btn.outline}>
              Show me the answer
            </button>
          )}
          {solved && (
            <button type="button" onClick={onContinue} className={`${btn.primary} ml-auto`}>
              Explain it back
              <Icon name="arrow_forward" size={18} />
            </button>
          )}
        </div>
      )}
    </section>
  )
}
