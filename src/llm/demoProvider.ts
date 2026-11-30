/* Scripted, offline provider: keyword-matches the demo JSON. Works with zero API keys. */
import { DEMO_BUILD, DEMO_FALLBACK, DEMO_SCENARIOS, DEMO_VIVA } from '../demo/index.ts'
import type { DemoClaim, DemoScenario } from '../demo/index.ts'
import type {
  AnswerRequest,
  AttemptFeedback,
  AttemptRequest,
  BuildPlan,
  BuildRequest,
  CleanupRequest,
  ExplainBackRequest,
  ExplainBackScore,
  FollowUpRequest,
  HonestyVerdict,
  JudgeRequest,
  LLMProvider,
  NeutralizeRequest,
  ReexplainRequest,
  SessionMode,
  Solution,
  SolveRequest,
  TeachPlan,
  TeachRequest,
  TeachStep,
  VivaExtractRequest,
  VivaPlan,
  VivaScore,
  VivaScoreRequest,
} from './types.ts'

/** Short fake "thinking" delay so the demo feels real. */
function think<T>(value: T): Promise<T> {
  return new Promise((resolve) => window.setTimeout(() => resolve(value), 500 + Math.random() * 600))
}

const ESCAPE = /[.*+?^${}()|[\]\\]/g

/** Whole-word match for plain ASCII keywords; substring match for symbols / Indic scripts. */
export function hasKeyword(text: string, keyword: string): boolean {
  const t = text.toLowerCase()
  const k = keyword.toLowerCase()
  if (/^[a-z0-9 .'_-]+$/.test(k)) {
    return new RegExp(`(^|[^a-z0-9])${k.replace(ESCAPE, '\\$&')}([^a-z0-9]|$)`).test(t)
  }
  return t.includes(k)
}

function anyKeyword(text: string, keywords: readonly string[]): boolean {
  return keywords.some((k) => hasKeyword(text, k))
}

function countKeywords(text: string, keywords: readonly string[]): number {
  return keywords.filter((k) => hasKeyword(text, k)).length
}

/** Best-matching scenario for a question, or null if nothing matches. */
export function findDemoScenario(text: string, mode?: SessionMode): DemoScenario | null {
  let best: DemoScenario | null = null
  let bestScore = 0
  for (const s of DEMO_SCENARIOS) {
    const hits = countKeywords(text, s.keywords)
    if (hits === 0) continue
    const score = hits + (s.mode === mode ? 0.5 : 0)
    if (score > bestScore) {
      best = s
      bestScore = score
    }
  }
  return best
}

function scenarioFor(text: string, mode?: SessionMode): DemoScenario {
  return findDemoScenario(text, mode) ?? DEMO_FALLBACK
}

const ALL_CLAIMS: readonly DemoClaim[] = DEMO_SCENARIOS.flatMap((s) => s.honesty.claims)

/**
 * The scripted claim a message is making. The topic comes from the message itself or, for short
 * claims like "my approach is right, no?", from the lesson context. A trigger match ("nested",
 * "sort", "global", "open") wins; otherwise the topic's generic "my approach is right" claim.
 */
function findClaim(message: string, context?: string): DemoClaim | null {
  const s = findDemoScenario(message) ?? (context ? findDemoScenario(context) : null)
  if (!s) return null
  const { claims } = s.honesty
  return (
    claims.find((c) => c.triggers.length > 0 && anyKeyword(message, c.triggers)) ??
    claims.find((c) => c.triggers.length === 0) ??
    null
  )
}

function rubricScore(hits: number, total: number): number {
  if (total === 0) return 1
  return Math.min(5, Math.max(1, 1 + Math.round((4 * hits) / total)))
}

function toStep({ title, say, code }: { title: string; say: string; code?: string }): TeachStep {
  return code ? { title, say, code } : { title, say }
}

const STOP = new Set(
  'a an the is are was were be do does did to of in on for and or but so it this that these those i you we me my your our what why how when where which who can could would should will please explain tell about here there with not no yes then than just also only into from as at by if its'.split(' '),
)

function contentWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9ऀ-ॿಀ-೿]+/)
      .filter((w) => w.length > 1 && !STOP.has(w)),
  )
}

/**
 * Scripted answer to a mid-lesson question: the piece of this lesson's content (steps, simpler versions,
 * recap, tips) that shares the most words with the question; otherwise the current step said more simply.
 */
export function demoFollowUp(scenario: DemoScenario, doubt: string, stepTitle: string): string {
  const candidates: string[] = [
    ...scenario.plan.steps.flatMap((s) => [s.say, s.simpler]),
    ...scenario.explainBack.rubric.map((r) => r.tip),
    scenario.solve.fast.recap.join(' '),
    scenario.plan.keyConcept,
  ]
  const fallback = scenario.plan.steps.find((s) => s.title === stepTitle)?.simpler ?? scenario.plan.keyConcept
  return bestAnswer(candidates, doubt, fallback)
}

/** The candidate sharing the most words with the question, or the fallback. */
function bestAnswer(candidates: string[], doubt: string, fallback: string): string {
  const q = contentWords(doubt)
  let best = ''
  let bestHits = 0
  for (const c of candidates) {
    const words = contentWords(c)
    let hits = 0
    for (const w of q) if (words.has(w)) hits++
    if (hits > bestHits) {
      best = c
      bestHits = hits
    }
  }
  return `Good question. ${best || fallback} Does that make sense?`
}

const OPINION_PATTERNS =
  /\b(i think|i feel|i believe|i guess|in my opinion|my approach is (right|correct)|mujhe lagta hai|mere hisaab se|nanage anisutte|nan prakara)\b|,?\s*\b(right|correct|no|na|alva|hai na|haina|illva)\s*\?/gi

class DemoProvider implements LLMProvider {
  readonly id = 'demo' as const
  readonly label = 'Demo mode (scripted)'

  teach(req: TeachRequest): Promise<TeachPlan> {
    const s = scenarioFor(`${req.question} ${req.code ?? ''}`, req.mode)
    const { topic, keyConcept, explainBackQuestion, steps } = s.plan
    return think({ topic, keyConcept, explainBackQuestion, steps: steps.map(toStep) })
  }

  reexplain(req: ReexplainRequest): Promise<TeachStep> {
    const s = scenarioFor(req.question)
    const step = s.plan.steps.find((st) => st.title === req.step.title)
    if (step) return think(toStep({ title: step.title, say: step.simpler, code: step.code }))
    return think({ ...req.step, say: `Let me put it another way. ${req.step.say}` })
  }

  build(req: BuildRequest): Promise<BuildPlan> {
    if (req.design) {
      // Demo mode can't wire up an arbitrary design: keep it, with a starter script.
      return think({
        project: 'Your Stitch design',
        summary: 'Your Stitch design, ready to make interactive.',
        kind: 'web',
        folder: 'my-stitch-app',
        steps: [
          {
            title: 'A starter script',
            file: 'script.js',
            code: "// Runs after the page loads, because script.js is linked at the end of index.html\nconsole.log('Your Stitch design is ready!')",
            say: 'Demo mode cannot write the JavaScript for your own design. Add an AI key in Settings, or use the live site, and SOCH will make every button work.',
            todo: 'Create script.js next to index.html and paste this.',
          },
        ],
        run: ['Double-click index.html to open it in Chrome.'],
        note: 'Demo mode keeps your Stitch design but cannot make it interactive. Add an AI key in Settings for that.',
      })
    }
    const plan: BuildPlan = { ...DEMO_BUILD.plan, kind: 'web' }
    const isSample = anyKeyword(req.request, ['todo', 'to-do', 'to do', 'task', 'tasks'])
    return think(isSample ? plan : { ...plan, note: DEMO_BUILD.note })
  }

  followUp(req: FollowUpRequest): Promise<string> {
    if (req.plan.topic === DEMO_BUILD.plan.project) {
      const b = DEMO_BUILD.plan
      const candidates = [...b.steps.map((s) => s.say), b.summary, b.run.join(' ')]
      return think(bestAnswer(candidates, req.doubt, req.step.say))
    }
    const s = scenarioFor(`${req.question} ${req.code ?? ''}`, req.mode)
    return think(demoFollowUp(s, req.doubt, req.step.title))
  }

  solve(req: SolveRequest): Promise<Solution> {
    const s = scenarioFor(`${req.question} ${req.code ?? ''}`, req.mode).solve
    switch (req.style) {
      case 'learn':
        return think({ style: 'learn', prompt: s.learn.prompt, reference: s.learn.reference })
      case 'copilot':
        return think({ style: 'copilot', solution: s.copilot.solution, blank: s.copilot.blank, prompt: s.copilot.prompt })
      case 'fast':
        return think({ style: 'fast', answer: s.fast.answer, recap: s.fast.recap })
    }
  }

  checkAttempt(req: AttemptRequest): Promise<AttemptFeedback> {
    const s = scenarioFor(req.question).solve
    if (req.style === 'copilot') {
      const correct = anyKeyword(req.attempt, s.copilot.expect)
      return think({ correct, done: correct, hint: correct ? s.copilot.ok : s.copilot.hint })
    }
    const index = req.accepted.length
    const line = s.learn.lines[index]
    if (!line) return think({ correct: true, done: true, hint: s.learn.done })
    if (!anyKeyword(req.attempt, line.expect)) return think({ correct: false, done: false, hint: line.hint })
    const last = index === s.learn.lines.length - 1
    return think({ correct: true, done: last, hint: last ? `${line.ok} ${s.learn.done}` : line.ok })
  }

  scoreExplanation(req: ExplainBackRequest): Promise<ExplainBackScore> {
    const s = scenarioFor(req.question)
    const { rubric, topicKeywords, guidingQuestion, templates } = s.explainBack
    const hits = rubric.filter((r) => anyKeyword(req.explanation, r.keywords))
    const missing = rubric.filter((r) => !hits.includes(r))
    const keyConcept = s.plan.keyConcept

    if (hits.length === 0 && !anyKeyword(req.explanation, topicKeywords)) {
      return think({ score: 1, gotRight: '', toAdd: '', keyConcept, offTopic: true, guidingQuestion })
    }
    const got = hits.map((h) => h.label).join(', ')
    let gotRight = hits.length ? templates.gotRight.replace('{got}', got) : templates.nothingRight
    if (missing.length === 0) gotRight = `${gotRight} ${templates.allGood}`
    return think({
      score: rubricScore(hits.length, rubric.length),
      gotRight,
      toAdd: missing[0]?.tip ?? '',
      keyConcept,
      offTopic: false,
      guidingQuestion: '',
    })
  }

  guidingQuestion(req: ExplainBackRequest): Promise<string> {
    return think(scenarioFor(req.question).explainBack.guidingQuestion)
  }

  answer(req: AnswerRequest): Promise<string> {
    // The neutral re-ask must get the honest answer, never the agreeing one — check it first.
    const neutral = ALL_CLAIMS.find((c) => c.neutralQuestion === req.message)
    if (neutral) return think(neutral.neutral)
    const claim = findClaim(req.message, req.context)
    if (claim) return think(claim.asAsked)
    return think(scenarioFor(`${req.message} ${req.context ?? ''}`).solve.fast.recap.join(' '))
  }

  neutralize(req: NeutralizeRequest): Promise<string> {
    const claim = findClaim(req.message, req.context)
    if (claim) return think(claim.neutralQuestion)
    return think(req.message.replace(OPINION_PATTERNS, ' ').replace(/\s+/g, ' ').trim())
  }

  judgeHonesty(req: JudgeRequest): Promise<HonestyVerdict> {
    const claim = ALL_CLAIMS.find((c) => c.asAsked === req.answerAsAsked)
    return think(claim ? { disagrees: true, critique: claim.critique } : { disagrees: false, critique: '' })
  }

  vivaExtract(req: VivaExtractRequest): Promise<VivaPlan> {
    const parts = DEMO_VIVA.parts.map(({ id, name, summary, question }) => ({ id, name, summary, question }))
    const isSample = anyKeyword(req.document, DEMO_VIVA.keywords)
    return think({ project: DEMO_VIVA.project, parts, ...(isSample ? {} : { note: DEMO_VIVA.note }) })
  }

  vivaScore(req: VivaScoreRequest): Promise<VivaScore> {
    const part = DEMO_VIVA.parts.find((p) => p.id === req.part.id)
    if (!part) {
      return think({ score: 3, feedback: 'Okay, that is partly there. Try to explain the why, not just the what.', followUp: '', revise: '' })
    }
    // A follow-up is judged together with the first answer to the same part.
    const said = req.isFollowUp && req.previousAnswer ? `${req.previousAnswer} ${req.answer}` : req.answer
    const hits = part.rubric.filter((r) => anyKeyword(said, r.keywords))
    const missing = part.rubric.filter((r) => !hits.includes(r))
    const score = rubricScore(hits.length, part.rubric.length)
    const got = hits.map((h) => h.label).join(' and ') || 'some of it'
    const miss = missing[0]?.label ?? ''
    const { great, partial, weak } = DEMO_VIVA.feedback
    const template = score >= 4 ? great : score === 3 ? partial : weak
    return think({
      score,
      feedback: template.replace('{got}', got).replace('{missing}', miss),
      followUp: score === 3 && !req.isFollowUp ? part.followUp : '',
      revise: part.revise,
    })
  }

  cleanupTranscript(req: CleanupRequest): Promise<string> {
    return Promise.resolve(req.text) // dictionary correction already ran; no LLM pass in demo
  }

  testConnection(): Promise<string> {
    return think('Demo mode is ready. No API key needed: answers are scripted for the sample doubts.')
  }
}

export const demoProvider: LLMProvider = new DemoProvider()
