import { useEffect, useRef, useState } from 'react'
import type { CorrectionResult } from '../voice/termCorrection.ts'
import CorrectedText from './CorrectedText.tsx'
import { Spinner, btn } from './ui.tsx'

interface TranscriptProps {
  listening: boolean
  /** Gemini is turning the recording into the exact transcript (≤ 6 s). */
  transcribing?: boolean
  /** Live (interim + final-so-far) text while listening. */
  interim: string
  /** Finished transcript waiting in the edit window. */
  pending: CorrectionResult | null
  /** Changes for every new pending transcript; restarts the edit window. */
  pendingId: number
  onSend: (text: string) => void
  onDiscard: () => void
  editWindowMs?: number
}

export default function Transcript({
  listening,
  transcribing = false,
  interim,
  pending,
  pendingId,
  onSend,
  onDiscard,
  editWindowMs = 3000,
}: TranscriptProps) {
  if (pending) {
    return (
      <PendingTranscript
        key={pendingId}
        result={pending}
        onSend={onSend}
        onDiscard={onDiscard}
        editWindowMs={editWindowMs}
      />
    )
  }
  if (transcribing) {
    return (
      <div role="status" className="flex w-full items-center gap-2 rounded-xl bg-surface-container-low px-4 py-2 text-body-md text-on-surface-variant dark:bg-surface-container">
        <Spinner size={16} className="text-primary" />
        Getting your exact words…
      </div>
    )
  }
  if (!listening) return null
  return (
    <div className="w-full rounded-xl bg-surface-container-low px-4 py-2 text-body-md dark:bg-surface-container" aria-live="polite">
      {interim ? <span>“{interim}”</span> : <span className="text-on-surface-variant">Listening…</span>}
      <span className="ml-1 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-primary" aria-hidden />
    </div>
  )
}

interface PendingProps {
  result: CorrectionResult
  onSend: (text: string) => void
  onDiscard: () => void
  editWindowMs: number
}

function PendingTranscript({ result, onSend, onDiscard, editWindowMs }: PendingProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(result.text)
  const sendRef = useRef(onSend)
  useEffect(() => {
    sendRef.current = onSend
  })

  // Auto-send after the edit window unless the student taps Edit.
  useEffect(() => {
    if (editing) return
    const t = window.setTimeout(() => sendRef.current(result.text), editWindowMs)
    return () => window.clearTimeout(t)
  }, [editing, result.text, editWindowMs])

  if (editing) {
    const submit = () => {
      const text = draft.trim()
      if (text) onSend(text)
    }
    return (
      <div className="w-full rounded-xl bg-surface-container-low p-3 dark:bg-surface-container">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            } else if (e.key === 'Escape') {
              onDiscard()
            }
          }}
          autoFocus
          rows={2}
          aria-label="Edit your question, then press Enter to send. Escape cancels."
          className="w-full resize-none rounded-lg border border-outline-variant bg-surface-container-lowest p-2 text-body-lg focus:border-primary focus:outline-none dark:bg-surface-container-low"
        />
        <div className="mt-2 flex justify-end gap-2">
          <button type="button" onClick={onDiscard} className={btn.text}>
            Cancel
          </button>
          <button type="button" onClick={submit} disabled={!draft.trim()} className={btn.primary}>
            Send
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full overflow-hidden rounded-xl bg-surface-container-low dark:bg-surface-container">
      <div className="flex items-center justify-between gap-2 px-4 py-2">
        <div className="min-w-0">
          <p className="text-body-md">
            “<CorrectedText tokens={result.tokens} />”
          </p>
          {result.corrections.length > 0 && (
            <p className="mt-1 text-label-sm text-on-surface-variant">
              Fixed:{' '}
              {result.corrections.map((c, i) => (
                <span key={i}>
                  {i > 0 && ', '}“{c.from}” → <span className="text-primary">{c.to}</span>
                </span>
              ))}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="min-h-9 shrink-0 rounded-full bg-primary-container px-4 text-label-sm text-on-primary-container"
          aria-label={`Edit before sending (sends in ${Math.round(editWindowMs / 1000)} seconds)`}
        >
          Edit · {Math.round(editWindowMs / 1000)}s
        </button>
      </div>
      <div className="soch-shrink h-1 bg-primary" style={{ animationDuration: `${editWindowMs}ms` }} aria-hidden />
    </div>
  )
}
