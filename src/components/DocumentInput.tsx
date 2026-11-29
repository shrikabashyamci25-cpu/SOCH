import { useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { ACCEPTED_FILES, DocumentError, MIN_DOC_CHARS, readDocument } from '../features/viva.ts'
import { Icon, btn } from './ui.tsx'

interface DocumentInputProps {
  value: string
  onChange: (text: string) => void
  sample: string
  onStart: () => void
}

/** Upload (.md / .txt / .pdf) or paste the project document; or load the sample project. */
export default function DocumentInput({ value, onChange, sample, onStart }: DocumentInputProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState(false)
  const [fileName, setFileName] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)

  const load = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setReading(true)
    try {
      onChange(await readDocument(file))
      setFileName(file.name)
    } catch (e) {
      setError(e instanceof DocumentError ? e.message : "Couldn't read that file.")
    } finally {
      setReading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    void load(e.dataTransfer.files[0])
  }

  const tooShort = value.trim().length < MIN_DOC_CHARS

  return (
    <div className="flex flex-col gap-4">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col gap-4 rounded-xl border p-5 transition-colors ${
          dragging
            ? 'border-2 border-dashed border-primary bg-primary-container/30'
            : 'border-outline-variant/40 bg-surface-container-lowest dark:bg-surface-container-low'
        }`}
      >
        <div className="flex flex-col gap-1">
          <h2 className="text-title-lg">Share your project README</h2>
          <p className="text-body-md text-on-surface-variant">
            Drop a .md, .txt or .pdf (text PDFs, not scans), or paste below. SOCH picks 4–6 parts an examiner will ask about.
          </p>
        </div>

        <label htmlFor="viva-doc" className="sr-only">
          Paste your project README or report
        </label>
        <textarea
          id="viva-doc"
          value={value}
          onChange={(e) => {
            onChange(e.target.value)
            setFileName(null)
          }}
          rows={7}
          aria-describedby="viva-doc-hint"
          placeholder="Paste your README.md, abstract, or describe what your mini-project does…"
          className="w-full rounded-lg border border-outline-variant bg-surface-container-low p-4 font-code text-code-sm text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:outline-none dark:bg-surface-container"
        />
        <p id="viva-doc-hint" className="-mt-2 text-label-sm font-normal text-on-surface-variant">
          {!value.trim()
            ? 'Nothing here yet. Paste your document, upload a file, or tap “Use sample project”.'
            : `${value.trim().length.toLocaleString()} characters${tooShort ? ` — add a bit more (at least ${MIN_DOC_CHARS})` : ''}`}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onChange(sample)
              setFileName('AgriVision README.md (sample)')
              setError(null)
            }}
            className={btn.secondary}
          >
            <Icon name="auto_awesome" size={18} />
            Use sample project
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} disabled={reading} className={btn.outline}>
            <Icon name="upload_file" size={18} />
            {reading ? 'Reading file…' : 'Upload file'}
          </button>
          <input ref={fileRef} type="file" accept={ACCEPTED_FILES} className="sr-only" tabIndex={-1} onChange={(e) => void load(e.target.files?.[0])} />
        </div>
        {fileName && !error && (
          <p className="inline-flex items-center gap-1 text-body-md text-success">
            <Icon name="check_circle" size={18} /> Loaded {fileName}
          </p>
        )}
        {error && (
          <p role="alert" className="inline-flex items-center gap-1 text-body-md text-error">
            <Icon name="error" size={18} /> {error}
          </p>
        )}
      </div>

      <button type="button" onClick={onStart} disabled={tooShort || reading} className={`${btn.primary} min-h-12`}>
        <Icon name="mic" fill />
        Start viva
      </button>
    </div>
  )
}
