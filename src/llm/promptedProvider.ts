import {
  parseJsonLoose,
  validateAttempt,
  validateBuildPlan,
  validateExplainBack,
  validateHonesty,
  validateSolution,
  validateTeachPlan,
  validateTeachStep,
  validateVivaPlan,
  validateVivaScore,
} from './json.ts'
import * as P from './prompts.ts'
import type { ChatPrompt } from './prompts.ts'
import { LLMError } from './types.ts'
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

export interface ChatOptions {
  json: boolean
  /** Best-effort call: one try on the main model, no retries or fallback models (e.g. transcript cleanup). */
  quick?: boolean
}

/**
 * Shared task logic for real LLM providers. Subclasses only implement `chat()`.
 * Structured calls ask for JSON, parse defensively and retry once on a bad reply.
 */
export abstract class PromptedProvider implements LLMProvider {
  abstract readonly id: LLMProvider['id']
  abstract readonly label: string

  protected abstract chat(prompt: ChatPrompt, options: ChatOptions): Promise<string>

  private async json<T>(prompt: ChatPrompt, validate: (v: unknown) => T | null): Promise<T> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const p = attempt === 0 ? prompt : { ...prompt, user: prompt.user + P.JSON_RETRY_SUFFIX }
      const raw = await this.chat(p, { json: true })
      const parsed = parseJsonLoose(raw)
      const value = parsed === undefined ? null : validate(parsed)
      if (value !== null) return value
    }
    throw new LLMError('bad-response', "The AI's reply didn't make sense to me. Please try again.")
  }

  private async text(prompt: ChatPrompt, quick = false): Promise<string> {
    const raw = (await this.chat(prompt, { json: false, quick })).trim()
    if (!raw) throw new LLMError('bad-response', 'The AI sent an empty reply. Please try again.')
    return raw
  }

  teach(req: TeachRequest): Promise<TeachPlan> {
    return this.json(P.teachPlanPrompt(req), validateTeachPlan)
  }

  reexplain(req: ReexplainRequest): Promise<TeachStep> {
    return this.json(P.reexplainPrompt(req), validateTeachStep)
  }

  build(req: BuildRequest): Promise<BuildPlan> {
    return this.json(P.buildProjectPrompt(req), validateBuildPlan)
  }

  followUp(req: FollowUpRequest): Promise<string> {
    return this.text(P.followUpPrompt(req))
  }

  solve(req: SolveRequest): Promise<Solution> {
    return this.json(P.solvePrompt(req), validateSolution(req.style))
  }

  checkAttempt(req: AttemptRequest): Promise<AttemptFeedback> {
    return this.json(P.checkAttemptPrompt(req), validateAttempt)
  }

  scoreExplanation(req: ExplainBackRequest): Promise<ExplainBackScore> {
    return this.json(P.explainBackPrompt(req), validateExplainBack)
  }

  async guidingQuestion(req: ExplainBackRequest): Promise<string> {
    return (await this.text(P.guidingQuestionPrompt(req))).replace(/^["“]|["”]$/g, '')
  }

  answer(req: AnswerRequest): Promise<string> {
    return this.text(P.answerPrompt(req))
  }

  async neutralize(req: NeutralizeRequest): Promise<string> {
    return (await this.text(P.neutralizePrompt(req))).replace(/^["“]|["”]$/g, '')
  }

  judgeHonesty(req: JudgeRequest): Promise<HonestyVerdict> {
    return this.json(P.judgeHonestyPrompt(req), validateHonesty)
  }

  vivaExtract(req: VivaExtractRequest): Promise<VivaPlan> {
    return this.json(P.vivaExtractPrompt(req), validateVivaPlan)
  }

  async vivaScore(req: VivaScoreRequest): Promise<VivaScore> {
    const s = await this.json(P.vivaScorePrompt(req), validateVivaScore)
    // Enforce the spec: exactly one follow-up, only for a score of 3.
    return s.score === 3 && !req.isFollowUp ? s : { ...s, followUp: '' }
  }

  async cleanupTranscript(req: CleanupRequest): Promise<string> {
    try {
      const out = (await this.text(P.cleanupPrompt(req), true)).replace(/^["“]|["”]$/g, '')
      // Guard against the model answering instead of cleaning.
      return out.length > req.text.length * 1.5 + 20 ? req.text : out
    } catch {
      return req.text // cleanup is best-effort
    }
  }

  async testConnection(): Promise<string> {
    const reply = await this.text(P.testConnectionPrompt())
    return `Connected to ${this.label}. Model replied: “${reply.slice(0, 40)}”`
  }
}
