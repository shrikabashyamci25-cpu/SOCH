import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { extractNotes, saveLecture } from '../features/lecture.ts'
import FileUploadButton from './FileUploadButton.tsx'
import type { LoadedFile } from './FileUploadButton.tsx'
import { Icon, Spinner, btn } from './ui.tsx'

const MIN_WORDS = 30

type Status =
  | { kind: 'idle' }
  | { kind: 'working'; name: string }
  | { kind: 'done'; added: string[]; offline: boolean }
  | { kind: 'error'; text: string }

interface NotesToConceptsProps {
  /** Called after the notes were saved and their concepts added to the Mastery Map. */
  onAdded?: () => void
  /** One-line layout (inside an existing card) instead of its own card. */
  compact?: boolean
  className?: string
}

/**
 * "Upload your notes": reads class notes (.pdf / .md / .txt), turns them into concepts, short notes and practice
 * questions (same as Lecture Capture), and saves them — so the Mastery Map, Scheduler and Commute Mode have
 * something to revise even without a recorded lecture.
 */
export default function NotesToConcepts({ onAdded, compact = false, className = '' }: NotesToConceptsProps) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const abortRef = useRef<AbortController | null>(null)
  useEffect(() => () => abortRef.current?.abort(), [])

  const add = async (files: LoadedFile[]) => {
    const ac = new AbortController()
    abortRef.current?.abort()
    abortRef.current = ac
    const added: string[] = []
    let offline = false
    const skipped: string[] = []
    for (const f of files) {
      if (f.text.trim().split(/\s+/).length < MIN_WORDS) {
        skipped.push(f.name)
        continue
      }
      const title = f.name.replace(/\.[^.]+$/, '')
      setStatus({ kind: 'working', name: f.name })
      try {
        const notes = await extractNotes(title, f.text, ac.signal)
        saveLecture({ title, transcript: f.text, durationSec: 0, notes, source: 'text' })
        offline ||= notes.via === 'offline'
        added.push(...notes.concepts)
      } catch {
        if (ac.signal.aborted) return
        skipped.push(f.name)
      }
    }
    if (!added.length) {
      setStatus({
        kind: 'error',
        text: skipped.length ? `Not enough text in ${skipped.join(', ')} (at least ${MIN_WORDS} words needed).` : 'No concepts found in those notes.',
      })
      return
    }
    setStatus({ kind: 'done', added, offline })
    onAdded?.()
  }

  const busy = status.kind === 'working'
  return (
    <div className={`flex flex-col gap-2 ${compact ? '' : 'rounded-xl border border-dashed border-outline-variant p-4'} ${className}`}>
      {!compact && (
        <div className="flex items-start gap-2">
          <Icon name="menu_book" size={20} className="mt-0.5 shrink-0 text-primary" />
          <p className="text-body-md text-on-surface-variant">
            <span className="font-medium text-on-surface">No lecture recording?</span> Upload your class notes. SOCH pulls out the key
            concepts and practice questions.
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <FileUploadButton label="Upload notes" multiple onLoaded={(f) => void add(f)} disabled={busy} className={btn.tonal} />
        <span className="text-label-sm font-normal text-on-surface-variant">.pdf (text, not scans), .md or .txt</span>
      </div>
      {busy && (
        <p role="status" className="inline-flex items-center gap-2 text-body-md text-on-surface-variant">
          <Spinner size={16} className="text-primary" /> Reading {status.name} and finding the key concepts…
        </p>
      )}
      {status.kind === 'done' && (
        <p role="status" className="flex items-start gap-1 text-body-md text-success">
          <Icon name="check_circle" size={18} className="mt-0.5 shrink-0" />
          <span>
            Added {status.added.length} concept{status.added.length === 1 ? '' : 's'}: {status.added.join(', ')}.{' '}
            {status.offline && 'The AI was not reachable, so these are quick offline picks. '}
            <Link to="/lectures" className="text-primary underline underline-offset-2">
              See the notes and questions
            </Link>
          </span>
        </p>
      )}
      {status.kind === 'error' && (
        <p role="alert" className="flex items-start gap-1 text-body-md text-error">
          <Icon name="error" size={18} className="mt-0.5 shrink-0" />
          {status.text}
        </p>
      )}
    </div>
  )
}
