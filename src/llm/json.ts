/* Defensive parsing + validation of LLM JSON output. */
import type {
  AttemptFeedback,
  BuildPlan,
  BuildStep,
  ExplainBackScore,
  HelpStyle,
  HonestyVerdict,
  Solution,
  TeachPlan,
  TeachStep,
  VivaPart,
  VivaPlan,
  VivaScore,
} from './types.ts'
import { REPLY_LANGUAGES } from './types.ts'

function tryParse(t: string): unknown {
  try {
    return JSON.parse(t)
  } catch {
    return undefined
  }
}

/** Models sometimes put raw newlines/tabs inside JSON strings (common with code). Escape them. */
function escapeRawControlChars(t: string): string {
  let out = ''
  let inString = false
  let escaped = false
  for (const ch of t) {
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      else if (ch === '\n') {
        out += '\\n'
        continue
      } else if (ch === '\r') continue
      else if (ch === '\t') {
        out += '\\t'
        continue
      }
    } else if (ch === '"') {
      inString = true
    }
    out += ch
  }
  return out
}

/** Strip ``` fences / chatter and parse. Returns undefined if nothing parses. */
export function parseJsonLoose(text: string): unknown {
  const t = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/, '')
  const start = t.search(/[{[]/)
  const end = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'))
  const sliced = start >= 0 && end > start ? t.slice(start, end + 1) : t
  for (const candidate of [t, sliced]) {
    const v = tryParse(candidate) ?? tryParse(escapeRawControlChars(candidate))
    if (v !== undefined) return v
  }
  return undefined
}

// ---- tiny coercion helpers ----
type Obj = Record<string, unknown>

export function asObj(v: unknown): Obj | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null
}

export function pick(v: unknown, ...path: (string | number)[]): unknown {
  let cur: unknown = v
  for (const key of path) {
    if (!cur || typeof cur !== 'object') return undefined
    cur = (cur as Record<string | number, unknown>)[key]
  }
  return cur
}

function str(v: unknown): string | null {
  if (typeof v === 'string') return v.trim()
  if (typeof v === 'number') return String(v)
  return null
}

function optStr(v: unknown): string {
  return str(v) ?? ''
}

function bool(v: unknown): boolean | null {
  if (typeof v === 'boolean') return v
  if (v === 'true') return true
  if (v === 'false') return false
  return null
}

function score1to5(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN
  if (!Number.isFinite(n)) return null
  return Math.min(5, Math.max(1, Math.round(n)))
}

// ---- validators: return null when the shape is unusable ----
function teachStep(v: unknown): TeachStep | null {
  const o = asObj(v)
  if (!o) return null
  const title = str(o.title)
  const say = str(o.say)
  if (!title || !say) return null
  const code = str(o.code)
  return code ? { title, say, code } : { title, say }
}

export { teachStep as validateTeachStep }

export function validateTeachPlan(v: unknown): TeachPlan | null {
  const o = asObj(v)
  if (!o || !Array.isArray(o.steps)) return null
  const steps = o.steps.map(teachStep).filter((s): s is TeachStep => s !== null)
  const keyConcept = str(o.keyConcept)
  const explainBackQuestion = str(o.explainBackQuestion)
  if (steps.length === 0 || !keyConcept || !explainBackQuestion) return null
  const lang = REPLY_LANGUAGES.find((l) => l === o.lang)
  return { topic: optStr(o.topic) || 'Your doubt', keyConcept, steps: steps.slice(0, 5), explainBackQuestion, ...(lang ? { lang } : {}) }
}

function buildStep(v: unknown): BuildStep | null {
  const o = asObj(v)
  if (!o) return null
  const title = str(o.title)
  const say = str(o.say)
  const file = str(o.file)?.replace(/^\.?\/+/, '')
  const code = typeof o.code === 'string' ? o.code.replace(/^\n+|\s+$/g, '') : null
  if (!title || !say || !file || !code || file.includes('..')) return null
  return { title, say, file, code, todo: optStr(o.todo) || `Open ${file} and make it match the code below.` }
}

export function validateBuildPlan(v: unknown): BuildPlan | null {
  const o = asObj(v)
  if (!o || !Array.isArray(o.steps)) return null
  const steps = o.steps.map(buildStep).filter((s): s is BuildStep => s !== null)
  if (steps.length === 0) return null
  const project = optStr(o.project) || 'Your project'
  const folder =
    (optStr(o.folder) || project)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'my-project'
  const web = o.kind === 'web' || steps.some((s) => /\.html?$/i.test(s.file))
  const run = Array.isArray(o.run) ? o.run.map(str).filter((s): s is string => !!s) : []
  const lang = REPLY_LANGUAGES.find((l) => l === o.lang)
  const ids = (Array.isArray(o.ids) ? o.ids : []).flatMap((x) => {
    const r = asObj(x)
    const ref = r && str(r.ref)
    const id = r && str(r.id)
    return ref && id && /^[A-Za-z][\w-]*$/.test(id) ? [{ ref, id }] : []
  })
  return {
    ...(ids.length ? { ids } : {}),
    project,
    summary: optStr(o.summary),
    kind: web ? 'web' : 'other',
    folder,
    steps: steps.slice(0, 10),
    run: run.slice(0, 6),
    ...(lang ? { lang } : {}),
  }
}

export function validateSolution(style: HelpStyle) {
  return (v: unknown): Solution | null => {
    const o = asObj(v)
    if (!o) return null
    if (style === 'learn') {
      const prompt = str(o.prompt)
      const reference = str(o.reference)
      return prompt && reference ? { style, prompt, reference } : null
    }
    if (style === 'copilot') {
      const solution = str(o.solution)
      const blank = str(o.blank)
      const prompt = str(o.prompt)
      return solution && blank && prompt && solution.includes('____') ? { style, solution, blank, prompt } : null
    }
    const answer = str(o.answer)
    const recap = Array.isArray(o.recap) ? o.recap.map(str).filter((s): s is string => !!s) : []
    return answer && recap.length ? { style, answer, recap: recap.slice(0, 3) } : null
  }
}

export function validateAttempt(v: unknown): AttemptFeedback | null {
  const o = asObj(v)
  if (!o) return null
  const correct = bool(o.correct)
  const hint = str(o.hint)
  if (correct === null || !hint) return null
  return { correct, done: bool(o.done) ?? false, hint }
}

export function validateExplainBack(v: unknown): ExplainBackScore | null {
  const o = asObj(v)
  if (!o) return null
  const offTopic = bool(o.offTopic) ?? false
  const score = score1to5(o.score)
  if (!offTopic && score === null) return null
  return {
    score: score ?? 1,
    gotRight: optStr(o.gotRight),
    toAdd: optStr(o.toAdd),
    keyConcept: optStr(o.keyConcept),
    offTopic,
    guidingQuestion: optStr(o.guidingQuestion),
  }
}

export function validateHonesty(v: unknown): HonestyVerdict | null {
  const o = asObj(v)
  if (!o) return null
  const disagrees = bool(o.disagrees)
  if (disagrees === null) return null
  return { disagrees, critique: optStr(o.critique) }
}

function vivaPart(v: unknown, i: number): VivaPart | null {
  const o = asObj(v)
  if (!o) return null
  const name = str(o.name)
  const question = str(o.question)
  if (!name || !question) return null
  return { id: optStr(o.id) || `part-${i + 1}`, name, summary: optStr(o.summary), question }
}

export function validateVivaPlan(v: unknown): VivaPlan | null {
  const o = asObj(v)
  if (!o || !Array.isArray(o.parts)) return null
  const parts = o.parts.map(vivaPart).filter((p): p is VivaPart => p !== null)
  if (parts.length === 0) return null
  return { project: optStr(o.project) || 'Your project', parts: parts.slice(0, 6) }
}

export function validateVivaScore(v: unknown): VivaScore | null {
  const o = asObj(v)
  if (!o) return null
  const score = score1to5(o.score)
  const feedback = str(o.feedback)
  if (score === null || !feedback) return null
  return { score, feedback, followUp: optStr(o.followUp), revise: optStr(o.revise) }
}
