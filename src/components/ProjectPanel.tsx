import { useEffect, useMemo, useState } from 'react'
import { addedLines, downloadProject, filesAt, previewHtml } from '../features/build.ts'
import type { BuildPlan } from '../llm/types.ts'
import { Icon, btn } from './ui.tsx'

interface ProjectPanelProps {
  plan: BuildPlan
  /** Files are shown as they are after this step. */
  upTo: number
  /** The file this step creates or changes (auto-selected, its new lines highlighted). */
  activeFile: string | null
  /** The build is finished. */
  complete: boolean
}

const PREVIEW = '__preview__'

/** The project being built: one tab per file (new lines of this step highlighted) and a live preview. */
export default function ProjectPanel({ plan, upTo, activeFile, complete }: ProjectPanelProps) {
  const files = useMemo(() => filesAt(plan, upTo), [plan, upTo])
  const preview = useMemo(() => (plan.kind === 'web' ? previewHtml(files) : null), [plan.kind, files])
  const [tab, setTab] = useState<string>(activeFile ?? files[0]?.path ?? PREVIEW)
  // Follow the build: each step opens the file it changes.
  useEffect(() => {
    if (activeFile) setTab(activeFile)
  }, [activeFile, upTo])
  // When the build finishes, show the result.
  useEffect(() => {
    if (complete && preview) setTab(PREVIEW)
  }, [complete, preview])

  const file = files.find((f) => f.path === tab)
  const showPreview = tab === PREVIEW && preview !== null

  return (
    <section
      aria-label="Your project"
      className="flex flex-col gap-3 rounded-xl soch-card border border-outline-variant/40 bg-surface-container-lowest p-4 dark:bg-surface-container-low"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Icon name="folder_open" className="text-primary" />
          <span className="truncate font-code text-label-lg">{plan.folder}/</span>
          <span className="rounded-full bg-surface-container px-2 py-0.5 text-label-sm text-on-surface-variant tabular-nums">
            {files.length} {files.length === 1 ? 'file' : 'files'}
          </span>
        </div>
        <button type="button" onClick={() => downloadProject(plan, upTo)} className={`${btn.tonal} min-h-10 px-4`}>
          <Icon name="download" size={18} />
          {complete ? 'Download project' : 'Download so far'}
        </button>
      </div>

      <div role="tablist" aria-label="Project files" className="flex gap-1 overflow-x-auto pb-1">
        {files.map((f) => {
          const isNew = f.changedAt === upTo && !complete
          return (
            <button
              key={f.path}
              type="button"
              role="tab"
              aria-selected={tab === f.path}
              onClick={() => setTab(f.path)}
              className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 font-code text-label-sm transition-colors ${
                tab === f.path ? 'soch-selected bg-primary text-on-primary' : 'bg-surface-container hover:bg-surface-container-high'
              }`}
            >
              <Icon
                name={
                  /\.html?$/i.test(f.path)
                    ? 'html'
                    : /\.css$/i.test(f.path)
                      ? 'css'
                      : /\.(js|ts)$/i.test(f.path)
                        ? 'javascript'
                        : 'description'
                }
                size={16}
              />
              {f.path}
              {isNew && (
                <span
                  className={`rounded-full px-1.5 text-[11px] leading-4 ${tab === f.path ? 'bg-on-primary/20' : 'bg-success-container text-on-success-container'}`}
                >
                  {f.fromDesign ? 'your design' : f.previous ? 'updated' : 'new'}
                </span>
              )}
            </button>
          )
        })}
        {preview !== null && (
          <button
            type="button"
            role="tab"
            aria-selected={showPreview}
            onClick={() => setTab(PREVIEW)}
            className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-label-sm transition-colors ${
              showPreview
                ? 'soch-selected bg-secondary text-on-secondary'
                : 'bg-secondary-container text-on-secondary-container hover:opacity-90'
            }`}
          >
            <Icon name="play_circle" size={16} />
            Live preview
          </button>
        )}
      </div>

      {showPreview ? (
        <div className="overflow-hidden rounded-lg border border-outline-variant/40 bg-white">
          <iframe
            title={`Live preview of ${plan.project}`}
            srcDoc={preview}
            sandbox="allow-scripts allow-forms allow-modals"
            className="block h-[420px] w-full"
          />
        </div>
      ) : file ? (
        <FileView
          key={`${file.path}-${upTo}`}
          path={file.path}
          code={file.code}
          previous={file.previous}
          highlight={file.changedAt === upTo && !complete}
        />
      ) : null}
      {showPreview && (
        <p className="text-label-sm font-normal text-on-surface-variant">This is your project running right here. Try it out!</p>
      )}
    </section>
  )
}

function FileView({ path, code, previous, highlight }: { path: string; code: string; previous: string; highlight: boolean }) {
  const added = useMemo(() => (highlight ? addedLines(previous, code) : new Set<number>()), [highlight, previous, code])
  const [copied, setCopied] = useState(false)
  const lines = code.split('\n')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard blocked
    }
  }
  return (
    <div className="overflow-hidden rounded-lg border border-outline-variant/40 bg-code-bg text-code-fg">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-1 text-label-sm text-code-fg/70">
        <span className="truncate font-code">{path}</span>
        <span className="flex items-center gap-2">
          {highlight && added.size > 0 && previous && (
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400/70" aria-hidden />+{added.size}
              <span className="hidden sm:inline">new {added.size === 1 ? 'line' : 'lines'} in this step</span>
              <span className="sm:hidden">{added.size === 1 ? 'line' : 'lines'}</span>
            </span>
          )}
          <button
            type="button"
            onClick={copy}
            className="inline-flex min-h-9 items-center gap-1 rounded-full px-2 hover:bg-white/10 hover:text-code-fg"
          >
            <Icon name={copied ? 'check' : 'content_copy'} size={16} />
            {copied ? 'Copied' : 'Copy'}
          </button>
        </span>
      </div>
      <pre className="max-h-[420px] overflow-auto py-3 font-code text-code-sm">
        <code className="block min-w-max">
          {lines.map((line, i) => {
            const isNew = added.has(i) && !!previous
            return (
              <span key={i} data-new={isNew || undefined} className={`flex ${isNew ? 'bg-emerald-400/15' : ''}`}>
                <span className={`w-10 shrink-0 select-none pr-3 text-right ${isNew ? 'text-emerald-300' : 'text-code-fg/35'}`} aria-hidden>
                  {i + 1}
                </span>
                <span className={`pr-4 ${isNew ? 'border-l-2 border-emerald-400 pl-2' : 'pl-2.5'}`}>{line || ' '}</span>
              </span>
            )
          })}
        </code>
      </pre>
    </div>
  )
}
