import { useState } from 'react'
import { Highlight } from 'prism-react-renderer'
import type { PrismTheme } from 'prism-react-renderer'
import FileUploadButton, { CODE_FILES, readCodeFile } from './FileUploadButton.tsx'
import { Icon } from './ui.tsx'

const BLANK = '____'

/** SOCH code theme: ink background, marigold strings, violet keywords, sky functions, mint built-ins. */
const SOCH_THEME: PrismTheme = {
  plain: { color: '#ece7fb', backgroundColor: 'transparent' },
  styles: [
    { types: ['comment', 'prolog', 'doctype', 'cdata'], style: { color: '#7d769f', fontStyle: 'italic' } },
    { types: ['keyword', 'directive', 'macro', 'important', 'atrule', 'selector'], style: { color: '#c4b5fd' } },
    { types: ['string', 'char', 'attr-value', 'template-string', 'regex'], style: { color: '#f5c46b' } },
    { types: ['number', 'boolean', 'constant'], style: { color: '#ff9f6b' } },
    { types: ['function', 'function-variable', 'method'], style: { color: '#7cc4ff' } },
    { types: ['builtin', 'class-name', 'tag', 'property'], style: { color: '#6ee7b7' } },
    { types: ['operator', 'punctuation'], style: { color: '#a9a1c4' } },
    { types: ['attr-name'], style: { color: '#f5a524' } },
  ],
}

type CodeLang = 'c' | 'markup' | 'python' | 'plain'

/** Guess the language for highlighting (display only). */
export function guessLanguage(text: string): CodeLang {
  if (/^\s*<(!doctype|html|div|body|head|[a-z]+[\s>])/im.test(text) && /<\/[a-z]+>/i.test(text)) return 'markup'
  if (/#include\s*<|\bprintf\s*\(|\bint\s+main\s*\(|\bscanf\s*\(|->|\bmalloc\s*\(|;\s*$/m.test(text)) return 'c'
  if (/^\s*(def|import|from|class|for|while|if|elif|print)\b.*|:\s*$|\bprint\s*\(/m.test(text)) return 'python'
  return 'plain'
}

/** Only colour things that look like code (Subject-mode working is plain text with apostrophes and #s). */
export function looksLikeCode(text: string): boolean {
  return /[;{}]|^\s*(def|for|while|if|import|from|#include|int|void|print|return|class|const|let|function)\b|\w+\(.*\)\s*:?\s*$/m.test(text)
}

interface CodeBoxProps {
  code: string
  title?: string
  /** Co-pilot: when set, the ____ blank is shown filled with this (green); otherwise ____ is highlighted. */
  fill?: string
}

/** Read-only code / working display: highlighted, numbered lines, the Co-pilot blank marked, and a copy button. */
export default function CodeBox({ code, title, fill }: CodeBoxProps) {
  const [copied, setCopied] = useState(false)
  const lang: CodeLang = looksLikeCode(code) ? guessLanguage(code) : 'plain'

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fill !== undefined ? code.split(BLANK).join(fill) : code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard blocked — ignore
    }
  }

  /** A token's text with any ____ shown as the blank (or the filled answer). */
  const withBlanks = (text: string, key: string) => {
    const parts = text.split(BLANK)
    if (parts.length === 1) return text
    return parts.map((p, i) => (
      <span key={`${key}-${i}`}>
        {p}
        {i < parts.length - 1 &&
          (fill !== undefined ? (
            <span className="rounded bg-mint/20 px-1 text-mint">{fill}</span>
          ) : (
            <span className="rounded bg-marigold/25 px-1 text-marigold ring-1 ring-marigold/40" aria-label="blank to fill">
              {BLANK}
            </span>
          ))}
      </span>
    ))
  }

  return (
    <div data-testid="code-box" className="overflow-hidden rounded-lg border border-white/10 bg-code-bg text-code-fg shadow-card">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-white/[0.03] py-1 pr-1.5 pl-3 text-label-sm text-code-fg/70">
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="flex gap-1.5" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full bg-coral/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-marigold/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-mint/70" />
          </span>
          <span className="truncate">{title ?? 'Code'}</span>
          {lang !== 'plain' && <span className="rounded bg-white/5 px-1.5 text-[11px] tracking-wide uppercase">{lang === 'markup' ? 'html' : lang}</span>}
        </span>
        <button
          type="button"
          onClick={copy}
          data-testid="code-copy"
          className="soch-btn-soft inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 hover:bg-white/10 hover:text-code-fg"
        >
          <Icon name={copied ? 'check' : 'content_copy'} size={16} />
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <Highlight code={code.replace(/\n+$/, '')} language={lang === 'plain' ? 'none' : lang} theme={SOCH_THEME}>
        {({ tokens, getLineProps, getTokenProps }) => (
          <pre className="overflow-x-auto py-3 font-code text-code-sm">
            <code className="block min-w-max">
              {tokens.map((line, i) => {
                const blankLine = line.some((t) => t.content.includes(BLANK))
                const { className: lineClass, ...lineProps } = getLineProps({ line })
                return (
                  <span
                    key={i}
                    {...lineProps}
                    className={`${lineClass} flex border-l-2 pr-4 ${blankLine ? 'border-marigold bg-marigold/[0.07]' : 'border-transparent'}`}
                  >
                    <span aria-hidden className="w-10 shrink-0 pr-3 text-right text-code-fg/30 select-none tabular-nums">
                      {i + 1}
                    </span>
                    <span className="whitespace-pre">
                      {line.map((token, k) => {
                        const { children, ...tokenProps } = getTokenProps({ token })
                        return (
                          <span key={k} {...tokenProps}>
                            {withBlanks(String(children ?? token.content), `${i}-${k}`)}
                          </span>
                        )
                      })}
                    </span>
                  </span>
                )
              })}
            </code>
          </pre>
        )}
      </Highlight>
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
          Paste or upload your code (optional)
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
            placeholder="Paste your Python or C code here, or upload the file…"
            className="block w-full resize-y rounded-lg border border-outline-variant bg-surface-container-lowest p-3 font-code text-code-sm text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:outline-none dark:bg-surface-container-low"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-body-md text-on-surface-variant">SOCH reads your snippet while you talk.</p>
            <span className="flex flex-wrap items-start gap-1">
              <FileUploadButton
                label="Upload file"
                accept={CODE_FILES}
                read={readCodeFile}
                onLoaded={([f]) => onChange(f.text)}
                className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-label-sm text-primary hover:bg-primary-container/40"
              />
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
