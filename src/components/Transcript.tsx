import { useEffect, useRef, useState } from 'react'
import type { CorrectionResult } from '../voice/termCorrection.ts'
import CorrectedText from './CorrectedText.tsx'

interface TranscriptProps {
  listening: boolean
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
  if (!listening) return null
  return (
    <div className="min-h-16 rounded-2xl border border-rose-200 bg-white p-4 text-lg" aria-live="polite">
      {interim ? <span>{interim}</span> : <span className="text-slate-400">Listening…</span>}
      <span className="ml-1 inline-block h-5 w-0.5 translate-y-1 animate-pulse bg-rose-500" aria-hidden />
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
      <div className="rounded-2xl border border-indigo-200 bg-white p-4">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
          autoFocus
          rows={2}
          className="w-full resize-none rounded-lg border border-slate-200 p-2 text-lg focus:border-indigo-400 focus:outline-none"
        />
        <div className="mt-2 flex justify-end gap-2">
          <button type="button" onClick={onDiscard} className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!draft.trim()}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            Send
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-indigo-200 bg-white">
      <div className="p-4">
        <p className="text-lg">
          <CorrectedText tokens={result.tokens} />
        </p>
        {result.corrections.length > 0 && (
          <p className="mt-2 text-xs text-slate-500">
            Fixed:{' '}
            {result.corrections.map((c, i) => (
              <span key={i}>
                {i > 0 && ', '}“{c.from}” → <span className="font-medium text-indigo-700">{c.to}</span>
              </span>
            ))}
          </p>
        )}
        <div className="mt-3 flex items-center justify-between text-sm">
          <span className="text-slate-500">Sending in {Math.round(editWindowMs / 1000)}s…</span>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-lg border border-indigo-200 px-3 py-1 font-medium text-indigo-700 hover:bg-indigo-50"
          >
            Edit
          </button>
        </div>
      </div>
      <div
        className="soch-shrink h-1 bg-indigo-500"
        style={{ animationDuration: `${editWindowMs}ms` }}
        aria-hidden
      />
    </div>
  )
}
