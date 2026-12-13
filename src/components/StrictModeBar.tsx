/* On-screen indicator while Strict mode is on: the rules, help used so far (and its cost) and the answer clock. */
import { useEffect, useState } from 'react'
import { STRICT_COST, strictPenalty, tallyText } from '../features/strictMode.ts'
import type { StrictTally, TimedAnswer } from '../features/strictMode.ts'
import { Icon } from './ui.tsx'

interface StrictTimerInfo {
  what: TimedAnswer
  endsAt: number
  seconds: number
}

const WHAT: Record<TimedAnswer, string> = {
  approach: 'Explain your approach',
  do: 'Your answer',
  explain: 'Explain it back',
}

function Countdown({ timer }: { timer: StrictTimerInfo }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [])
  const left = Math.max(0, Math.ceil((timer.endsAt - now) / 1000))
  const pct = Math.max(0, Math.min(100, (left / timer.seconds) * 100))
  const low = left <= 10
  return (
    <div className="flex flex-col gap-1" role="timer" aria-label={`${WHAT[timer.what]}: ${left} seconds left`}>
      <div className="flex items-center justify-between gap-2 text-label-sm">
        <span className="inline-flex items-center gap-1">
          <Icon name="hourglass_top" size={16} />
          {WHAT[timer.what]}
        </span>
        <span className={`tabular-nums ${low ? 'text-error' : ''}`} aria-hidden>
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-container-high" aria-hidden>
        <div className={`h-full rounded-full transition-[width] duration-200 ${low ? 'bg-error' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export default function StrictModeBar({ tally, timer }: { tally: StrictTally; timer: StrictTimerInfo | null }) {
  const penalty = strictPenalty(tally)
  return (
    <div role="status" className="flex flex-col gap-3 rounded-xl border border-error/40 bg-error-container/40 p-4 text-on-surface">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-title-md text-on-error-container">
          <Icon name="lock" size={18} fill />
          Strict mode on
        </span>
        <span className="text-label-sm text-on-surface-variant">
          {tallyText(tally)}
          {penalty > 0 ? ` · −${penalty} from your score` : ''}
        </span>
      </div>
      <p className="text-body-md text-on-surface-variant">
        No Fast mode · explain your approach out loud before any code · each hint −{STRICT_COST.hint}, full solution −{STRICT_COST.reveal}, timeout −
        {STRICT_COST.timeout} · answers are timed.
      </p>
      {timer && <Countdown key={timer.endsAt} timer={timer} />}
    </div>
  )
}
