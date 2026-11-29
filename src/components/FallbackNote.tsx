import { clearFallbackNote, useFallbackNote } from '../llm/fallback.ts'
import { Icon } from './ui.tsx'

/** Visible note while the last AI call failed and that turn was answered from Demo mode. */
export default function FallbackNote() {
  const note = useFallbackNote()
  if (!note) return null
  return (
    <div role="status" className="flex items-start justify-between gap-2 rounded-xl bg-warning-container py-2 pr-1 pl-4 text-on-warning-container">
      <p className="flex min-w-0 items-start gap-2 py-1 text-body-md">
        <Icon name="warning" size={18} className="mt-0.5" />
        <span>
          <span className="text-label-lg">Demo answer.</span> {note.from} failed ({note.reason}) — the next step will try {note.from}{' '}
          again.
        </span>
      </p>
      <button type="button" onClick={clearFallbackNote} aria-label="Dismiss note" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full hover:bg-on-warning-container/10">
        <Icon name="close" size={18} />
      </button>
    </div>
  )
}
