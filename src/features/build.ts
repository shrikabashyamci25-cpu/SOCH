/* Pure helpers for "Build a project": file state per step, live preview, line diff, download. */
import type { BuildPlan } from '../llm/types.ts'
import { makeZip } from './zip.ts'

export interface ProjectFile {
  path: string
  code: string
  /** Content before the step that last changed it ('' for a new file). */
  previous: string
  /** Index of the step that last changed it. */
  changedAt: number
  /** Starts from the student's own code (their Stitch design). */
  fromDesign?: boolean
}

/** Every file as it is after step `upTo` (inclusive), in the order they were first created. */
export function filesAt(plan: BuildPlan, upTo: number): ProjectFile[] {
  const files = new Map<string, ProjectFile>()
  plan.steps.slice(0, upTo + 1).forEach((s, i) => {
    const prev = files.get(s.file)
    files.set(s.file, {
      path: s.file,
      code: s.code,
      previous: prev?.code ?? s.from ?? '',
      changedAt: i,
      ...(!prev && s.from ? { fromDesign: true } : {}),
    })
  })
  return [...files.values()]
}

/** Line numbers (0-based) in `next` that are new compared to `prev` (LCS line diff). */
export function addedLines(prev: string, next: string): Set<number> {
  const a = prev ? prev.split('\n') : []
  const b = next.split('\n')
  if (!a.length) return new Set(b.map((_, i) => i))
  // Guard: very long files just get no highlight.
  if (a.length * b.length > 1_500_000) return new Set()
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const added = new Set<number>()
  let i = 0
  let j = 0
  while (j < b.length) {
    if (i < a.length && a[i] === b[j]) {
      i++
      j++
    } else if (i < a.length && dp[i + 1][j] >= dp[i][j + 1]) {
      i++
    } else {
      added.add(j)
      j++
    }
  }
  return added
}

const fileName = (p: string) => p.split('/').pop() ?? p

/**
 * One self-contained HTML page for the preview iframe: the project's HTML with its local CSS and JS
 * files inlined (iframes with srcdoc can't load sibling files). Null when there is no HTML file yet.
 */
export function previewHtml(files: ProjectFile[]): string | null {
  const html = files.find((f) => /(^|\/)index\.html?$/i.test(f.path)) ?? files.find((f) => /\.html?$/i.test(f.path))
  if (!html) return null
  const byName = (href: string) => {
    const clean = href.replace(/^\.\//, '').split(/[?#]/)[0]
    return files.find((f) => f.path === clean) ?? files.find((f) => fileName(f.path) === fileName(clean))
  }
  return html.code
    .replace(/<link\b[^>]*>/gi, (tag) => {
      if (!/rel=["']?stylesheet/i.test(tag)) return tag
      const href = /href=["']([^"']+)["']/i.exec(tag)?.[1]
      const f = href && !/^(https?:)?\/\//i.test(href) ? byName(href) : undefined
      return f ? `<style>\n${f.code.replace(/<\/style/gi, '<\\/style')}\n</style>` : tag
    })
    .replace(/<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (tag, before: string, src: string, after: string) => {
      const f = /^(https?:)?\/\//i.test(src) ? undefined : byName(src)
      const attrs = `${before} ${after}`.trim().replace(/\s+/g, ' ')
      return f ? `<script${attrs ? ` ${attrs}` : ''}>\n${f.code.replace(/<\/script/gi, '<\\/script')}\n</script>` : tag
    })
}

/** Download the project (files as of step `upTo`) as <folder>.zip. */
export function downloadProject(plan: BuildPlan, upTo: number): void {
  const files = filesAt(plan, upTo)
  const readme = [
    `# ${plan.project}`,
    '',
    plan.summary,
    '',
    '## How to run',
    ...plan.run.map((r, i) => `${i + 1}. ${r}`),
    '',
    'Built step by step with SOCH.',
    '',
  ].join('\n')
  const entries = [
    ...files.map((f) => ({
      path: `${plan.folder}/${f.path}`,
      text: f.code + '\n',
    })),
  ]
  if (!files.some((f) => /^readme\.md$/i.test(f.path))) entries.push({ path: `${plan.folder}/README.md`, text: readme })
  const zip = makeZip(entries)
  const blob = new Blob([zip.buffer as ArrayBuffer], {
    type: 'application/zip',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${plan.folder}.zip`
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}
