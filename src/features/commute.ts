/**
 * COMMUTE MODE logic: audio-only revision of the Scheduler's next concepts (getNextSession({ type: 'commute' })).
 * For each concept: one spoken explain-back question → the student answers by voice → score 1–5 →
 * recordExplainBack (Mastery Map + Scheduler). Both AI calls go through ask.ts (Gemini → backup → offline);
 * with no AI at all a built-in question and a simple keyword score keep it working with zero keys.
 */
import { askJson } from '../llm/ask.ts'
import type { AskResult } from '../llm/ask.ts'
import { asObj, validateExplainBack } from '../llm/json.ts'
import { commuteQuestionPrompt, explainBackPrompt } from '../llm/prompts.ts'
import type { ExplainBackScore, ReplyLanguage } from '../llm/types.ts'
import type { MasteryEntry } from '../store/repo.ts'
import { countWords } from '../voice/useSpeechRecognition.ts'
import { askStepResult, logStep } from './pipelineLog.ts'
import type { StepResult } from './pipelineLog.ts'

export interface CommuteQuestion {
  question: string
  keyConcept: string
}

/** Spoken lines (not LLM prompts). */
export const COMMUTE_LINES = {
  intro: (n: number, names: string[]) =>
    `Commute mode. ${n === 1 ? 'One concept' : `${n} concepts`} today: ${names.join(', ')}. ` +
    'Answer out loud. Say next to skip, repeat to hear it again, slower, or stop.',
  empty: "You haven't learned any concepts yet. Ask a doubt and explain it back first, then commute mode can revise it with you.",
  more: 'Say a little more. What is it, and why does it matter?',
  silence: "Take your time. Tap the mic when you're ready.",
  stopped: 'Paused. Tap resume when you want to continue.',
  skipped: 'Okay, skipping that one.',
  done: (n: number, avg: number | null) =>
    avg === null ? 'That was the last one. See you on the next ride!' : `That's all ${n}. Average ${avg} out of 5. Well done, see you on the next ride!`,
} as const

/** Built-in question when no AI is set up (or every AI failed). */
export function offlineQuestion(c: Pick<MasteryEntry, 'name' | 'keyConcept'>): CommuteQuestion {
  return {
    question: `In your own words: what is ${c.name}, and why does it matter?`,
    keyConcept: c.keyConcept || c.name,
  }
}

const STOP_WORDS = new Set(
  'the a an of to in on and or is are was be it its this that for with as by why how what does do your you their from into'.split(' '),
)

function contentWords(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 2 && !STOP_WORDS.has(w))
}

/** Rough score with no AI: answer length plus how many of the concept's words it uses. */
export function offlineScore(answer: string, c: { name: string; keyConcept: string }): ExplainBackScore {
  const target = [...new Set(contentWords(`${c.name} ${c.keyConcept}`))]
  const said = new Set(contentWords(answer))
  const hit = target.filter((w) => said.has(w)).length
  const words = countWords(answer)
  const ratio = target.length ? hit / target.length : 0
  const score = Math.max(1, Math.min(5, 1 + (words >= 15 ? 1 : 0) + (words >= 30 ? 1 : 0) + Math.round(ratio * 2)))
  return {
    score,
    gotRight: score >= 3 ? 'You explained the main idea in your own words.' : 'Good try, you started on the idea.',
    toAdd: c.keyConcept ? `Remember: ${c.keyConcept}` : '',
    keyConcept: c.keyConcept,
    offTopic: false,
    guidingQuestion: '',
  }
}

function logAsk(requestId: string, kind: 'llm' | 'score', label: string, input: string, r: AskResult<unknown>, output: string) {
  const res: StepResult =
    r.offline && !r.attempts.length
      ? { status: 'ok', provider: 'Built-in (no AI set up)', output }
      : { ...askStepResult(r), output }
  logStep(requestId, kind, label, { input, ms: r.ms, ...res })
}

export async function commuteQuestion(
  c: MasteryEntry,
  language: ReplyLanguage,
  requestId: string,
  signal?: AbortSignal,
): Promise<CommuteQuestion> {
  const p = commuteQuestionPrompt({ concept: c.name, keyConcept: c.keyConcept, language })
  const r = await askJson(
    { prompt: p.user, system: p.system, json: true, temperature: p.temperature, language, timeoutMs: 12_000, tag: 'commute: question', signal },
    (raw) => {
      const o = asObj(raw)
      const question = typeof o?.question === 'string' ? o.question.trim() : ''
      if (!question) throw new Error('no question')
      return { question, keyConcept: typeof o?.keyConcept === 'string' && o.keyConcept.trim() ? o.keyConcept.trim() : c.keyConcept || c.name }
    },
    { offline: () => offlineQuestion(c) },
  )
  logAsk(requestId, 'llm', 'AI question · weak concept', c.name, r, r.data.question)
  return r.data
}

export async function commuteScore(
  c: MasteryEntry,
  q: CommuteQuestion,
  answer: string,
  language: ReplyLanguage,
  requestId: string,
  signal?: AbortSignal,
): Promise<ExplainBackScore> {
  const p = explainBackPrompt({
    question: `Revise: ${c.name}`,
    keyConcept: q.keyConcept,
    explainBackQuestion: q.question,
    explanation: answer,
    language,
  })
  const r = await askJson(
    { prompt: p.user, system: p.system, json: true, temperature: p.temperature, language, timeoutMs: 15_000, tag: 'commute: score', signal },
    (raw) => {
      const v = validateExplainBack(raw)
      if (!v) throw new Error('bad score')
      return v
    },
    { offline: () => offlineScore(answer, { name: c.name, keyConcept: q.keyConcept }) },
  )
  const v = r.data
  logAsk(requestId, 'score', 'Score · explain-back (1–5)', answer, r, v.offTopic ? 'Off-topic: not scored.' : `${v.score}/5 · got: ${v.gotRight} · add: ${v.toAdd}`)
  return { ...v, keyConcept: v.keyConcept || q.keyConcept }
}
