/**
 * RUBBER DUCK: the student explains their code / project / answer out loud; SOCH only asks 3–5
 * Socratic questions that target gaps in their reasoning and never gives the fix. At the end: a short
 * spoken summary of the gaps found and a 1–5 score.
 *
 * Uses the app's existing provider (provider.answer with the prompts in llm/prompts.ts), parsed
 * defensively with one retry. Demo mode — and any turn the real provider fails — uses the scripted
 * question bank in demo/rubber-duck.json plus a heuristic score, so it always works with zero keys.
 */
import script from '../demo/rubber-duck.json'
import { getFallbackNote } from '../llm/fallback.ts'
import { asObj, parseJsonLoose } from '../llm/json.ts'
import { JSON_RETRY_SUFFIX, rubberDuckQuestionRequest, rubberDuckSummaryRequest } from '../llm/prompts.ts'
import type { DuckPromptInput } from '../llm/prompts.ts'
import type { LLMProvider, ReplyLanguage } from '../llm/types.ts'
import { countWords } from '../voice/useSpeechRecognition.ts'

export const DUCK_MIN_QUESTIONS = 3
export const DUCK_MAX_QUESTIONS = 5
/** Explanations shorter than this get "tell me more" before any question. */
export const DUCK_MIN_EXPLAIN_WORDS = 12

export const DUCK_SAMPLE = { code: script.sampleCode, explanation: script.sampleExplanation }

export interface DuckTurn {
  question: string
  /** Short label of the gap this question probes ("empty list"). */
  gap: string
  answer: string
}

export interface DuckQuestion {
  question: string
  gap: string
  /** The model thinks no important gap is left (only honoured after DUCK_MIN_QUESTIONS). */
  done: boolean
}

export interface DuckSummary {
  score: number
  summary: string
  gaps: { gap: string; resolved: boolean }[]
}

export interface DuckContext {
  explanation: string
  code: string
  turns: DuckTurn[]
  language: ReplyLanguage
  /** Excerpts from the student's attached notes / assignment that match their explanation. */
  material?: string
}

/** Where an answer came from (shown in the Under the hood drawer). */
export type DuckSource = 'ai' | 'scripted'

export const DUCK_LINES = {
  intro: "I'm your rubber duck. Explain your code or your answer to me out loud, step by step. I'll only ask questions.",
  more: 'Tell me a bit more. What does it do, step by step, and why?',
  startQuestions: "Okay, I've got it. Now a few questions.",
  noisy: "Sorry, it's a bit noisy. Can you say that again, closer to the mic?",
  offerTyping: "I'm still having trouble hearing you. You can type instead.",
  silence: "Take your time. Tap the mic when you're ready.",
  error: 'Sorry, something went wrong on my side. Tap the mic to try again.',
  noFix: "I won't give you the fix. That's your job, and you're closer than you think.",
} as const

function promptInput(ctx: DuckContext): DuckPromptInput {
  return {
    explanation: ctx.explanation,
    code: ctx.code || undefined,
    material: ctx.material || undefined,
    turns: ctx.turns,
    minQuestions: DUCK_MIN_QUESTIONS,
    maxQuestions: DUCK_MAX_QUESTIONS,
  }
}

/** True when the real provider failed and llm/fallback.ts answered from the demo provider instead. */
function fellBack(provider: LLMProvider): boolean {
  return provider.id !== 'demo' && getFallbackNote() !== null
}

/** provider.answer() asking for JSON; parse loosely, retry once with the JSON reminder. */
async function answerJson<T>(
  provider: LLMProvider,
  req: { message: string; context: string },
  language: ReplyLanguage,
  validate: (v: unknown) => T | null,
): Promise<{ value: T | null; text: string }> {
  let text = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    const context = attempt === 0 ? req.context : req.context + JSON_RETRY_SUFFIX
    text = await provider.answer({ message: req.message, context, language })
    if (fellBack(provider)) return { value: null, text: '' }
    const parsed = parseJsonLoose(text)
    const value = parsed === undefined ? null : validate(parsed)
    if (value !== null) return { value, text }
  }
  return { value: null, text }
}

/** Longest gap / concept name kept (words). The prompt asks for at most 4; models sometimes send a sentence. */
export const MAX_CONCEPT_WORDS = 4
const NAME_FILLER = new Set(['the', 'a', 'an', 'your', 'their', 'its', 'of', 'in', 'on', 'for', 'when', 'what', 'how', 'if', 'with', 'and'])

/**
 * A short Mastery Map name from a gap label: drops quotes, a trailing clause after ":" / "—" / "(" and
 * leading or trailing filler words, then keeps at most MAX_CONCEPT_WORDS words.
 * "Duplicate items appearing three or more times causing…" → "Duplicate items appearing three".
 */
export function shortConceptName(label: string): string {
  const head = label.replace(/["“”‘’`]/g, '').split(/[:;—–(\n]|\s-\s/)[0].replace(/[.,!?]+$/g, '').trim()
  const words = head.split(/\s+/).filter(Boolean)
  while (words.length && NAME_FILLER.has(words[0].toLowerCase())) words.shift()
  const kept = words.slice(0, MAX_CONCEPT_WORDS)
  while (kept.length > 1 && NAME_FILLER.has(kept[kept.length - 1].toLowerCase())) kept.pop()
  return kept.join(' ')
}

function validateQuestion(v: unknown): DuckQuestion | null {
  const o = asObj(v)
  if (!o) return null
  const question = typeof o.question === 'string' ? o.question.trim() : ''
  if (!question) return null
  const gap = typeof o.gap === 'string' ? shortConceptName(o.gap) : ''
  return { question, gap: gap || 'reasoning', done: o.done === true }
}

function validateSummary(v: unknown): DuckSummary | null {
  const o = asObj(v)
  if (!o) return null
  const score = Math.round(Number(o.score))
  const summary = typeof o.summary === 'string' ? o.summary.trim() : ''
  if (!Number.isFinite(score) || !summary) return null
  const gaps = Array.isArray(o.gaps)
    ? o.gaps
        .map((g) => asObj(g))
        .filter((g): g is Record<string, unknown> => !!g && typeof g.gap === 'string')
        .map((g) => ({ gap: shortConceptName(String(g.gap)), resolved: g.resolved === true }))
        .filter((g) => g.gap)
    : []
  return { score: Math.min(5, Math.max(1, score)), summary, gaps }
}

/** Last question sentence of a free-text reply (when the model ignored the JSON instruction). */
function questionFromText(text: string): string | null {
  const qs = text.replace(/\s+/g, ' ').match(/[^.?!]*\?/g)
  return qs?.length ? qs[qs.length - 1].trim() : null
}

// ---------- scripted (demo / fallback) ----------

/** Next question from the bank: keyword matches on the explanation + code first, then generic ones. */
export function scriptedQuestion(ctx: DuckContext): DuckQuestion {
  const text = `${ctx.explanation}\n${ctx.code}`.toLowerCase()
  const askedGaps = new Set(ctx.turns.map((t) => t.gap))
  const unused = script.questions.filter((q) => !askedGaps.has(q.gap))
  const matched = unused.filter((q) => q.match && new RegExp(q.match, 'i').test(text))
  const pick = matched[0] ?? unused.find((q) => !q.match) ?? unused[0] ?? script.questions[0]
  const asked = ctx.turns.length + 1
  return { question: pick.question, gap: pick.gap, done: asked >= DUCK_MIN_QUESTIONS + 1 }
}

const DONT_KNOW = /\b(don'?t know|no idea|not sure|pata nahi|pata nahin|maloom nahi|gottilla|gothilla|gottilla|idk)\b/i
const REASONING = /\b(because|since|so|if|then|when|check|otherwise|else|means|kyunki|isliye|agar|toh|aadre|yaakandre|andre)\b/i

/** Was this answer real reasoning about the gap? */
export function answerCloses(answer: string): boolean {
  const a = answer.trim()
  return countWords(a) >= 8 && !DONT_KNOW.test(a) && REASONING.test(a)
}

export function scriptedSummary(ctx: DuckContext): DuckSummary {
  const gaps = ctx.turns.map((t) => ({ gap: t.gap, resolved: answerCloses(t.answer) }))
  const closed = gaps.filter((g) => g.resolved).length
  const score = gaps.length ? Math.min(5, Math.max(1, 1 + Math.round((4 * closed) / gaps.length))) : 1
  const open = gaps.filter((g) => !g.resolved).map((g) => g.gap)
  const summary = open.length
    ? `You reasoned through ${closed} of ${gaps.length} gaps. Still open: ${open.join(', ')}. Go back to your code and test exactly those cases.`
    : `You reasoned through all ${gaps.length} gaps yourself. Nice debugging. Now write those cases down as tests.`
  return { score, summary, gaps }
}

// ---------- public ----------

export async function nextDuckQuestion(provider: LLMProvider, ctx: DuckContext): Promise<{ value: DuckQuestion; source: DuckSource }> {
  if (provider.id === 'demo') return { value: scriptedQuestion(ctx), source: 'scripted' }
  const { value, text } = await answerJson(provider, rubberDuckQuestionRequest(promptInput(ctx)), ctx.language, validateQuestion)
  if (value) return { value, source: 'ai' }
  const q = text ? questionFromText(text) : null
  if (q) return { value: { question: q, gap: 'reasoning', done: false }, source: 'ai' }
  return { value: scriptedQuestion(ctx), source: 'scripted' }
}

export async function summarizeDuck(provider: LLMProvider, ctx: DuckContext): Promise<{ value: DuckSummary; source: DuckSource }> {
  if (provider.id === 'demo') return { value: scriptedSummary(ctx), source: 'scripted' }
  const { value } = await answerJson(provider, rubberDuckSummaryRequest(promptInput(ctx)), ctx.language, validateSummary)
  return value ? { value, source: 'ai' } : { value: scriptedSummary(ctx), source: 'scripted' }
}

/** "3 out of 5. <summary>" */
export function summarySpeech(s: DuckSummary): string {
  return `${s.score} out of 5. ${s.summary}`
}
