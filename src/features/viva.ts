/* Viva mode helpers: reading project documents and the readiness map rules. */
import type { VivaPart } from '../llm/types.ts'

export const MAX_FILE_BYTES = 15 * 1024 * 1024
export const MIN_DOC_CHARS = 200
export const ACCEPTED_FILES = '.md,.markdown,.txt,.pdf,text/markdown,text/plain,application/pdf'

export class DocumentError extends Error {}

function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
}

function isText(file: File): boolean {
  return /^text\//.test(file.type) || /\.(md|markdown|txt)$/i.test(file.name)
}

/** Extract text from a PDF with pdfjs-dist (loaded on demand, so it isn't in the main bundle). */
async function readPdf(file: File): Promise<string> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const pages: string[] = []
  try {
    const pdf = await task.promise
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n)
      const content = await page.getTextContent()
      let text = ''
      for (const item of content.items) {
        if ('str' in item) text += item.str + (item.hasEOL ? '\n' : ' ')
      }
      pages.push(text)
    }
  } finally {
    void task.destroy()
  }
  return pages.join('\n\n')
}

/** Read an uploaded .md / .txt / .pdf into plain text. Throws DocumentError with a student-friendly message. */
export async function readDocument(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new DocumentError('That file is too big (max 15 MB).')
  let text: string
  if (isPdf(file)) {
    try {
      text = await readPdf(file)
    } catch {
      throw new DocumentError("Couldn't read that PDF. Try exporting it again, or paste the text instead.")
    }
    if (text.replace(/\s/g, '').length < 50) {
      throw new DocumentError('This PDF has no selectable text (it may be scanned). Please paste the text instead.')
    }
  } else if (isText(file)) {
    text = await file.text()
  } else {
    throw new DocumentError('Please upload a .md, .txt or .pdf file.')
  }
  return text.replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

// ---------- readiness ----------
export type Readiness = 'can' | 'shaky' | 'cant'

export const READINESS_LABEL: Record<Readiness, string> = {
  can: 'Can explain',
  shaky: 'Shaky',
  cant: "Can't explain yet",
}

/** 4–5 Can explain · 3 Shaky · 1–2 Can't explain yet. */
export function readinessOf(score: number): Readiness {
  if (score >= 4) return 'can'
  if (score === 3) return 'shaky'
  return 'cant'
}

export interface Attempt {
  question: string
  answer: string
  score: number
  feedback: string
}

export interface PartResult {
  part: VivaPart
  first: Attempt
  /** The one "why?" follow-up, asked only when the first score was 3. */
  followUp?: Attempt
  revise: string
}

/** The follow-up is the deeper probe, so when it was asked its score is the final one. */
export function finalScore(r: PartResult): number {
  return r.followUp?.score ?? r.first.score
}

export function summarySpeech(results: PartResult[]): string {
  const count = (k: Readiness) => results.filter((r) => readinessOf(finalScore(r)) === k).length
  const weakest = [...results].sort((a, b) => finalScore(a) - finalScore(b))[0]
  const shaky = count('shaky')
  const head = `Viva readiness: you can explain ${count('can')} of ${results.length} parts, ${shaky} ${shaky === 1 ? 'is' : 'are'} shaky, and ${count('cant')} you can't explain yet.`
  const tail = weakest && finalScore(weakest) < 4 ? `Revise ${weakest.part.name} first.` : 'You are ready. All the best!'
  return `${head} ${tail}`
}
