import { useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './ui.tsx'

const BLANK = '____'

// ---------- Tiny syntax highlighter (Python / C / JS-ish). Display only: the text itself is unchanged. ----------
const KEYWORDS = new Set(
  (
    'def return if elif else for while in not and or is None True False import from as class try except finally with ' +
    'lambda pass break continue yield global raise del assert async await ' +
    'int float double char void long short unsigned signed struct const static sizeof typedef enum switch case default do ' +
    'function let var new this null undefined true false typeof export'
  ).split(' '),
)
const BUILTINS = new Set(
  'print len range set list dict tuple str input sorted enumerate zip map filter sum min max abs open type printf scanf malloc free main console document window'.split(' '),
)
const TOKEN =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#\s*(?:include|define)\b[^\n]*|#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_]\w*\b)/g

/** Only colour things that look like code (Subject-mode working is plain text with apostrophes and #s). */
export function looksLikeCode(text: string): boolean {
  return /[;{}]|^\s*(def|for|while|if|import|from|#include|int|void|print|return|class|const|let|function)\b|\w+\(.*\)\s*:?\s*$/m.test(text)
}

function highlight(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  let n = 0
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index ?? 0
    if (at > last) out.push(text.slice(last, at))
    const [whole, com, str, num, word] = m
    let cls = ''
    if (com) cls = /^#\s*(include|define)/.test(com) ? 'tok-kw' : 'tok-com'
    else if (str) cls = 'tok-str'
    else if (num) cls = 'tok-num'
    else if (word) {
      if (KEYWORDS.has(word)) cls = 'tok-kw'
      else if (BUILTINS.has(word)) cls = 'tok-bi'
      else if (text[at + word.length] === '(') cls = 'tok-fn'
    }
    out.push(
      cls ? (
        <span key={`${keyBase}-${n++}`} className={cls}>
          {whole}
        </span>
      ) : (
        whole
      ),
    )
    last = at + whole.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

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
  const colour = looksLikeCode(code)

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
    <div className="overflow-hidden rounded-lg border border-outline-variant/60 bg-code-bg text-code-fg shadow-card dark:border-white/10">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-white/[0.03] py-1 pr-1.5 pl-3 text-label-sm text-code-fg/70">
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="flex gap-1.5" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full bg-saffron/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-marigold/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-violet/60" />
          </span>
          <span className="truncate">{title ?? 'Code'}</span>
        </span>
        <button type="button" onClick={copy} className="soch-btn-soft inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 hover:bg-white/10 hover:text-code-fg">
          <Icon name={copied ? 'check' : 'content_copy'} size={16} />
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-code text-code-sm">
        <code>
          {parts.map((part, i) => (
            <span key={i}>
              {colour ? highlight(part, String(i)) : part}
              {i < parts.length - 1 &&
                (fill !== undefined ? (
                  <span className="rounded bg-success/20 px-1 tok-ok">{fill}</span>
                ) : (
                  <span className="rounded bg-marigold/25 px-1 text-marigold ring-1 ring-marigold/40" aria-label="blank to fill">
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
