import { useState } from 'react'

const BLANK = '____'

interface CodeBoxProps {
  code: string
  title?: string
  /** Co-pilot: when set, the ____ blank is shown filled with this (green); otherwise ____ is highlighted. */
  fill?: string
}

/** Read-only code / working display with a highlighted Co-pilot blank and a copy button. */
export default function CodeBox({ code, title, fill }: CodeBoxProps) {
  const [copied, setCopied] = useState(false)
  const parts = code.split(BLANK)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fill !== undefined ? parts.join(fill) : code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard blocked — ignore
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-700 px-3 py-1.5 text-xs text-slate-400">
        <span>{title ?? 'Code'}</span>
        <button type="button" onClick={copy} className="rounded px-2 py-0.5 hover:bg-slate-800 hover:text-slate-200">
          {copied ? 'Copied ✓' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-sm leading-relaxed">
        <code>
          {parts.map((part, i) => (
            <span key={i}>
              {part}
              {i < parts.length - 1 &&
                (fill !== undefined ? (
                  <span className="rounded bg-emerald-500/25 px-1 text-emerald-300">{fill}</span>
                ) : (
                  <span className="rounded bg-amber-400/30 px-1 text-amber-200" aria-label="blank to fill">
                    {BLANK}
                  </span>
                ))}
            </span>
          ))}
        </code>
      </pre>
    </div>
  )
}

interface CodeInputProps {
  value: string
  onChange: (value: string) => void
  /** Demo helper: a sample snippet the student can drop in. */
  sample?: string
}

/** Optional "paste your code" box for Code mode. Collapsed by default: voice stays primary. */
export function CodeInput({ value, onChange, sample }: CodeInputProps) {
  const [open, setOpen] = useState(value !== '')
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm font-medium text-indigo-600 hover:underline">
        ＋ Paste your code (optional)
      </button>
    )
  }
  return (
    <div className="overflow-hidden rounded-xl border border-slate-300 bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-700 px-3 py-1.5 text-xs text-slate-400">
        <span>Your code (optional)</span>
        <span className="flex gap-2">
          {sample && !value && (
            <button type="button" onClick={() => onChange(sample)} className="rounded px-2 py-0.5 text-indigo-300 hover:bg-slate-800">
              Use sample code
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onChange('')
              setOpen(false)
            }}
            className="rounded px-2 py-0.5 hover:bg-slate-800 hover:text-slate-200"
          >
            {value ? 'Clear' : 'Close'}
          </button>
        </span>
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={7}
        spellCheck={false}
        placeholder="Paste your Python or C code here…"
        className="block w-full resize-y bg-transparent p-4 font-mono text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
      />
    </div>
  )
}
