import { useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { ACCEPTED_FILES, DocumentError, MIN_DOC_CHARS, readDocument } from '../features/viva.ts'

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
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
          dragging ? 'border-indigo-400 bg-indigo-50' : 'border-slate-300 bg-white'
        }`}
      >
        <p className="font-medium text-slate-700">Drop your README or project report here</p>
        <p className="mt-1 text-sm text-slate-500">.md, .txt or .pdf (text PDFs, not scans)</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={reading}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {reading ? 'Reading…' : '📄 Upload file'}
          </button>
          <button
            type="button"
            onClick={() => {
              onChange(sample)
              setFileName('AgriVision README.md (sample)')
              setError(null)
            }}
            className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-800 hover:bg-indigo-100"
          >
            🍅 Use sample project
          </button>
        </div>
        <input ref={fileRef} type="file" accept={ACCEPTED_FILES} className="hidden" onChange={(e) => void load(e.target.files?.[0])} />
        {fileName && !error && <p className="mt-3 text-sm text-emerald-700">✓ Loaded {fileName}</p>}
        {error && (
          <p role="alert" className="mt-3 text-sm text-rose-700">
            {error}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="viva-doc" className="text-sm font-medium text-slate-700">
          …or paste it here
        </label>
        <textarea
          id="viva-doc"
          value={value}
          onChange={(e) => {
            onChange(e.target.value)
            setFileName(null)
          }}
          rows={8}
          placeholder="# My project&#10;What it does, how it works, results, limitations…"
          className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-sm focus:border-indigo-400 focus:outline-none"
        />
        <p className="mt-1 text-xs text-slate-500">
          {value.trim().length.toLocaleString()} characters
          {value.trim() && tooShort && ` — add a bit more (at least ${MIN_DOC_CHARS})`}
        </p>
      </div>

      <button
        type="button"
        onClick={onStart}
        disabled={tooShort || reading}
        className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-base font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        🎤 Start viva
      </button>
    </div>
  )
}
