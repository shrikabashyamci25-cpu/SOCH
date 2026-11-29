import { useRef, useState } from 'react'
import { ACCEPTED_FILES, DocumentError, readDocument } from '../features/viva.ts'
import {
  MAX_TOTAL_CHARS,
  addMaterial,
  attachDoc,
  deleteStoredDoc,
  detachDoc,
  storedChars,
  toggleAttachment,
  useAttachments,
  useStoredDocs,
} from '../store/material.ts'
import type { AddResult } from '../store/material.ts'
import { Icon, Spinner, btn, input } from './ui.tsx'

interface MaterialPanelProps {
  /** Demo answers are scripted, so material can't change them. */
  isDemo: boolean
}

type Msg = { tone: 'error' | 'ok' | 'warn'; text: string }

function sizeLabel(chars: number): string {
  // ~3,000 characters per printed page
  const pages = Math.max(1, Math.round(chars / 3000))
  return `~${pages} page${pages === 1 ? '' : 's'}`
}

function spaceUsed(chars: number): string {
  const pct = (chars / MAX_TOTAL_CHARS) * 100
  return chars > 0 && pct < 1 ? '<1%' : `${Math.round(pct)}%`
}

function resultMsg(name: string, r: AddResult): Msg {
  if (!r.ok) return { tone: 'error', text: `${name}: ${r.error}` }
  if (!r.saved) return { tone: 'warn', text: `Attached ${name}, but your browser blocked saving it, so it won't appear in Recent files later.` }
  if (r.truncated) return { tone: 'warn', text: `Attached ${name}, but it was very long, so only the first part was kept.` }
  return { tone: 'ok', text: `Attached ${name}.` }
}

/**
 * Course material for THIS lesson (like attachments in a chat): upload / paste, or re-attach a recent file.
 * New lessons start with nothing attached. Shown inside MaterialFab's sheet.
 */
export default function MaterialPanel({ isDemo }: MaterialPanelProps) {
  const attached = useAttachments()
  const stored = useStoredDocs()
  const recent = stored.filter((d) => !attached.some((a) => a.id === d.id))
  const fileRef = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState<string | null>(null)
  const [msg, setMsg] = useState<Msg | null>(null)
  const [pasting, setPasting] = useState(false)
  const [pasteName, setPasteName] = useState('')
  const [pasteText, setPasteText] = useState('')

  const upload = async (files: FileList | null) => {
    if (!files?.length) return
    setMsg(null)
    const notes: Msg[] = []
    for (const file of Array.from(files)) {
      setReading(file.name)
      try {
        notes.push(resultMsg(file.name, addMaterial(file.name, await readDocument(file))))
      } catch (e) {
        notes.push({ tone: 'error', text: `${file.name}: ${e instanceof DocumentError ? e.message : "couldn't read that file."}` })
      }
    }
    setReading(null)
    if (fileRef.current) fileRef.current.value = ''
    const worst = notes.find((n) => n.tone === 'error') ?? notes.find((n) => n.tone === 'warn') ?? notes[0]
    setMsg(notes.length > 1 ? { tone: worst.tone, text: notes.map((n) => n.text).join(' ') } : worst)
  }

  const addPasted = () => {
    const r = addMaterial(pasteName || 'Pasted notes', pasteText)
    setMsg(resultMsg(pasteName || 'Pasted notes', r))
    if (r.ok) {
      setPasteText('')
      setPasteName('')
      setPasting(false)
    }
  }

  return (
      <div className="flex flex-col gap-3">
        <p className="text-body-md text-on-surface-variant">
          Attach lecture notes, textbook chapters or a lab manual to this lesson. SOCH picks the parts that match your doubt and
          teaches the way your material does. A new lesson starts with nothing attached.
        </p>

        {isDemo && (
          <p className="flex items-start gap-2 rounded-lg bg-secondary-container p-3 text-body-md text-on-secondary-container">
            <Icon name="info" size={18} className="mt-0.5" />
            Demo mode answers are scripted, so they won't follow your material. It works with live AI (Gemini).
          </p>
        )}

        {attached.length > 0 ? (
          <ul className="flex flex-col gap-1" aria-label="Attached to this lesson">
            {attached.map((d) => (
              <li key={d.id} className="flex items-center gap-2 rounded-lg bg-surface-container-low py-1 pr-1 pl-3 dark:bg-surface-container">
                <label className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={d.enabled}
                    onChange={(e) => toggleAttachment(d.id, e.target.checked)}
                    className="h-4 w-4 shrink-0 accent-primary"
                    aria-label={`Use ${d.name}`}
                  />
                  <span className="min-w-0 flex-1 truncate text-body-md" title={d.name}>
                    {d.name}
                  </span>
                  <span className="shrink-0 text-label-sm text-on-surface-variant">{sizeLabel(d.chars)}</span>
                </label>
                <button type="button" onClick={() => detachDoc(d.id)} aria-label={`Remove ${d.name} from this lesson`} className={btn.icon}>
                  <Icon name="close" size={18} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border border-dashed border-outline-variant p-3 text-body-md text-on-surface-variant">
            Nothing attached to this lesson yet.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={reading !== null} className={btn.outline}>
            {reading ? <Spinner size={16} className="text-primary" /> : <Icon name="upload_file" size={18} />}
            {reading ? 'Reading…' : 'Upload files'}
          </button>
          <button type="button" onClick={() => setPasting((v) => !v)} aria-expanded={pasting} className={btn.text}>
            <Icon name="note_add" size={18} />
            Paste notes
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept={ACCEPTED_FILES}
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => void upload(e.target.files)}
          />
        </div>
        <p className="-mt-1 text-label-sm font-normal text-on-surface-variant">
          .pdf (text, not scans), .md or .txt · saved in this browser · {spaceUsed(storedChars())} of space used
        </p>

        {reading && (
          <p role="status" className="text-body-md text-on-surface-variant">
            Reading {reading}…
          </p>
        )}

        {pasting && (
          <div className="flex flex-col gap-2">
            <label htmlFor="material-name" className="sr-only">
              Name for these notes
            </label>
            <input
              id="material-name"
              value={pasteName}
              onChange={(e) => setPasteName(e.target.value)}
              placeholder="Name, e.g. Unit 3 – Network theorems"
              className={input}
            />
            <label htmlFor="material-text" className="sr-only">
              Paste your notes
            </label>
            <textarea
              id="material-text"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={5}
              placeholder="Paste notes, a chapter, or your teacher's slides as text…"
              className={`${input} py-3`}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPasting(false)} className={btn.text}>
                Cancel
              </button>
              <button type="button" onClick={addPasted} disabled={pasteText.trim().length < 50} className={btn.primary}>
                Add notes
              </button>
            </div>
          </div>
        )}

        {msg && (
          <p
            role={msg.tone === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-1 text-body-md ${msg.tone === 'error' ? 'text-error' : msg.tone === 'warn' ? 'text-warning' : 'text-success'}`}
          >
            <Icon name={msg.tone === 'error' ? 'error' : msg.tone === 'warn' ? 'warning' : 'check_circle'} size={18} className="mt-0.5" />
            {msg.text}
          </p>
        )}

        {recent.length > 0 && (
          <section className="flex flex-col gap-1 border-t border-outline-variant/40 pt-3" aria-label="Recent files">
            <h3 className="text-label-lg text-on-surface-variant">Recent files</h3>
            <ul className="flex flex-col gap-1">
              {recent.slice(0, 8).map((d) => (
                <li key={d.id} className="flex items-center gap-1 rounded-lg py-0.5 pl-3 hover:bg-surface-container-low dark:hover:bg-surface-container">
                  <Icon name="menu_book" size={16} className="shrink-0 text-on-surface-variant" />
                  <span className="min-w-0 flex-1 truncate text-body-md" title={d.name}>
                    {d.name}
                  </span>
                  <span className="shrink-0 text-label-sm text-on-surface-variant">{sizeLabel(d.text.length)}</span>
                  <button type="button" onClick={() => attachDoc(d.id)} className={`${btn.text} min-h-10 px-2`} aria-label={`Attach ${d.name}`}>
                    Attach
                  </button>
                  <button type="button" onClick={() => deleteStoredDoc(d.id)} className={btn.icon} aria-label={`Delete ${d.name} from this browser`}>
                    <Icon name="delete" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
  )
}
