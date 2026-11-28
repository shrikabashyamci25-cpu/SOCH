import { Link } from 'react-router-dom'
import type { NudgeCheck } from '../features/dependence.ts'
import { Icon } from './ui.tsx'

interface DependenceNudgeProps {
  check: NudgeCheck
  text: string
  speaking: boolean
  onSpeak: () => void
  onDismiss: () => void
}

/** Gentle banner shown when Fast usage rises while explain-back scores fall. */
export default function DependenceNudge({ check, text, speaking, onSpeak, onDismiss }: DependenceNudgeProps) {
  return (
    <section
      role="alert"
      className="flex flex-col gap-3 rounded-xl bg-secondary-container p-4 text-on-secondary-container lg:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Icon name="lightbulb" size={22} className="mt-0.5" />
          <div>
            <h2 className="text-title-md">{text}</h2>
            <p className="mt-1 text-body-md">
              Last 3 sessions: Fast {check.previousFastPct}% → {check.recentFastPct}%, average score {check.previousAvg.toFixed(1)} →{' '}
              {check.recentAvg.toFixed(1)}. Explaining it back in your own words helps it stick for exams and vivas.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="-mt-2 -mr-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full hover:bg-on-secondary-container/10"
          aria-label="Dismiss"
        >
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="flex flex-wrap gap-2 pl-0 lg:pl-9">
        <Link to="/session/code" className="inline-flex min-h-11 items-center rounded-full bg-secondary px-5 text-label-sm text-on-secondary">
          Switch to Learn (Code)
        </Link>
        <Link
          to="/session/subject"
          className="inline-flex min-h-11 items-center rounded-full border border-on-secondary-container/30 px-5 text-label-sm hover:bg-on-secondary-container/10"
        >
          Learn (Subject)
        </Link>
        <button
          type="button"
          onClick={onSpeak}
          className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-label-sm hover:bg-on-secondary-container/10"
        >
          <Icon name={speaking ? 'stop' : 'volume_up'} size={18} />
          {speaking ? 'Stop' : 'Hear it'}
        </button>
      </div>
    </section>
  )
}
