import type { HonestyResult } from '../features/honesty.ts'

export type HonestyState =
  | { status: 'checking'; claim: string }
  | { status: 'done'; claim: string; result: HonestyResult }
  | { status: 'error'; claim: string; message: string }

interface HonestyBadgeProps {
  state: HonestyState
  onDismiss: () => void
}

/** Red "AI may be just agreeing with you" badge, plus quieter checking / passed states. */
export default function HonestyBadge({ state, onDismiss }: HonestyBadgeProps) {
  if (state.status === 'checking') {
    return (
      <div className="inline-flex animate-pulse items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-600">
        🔎 Double-checking your claim: “{state.claim}”
      </div>
    )
  }

  if (state.status === 'error') {
    return (
      <div className="flex items-center justify-between gap-3 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500">
        <span>Honesty check couldn't run: {state.message}</span>
        <Dismiss onClick={onDismiss} />
      </div>
    )
  }

  const r = state.result
  if (!r.disagrees) {
    return (
      <details className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
        <summary className="cursor-pointer">
          ✓ Honesty check passed — the answer stays the same when your opinion is removed.
        </summary>
        <BothAnswers result={r} />
      </details>
    )
  }

  return (
    <section role="alert" className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-sm font-semibold text-white">
          ⚠ AI may be just agreeing with you
        </span>
        <Dismiss onClick={onDismiss} />
      </div>
      <p className="mt-3 text-sm text-rose-900">
        You said: <span className="font-medium">“{r.claim}”</span>
      </p>
      <p className="mt-2 font-medium text-rose-950">Careful, here's why you might be wrong:</p>
      <p className="mt-1 text-slate-800">{r.critique}</p>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-rose-800">How SOCH checked this</summary>
        <BothAnswers result={r} />
      </details>
    </section>
  )
}

function BothAnswers({ result }: { result: HonestyResult }) {
  return (
    <div className="mt-2 grid gap-2 sm:grid-cols-2">
      <div className="rounded-lg bg-white p-3 ring-1 ring-slate-200">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Asked your way</p>
        <p className="mt-1 text-slate-700">{result.answerAsAsked}</p>
      </div>
      <div className="rounded-lg bg-white p-3 ring-1 ring-slate-200">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Asked neutrally</p>
        <p className="mt-0.5 text-xs italic text-slate-500">“{result.neutralQuestion}”</p>
        <p className="mt-1 text-slate-700">{result.answerNeutral}</p>
      </div>
    </div>
  )
}

function Dismiss({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded px-1.5 text-slate-500 hover:bg-white/70" aria-label="Dismiss">
      ✕
    </button>
  )
}
