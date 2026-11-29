/**
 * Course material retrieval: split uploaded notes into passages and pick the ones that best match a
 * question (keyword overlap, tf-idf style). Runs in the browser, no embeddings or server needed.
 * The picked excerpts go into the LLM prompts so answers follow the student's own material.
 */

export interface MaterialDoc {
  id: string
  name: string
  text: string
  enabled: boolean
  addedAt: number
}

export interface Passage {
  docName: string
  text: string
  /** Position in the document, used to keep excerpts in reading order. */
  order: number
}

export interface MaterialSelection {
  /** Prompt-ready excerpts ("[notes.pdf] …"), or "" when nothing relevant was found. */
  excerpts: string
  /** Files the excerpts came from. */
  sources: string[]
}

/** Target passage size, in characters. */
const PASSAGE_CHARS = 700
/** Excerpt budget per question, in UTF-8 bytes: keeps requests under the server's 20 KB limit. */
export const EXCERPT_BUDGET_BYTES = 6000

const STOPWORDS = new Set(
  (
    'a an the and or but if then else of to in on at by for with from as is are was were be been being this that these those it its ' +
    'what why how when where which who whom do does did done can could should would will shall may might must not no yes i me my we our you your ' +
    'he she they them their his her there here so than too very just about into over under also only some any all each more most other such ' +
    // code-mix fillers
    'hai hain ka ki ke ko kya kyu kyun nahi nahin aur toh se mein ye yeh wo woh na ' +
    'andre enu yaake yake alli inda ide idu adu illa beku maadi maadu hege swalpa'
  ).split(' '),
)

function words(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []).filter((w) => w.length > 1 && !STOPWORDS.has(w))
}

/** Short heading-like line: "# Title", "3.2 Thevenin's theorem", "Unit 3: …", "Chapter 4". */
function isHeading(p: string): boolean {
  return (
    p.length < 90 &&
    !/[.,;]$/.test(p) &&
    /^(#{1,6}\s+\S|(unit|chapter|section|module|lecture|week|topic|experiment)\b|\d+(\.\d+)*[.)]?\s+\p{Lu})/iu.test(p)
  )
}

/** Split one document into ~PASSAGE_CHARS passages along headings and paragraph / line boundaries. */
export function splitPassages(doc: Pick<MaterialDoc, 'name' | 'text'>): Passage[] {
  const paragraphs = doc.text
    .replace(/\r\n?/g, '\n')
    // Line by line: lines are regrouped into passages below, and headings need their own line.
    .split(/\n+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const out: Passage[] = []
  let cur = ''
  const push = () => {
    if (cur.trim()) out.push({ docName: doc.name, text: cur.trim(), order: out.length })
    cur = ''
  }
  for (const p of paragraphs) {
    if (p.length > PASSAGE_CHARS * 1.5) {
      // Very long paragraph (common in PDFs): cut at sentence ends.
      push()
      for (const s of p.split(/(?<=[.!?।])\s+/)) {
        if ((cur + ' ' + s).length > PASSAGE_CHARS) push()
        cur = cur ? `${cur} ${s}` : s
      }
      push()
    } else {
      // A heading starts a new passage so each topic stays together.
      if (isHeading(p) || (cur + '\n' + p).length > PASSAGE_CHARS) push()
      cur = cur ? `${cur}\n${p}` : p
    }
  }
  push()
  return out
}

const byteLength = (s: string) => new TextEncoder().encode(s).byteLength

/**
 * The passages most relevant to `query` across the enabled documents, within the byte budget,
 * returned in document order. Empty when nothing in the material matches.
 */
export function selectMaterial(docs: MaterialDoc[], query: string, budgetBytes = EXCERPT_BUDGET_BYTES): MaterialSelection {
  const enabled = docs.filter((d) => d.enabled && d.text.trim())
  const qTerms = [...new Set(words(query))]
  if (!enabled.length || !qTerms.length) return { excerpts: '', sources: [] }

  const passages = enabled.flatMap((d) => splitPassages(d))
  const termSets = passages.map((p) => {
    const counts = new Map<string, number>()
    for (const w of words(p.text)) counts.set(w, (counts.get(w) ?? 0) + 1)
    return counts
  })
  // Document frequency → idf: rare words (e.g. "thevenin") count more than common ones.
  const df = new Map<string, number>()
  for (const t of qTerms) df.set(t, termSets.filter((c) => c.has(t)).length)
  const n = passages.length

  const scored = passages
    .map((p, i) => {
      let score = 0
      let matched = 0
      for (const t of qTerms) {
        const tf = termSets[i].get(t) ?? 0
        if (!tf) continue
        matched++
        score += (1 + Math.log(tf)) * Math.log(1 + n / (df.get(t) ?? 1))
      }
      // Reward passages that match several different words of the question.
      return { p, score: score * (1 + 0.5 * (matched - 1)), matched }
    })
    .filter((s) => s.matched > 0)
    .sort((a, b) => b.score - a.score)

  if (!scored.length) return { excerpts: '', sources: [] }
  // Ignore weak tail matches (a single common word) once we have a strong passage.
  const top = scored[0].score
  const picked: Passage[] = []
  let used = 0
  for (const { p, score } of scored) {
    if (score < top * 0.25) break
    const piece = `[${p.docName}] ${p.text}`
    const size = byteLength(piece) + 2
    if (used + size > budgetBytes) {
      if (picked.length) continue
      // A single huge passage: trim it to fit.
      picked.push({ ...p, text: p.text.slice(0, Math.floor(budgetBytes / 3)) })
      break
    }
    picked.push(p)
    used += size
  }
  picked.sort((a, b) => (a.docName === b.docName ? a.order - b.order : a.docName.localeCompare(b.docName)))
  return {
    excerpts: picked.map((p) => `[${p.docName}] ${p.text}`).join('\n\n'),
    sources: [...new Set(picked.map((p) => p.docName))],
  }
}
