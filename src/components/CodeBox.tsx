import { useState } from 'react'
import { Icon } from './ui.tsx'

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
    <div className="overflow-hidden rounded-lg border border-outline-variant/40 bg-code-bg text-code-fg">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-1 text-label-sm text-code-fg/70">
        <span>{title ?? 'Code'}</span>
        <button type="button" onClick={copy} className="inline-flex min-h-9 items-center gap-1 rounded-full px-2 hover:bg-white/10 hover:text-code-fg">
          <Icon name={copied ? 'check' : 'content_copy'} size={16} />
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-code text-code-sm">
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
  return (
    <div className="rounded-xl border border-outline-variant/40 bg-surface-container-low dark:bg-surface-container">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center justify-between px-4 py-2 text-left"
      >
        <span className="inline-flex items-center gap-2 text-label-lg">
          <Icon name="code_blocks" size={18} className="text-primary" />
          Paste your code (optional)
        </span>
        <Icon name={open ? 'expand_less' : 'expand_more'} className="text-on-surface-variant" />
      </button>
      {open && (
        <div className="flex flex-col gap-2 px-4 pb-4">
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            rows={7}
            spellCheck={false}
            aria-label="Paste Python or C code"
            placeholder="Paste your Python or C code here…"
            className="block w-full resize-y rounded-lg border border-outline-variant bg-surface-container-lowest p-3 font-code text-code-sm text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:outline-none dark:bg-surface-container-low"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-body-md text-on-surface-variant">SOCH reads your snippet while you talk.</p>
            <span className="flex gap-1">
              {sample && !value && (
                <button type="button" onClick={() => onChange(sample)} className="min-h-9 rounded-full px-3 text-label-sm text-primary hover:bg-primary-container/40">
                  Use sample code
                </button>
              )}
              {value && (
                <button type="button" onClick={() => onChange('')} className="min-h-9 rounded-full px-3 text-label-sm text-on-surface-variant hover:bg-surface-container-high">
                  Clear
                </button>
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
