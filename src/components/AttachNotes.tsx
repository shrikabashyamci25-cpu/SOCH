import { useState } from 'react'
import { addMaterial, detachDoc, useAttachments } from '../store/material.ts'
import FileUploadButton from './FileUploadButton.tsx'
import type { LoadedFile } from './FileUploadButton.tsx'
import { Icon, btn, cardClass } from './ui.tsx'

interface AttachNotesProps {
  /** One line under the title: what SOCH does with the notes in this tool. */
  hint: string
  /** Demo answers are scripted, so notes can't change them. */
  isDemo: boolean
}

/**
 * An always-visible "Your notes" card with an Upload PDF notes button. Attaches files to the current
 * work (same store as the Material button), so the tool's AI calls can use the matching passages.
 */
export default function AttachNotes({ hint, isDemo }: AttachNotesProps) {
  const attached = useAttachments()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const onLoaded = (files: LoadedFile[]) => {
    const notes = files.map((f) => {
      const r = addMaterial(f.name, f.text)
      return r.ok ? { ok: true, text: `Attached ${f.name}.` } : { ok: false, text: `${f.name}: ${r.error}` }
    })
    setMsg({ ok: notes.every((n) => n.ok), text: notes.map((n) => n.text).join(' ') })
  }

  return (
    <section className={`${cardClass} flex flex-col gap-3 p-card`} aria-labelledby="attach-notes-title">
      <div className="flex flex-col gap-1">
        <h2 id="attach-notes-title" className="flex items-center gap-2 text-title-md">
          <Icon name="menu_book" size={20} className="text-primary" />
          Your notes (optional)
        </h2>
        <p className="text-body-md text-on-surface-variant">{hint}</p>
      </div>

      {attached.length > 0 && (
        <ul className="flex flex-col gap-1" aria-label="Attached notes">
          {attached.map((d) => (
            <li key={d.id} className="flex items-center gap-2 rounded-lg bg-surface-container-low py-1 pr-1 pl-3 dark:bg-surface-container">
              <Icon name="description" size={18} className="shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate text-body-md" title={d.name}>
                {d.name}
              </span>
              <button type="button" onClick={() => detachDoc(d.id)} aria-label={`Remove ${d.name}`} className={btn.icon}>
                <Icon name="close" size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <FileUploadButton label="Upload PDF notes" multiple onLoaded={onLoaded} className={btn.tonal} />
        <span className="text-label-sm font-normal text-on-surface-variant">.pdf (text, not scans), .md or .txt</span>
      </div>

      {msg && (
        <p role={msg.ok ? 'status' : 'alert'} className={`flex items-start gap-1 text-body-md ${msg.ok ? 'text-success' : 'text-error'}`}>
          <Icon name={msg.ok ? 'check_circle' : 'error'} size={18} className="mt-0.5 shrink-0" />
          {msg.text}
        </p>
      )}
      {isDemo && attached.length > 0 && (
        <p className="text-label-sm font-normal text-on-surface-variant">Demo answers are scripted, so they won't follow your notes. Live AI will.</p>
      )}
    </section>
  )
}
