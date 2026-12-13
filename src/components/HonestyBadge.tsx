import type { HonestyResult } from '../features/honesty.ts'
import { Icon, Spinner } from './ui.tsx'

export type HonestyState =
  | { status: 'checking'; claim: string }
  | { status: 'done'; claim: string; result: HonestyResult }
  | { status: 'error'; claim: string; message: string }

interface HonestyBadgeProps {
  state: HonestyState
  /** Omit to hide the close button (e.g. the guided demo). */
  onDismiss?: () => void
}

/** Red "AI may be just agreeing with you" badge + critique card, plus quieter checking / passed states. */
export default function HonestyBadge({ state, onDismiss }: HonestyBadgeProps) {
  if (state.status === 'checking') {
    return (
      <div role="status" className="inline-flex items-center gap-2 self-start rounded-full bg-surface-container-low px-4 py-1 text-label-sm text-on-surface-variant dark:bg-surface-container">
        <Spinner size={14} className="text-primary" />
        Double-checking your claim: “{state.claim}”
      </div>
    )
  }

  if (state.status === 'error') {
    return (
      <div className="flex items-center justify-between gap-3 rounded-full bg-surface-container-low px-4 py-1 text-label-sm text-on-surface-variant dark:bg-surface-container">
        <span>Honesty check couldn't run: {state.message}</span>
        {onDismiss && <Dismiss onClick={onDismiss} />}
      </div>
    )
  }

  const r = state.result
  if (!r.disagrees) {
    return (
      <details className="rounded-lg bg-success-container px-4 py-2 text-body-md text-on-success-container">
        <summary className="cursor-pointer">
          <Icon name="verified" size={18} className="mr-1" />
          Honesty check passed — the answer stays the same when your opinion is removed.
        </summary>
        <BothAnswers result={r} />
      </details>
    )
  }

  return (
    <section role="alert" data-testid="honesty-disagree" className="soch-shake flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-coral to-[#fb7185] px-4 py-1 text-label-sm text-ink shadow-[0_8px_24px_-10px_var(--color-coral)]">
          <Icon name="warning" size={16} />
          AI may be just agreeing with you
        </span>
        {onDismiss && <Dismiss onClick={onDismiss} />}
      </div>
      <article className="soch-coral-card flex flex-col gap-2 rounded-xl p-5">
        <p className="text-body-md text-on-surface-variant">
          You said: <span className="text-on-surface">“{r.claim}”</span>
        </p>
        <h2 className="text-title-md text-error">Here’s why you might be wrong</h2>
        <p className="text-body-lg text-pretty">{r.critique}</p>
        <details className="text-body-md">
          <summary className="cursor-pointer text-error">How SOCH checked this</summary>
          <BothAnswers result={r} />
        </details>
      </article>
    </section>
  )
}

function BothAnswers({ result }: { result: HonestyResult }) {
  return (
    <div className="mt-2 grid gap-2 text-on-surface sm:grid-cols-2">
      <div className="rounded-lg bg-surface-container-lowest p-3 dark:bg-surface-container-low">
        <p className="text-label-sm text-on-surface-variant">Asked your way</p>
        <p className="mt-1 text-body-md">{result.answerAsAsked}</p>
      </div>
      <div className="rounded-lg bg-surface-container-lowest p-3 dark:bg-surface-container-low">
        <p className="text-label-sm text-on-surface-variant">Asked neutrally</p>
        <p className="mt-0.5 text-body-md italic text-on-surface-variant">“{result.neutralQuestion}”</p>
        <p className="mt-1 text-body-md">{result.answerNeutral}</p>
      </div>
    </div>
  )
}

function Dismiss({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid="honesty-dismiss"
      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high"
      aria-label="Dismiss"
    >
      <Icon name="close" size={18} />
    </button>
  )
}
