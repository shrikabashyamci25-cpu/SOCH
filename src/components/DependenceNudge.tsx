import { Link } from 'react-router-dom'
import type { NudgeCheck } from '../features/dependence.ts'

interface DependenceNudgeProps {
  check: NudgeCheck
  text: string
  speaking: boolean
  onSpeak: () => void
  onDismiss: () => void
}

/** Banner shown when Fast usage rises while explain-back scores fall. */
export default function DependenceNudge({ check, text, speaking, onSpeak, onDismiss }: DependenceNudgeProps) {
  return (
    <section role="alert" className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold text-amber-950">🧭 {text}</p>
        <button type="button" onClick={onDismiss} className="rounded px-1.5 text-slate-500 hover:bg-white/70" aria-label="Dismiss">
          ✕
        </button>
      </div>
      <p className="mt-2 text-sm text-amber-900">
        Last 3 sessions: Fast {check.previousFastPct}% → {check.recentFastPct}%, average score{' '}
        {check.previousAvg.toFixed(1)} → {check.recentAvg.toFixed(1)}. Getting the answer fast isn't the same as being able to
        explain it.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          to="/session/code"
          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
        >
          Try Learn mode (Code)
        </Link>
        <Link
          to="/session/subject"
          className="rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50"
        >
          Try Learn mode (Subject)
        </Link>
        <button
          type="button"
          onClick={onSpeak}
          className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-sm text-amber-900 hover:bg-amber-100"
        >
          {speaking ? '■ Stop' : '🔊 Hear it'}
        </button>
      </div>
    </section>
  )
}
