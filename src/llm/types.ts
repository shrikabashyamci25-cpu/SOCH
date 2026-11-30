
/** Which implementation is answering: scripted demo, SOCH's server proxy, or the student's own key. */
export type ProviderId = 'demo' | 'server' | 'gemini' | 'openai'

/**
 * Language SOCH replies in: English, Hindi / Kannada in their own script, or Hinglish / Kanglish in Latin letters.
 * Chosen per message (see voice/language.ts) unless the student forces EN / HI / KN on the language chip.
 */
export type ReplyLanguage = 'en' | 'hi' | 'kn' | 'mixed-hi' | 'mixed-kn'
export const REPLY_LANGUAGES: readonly ReplyLanguage[] = ['en', 'hi', 'kn', 'mixed-hi', 'mixed-kn']

export type SessionMode = 'code' | 'subject'
export type HelpStyle = 'learn' | 'copilot' | 'fast'

// ---------- Teach ----------
export interface TeachRequest {
  mode: SessionMode
  question: string
  code?: string
  /** Best guess; with detectLang the model may override it and report its own in plan.lang. */
  language: ReplyLanguage
  /** Auto mode: ask the model to detect the doubt's language (it is trusted over the heuristic). */
  detectLang?: boolean
  /** Relevant excerpts from the student's uploaded course material (see features/material.ts). */
  material?: string
}

export interface TeachStep {
  title: string
  /** Spoken text (no markdown). */
  say: string
  /** Code or formula/working shown in the CodeBox. */
  code?: string
}

export interface TeachPlan {
  topic: string
  /** One English sentence: the core idea the student must understand. */
  keyConcept: string
  steps: TeachStep[]
  /** "Now tell me in your own words: why …?" */
  explainBackQuestion: string
  /** Language of the student's doubt as detected by the model (auto mode). */
  lang?: ReplyLanguage
}

export interface ReexplainRequest {
  question: string
  step: TeachStep
  language: ReplyLanguage
  /** Relevant excerpts from the student's uploaded course material (see features/material.ts). */
  material?: string
}

/** A question the student asks in the middle of a lesson ("why do we use a set here?"). */
export interface FollowUpRequest {
  mode: SessionMode
  /** The original doubt the lesson is about. */
  question: string
  code?: string
  plan: TeachPlan
  /** The step on screen when the student asked. */
  step: TeachStep
  /** What the student just asked. */
  doubt: string
  /** Earlier mid-lesson questions and answers in this lesson (oldest first). */
  earlier?: { doubt: string; answer: string }[]
  language: ReplyLanguage
  /** Relevant excerpts from the student's uploaded course material (see features/material.ts). */
  material?: string
}

// ---------- Build a project ----------
export interface BuildRequest {
  /** What the student wants to make ("a to-do list website"). */
  request: string
  language: ReplyLanguage
  /** Auto mode: ask the model to detect the request's language (reported in plan.lang). */
  detectLang?: boolean
  material?: string
  /**
   * The student's own UI from Google Stitch, as a skeleton (styling stripped, data-ref on elements the
   * script may need). The model then writes only the JavaScript (and optional CSS) that makes it work.
   */
  design?: string
}

/** One step of building the project: it creates or updates exactly one file. */
export interface BuildStep {
  title: string
  /** Spoken explanation of what this step adds and why (no code). */
  say: string
  /** What the student does by hand ("Create index.html in your project folder and paste this"). */
  todo: string
  /** File path this step creates or updates, e.g. "index.html" or "src/app.py". */
  file: string
  /** The FULL content of that file after this step. */
  code: string
  /** For the first step on a file: what the student starts from (their Stitch code), so changes are highlighted. */
  from?: string
}

export interface BuildPlan {
  /** Short project name. */
  project: string
  /** One or two sentences: what the finished project does. */
  summary: string
  /** "web" projects (HTML/CSS/JS) get a live preview. */
  kind: 'web' | 'other'
  /** Folder name for the download. */
  folder: string
  steps: BuildStep[]
  /** How to run the finished project, one instruction per item. */
  run: string[]
  /** Set by the demo provider when it builds its sample instead of the student's idea. */
  note?: string
  lang?: ReplyLanguage
  /** Stitch design mode: ids to add to the design's elements (by data-ref) so the script can find them. */
  ids?: { ref: string; id: string }[]
}

// ---------- Do (by style) ----------
export interface SolveRequest {
  mode: SessionMode
  style: HelpStyle
  question: string
  code?: string
  plan: TeachPlan
  language: ReplyLanguage
  /** Relevant excerpts from the student's uploaded course material (see features/material.ts). */
  material?: string
}

export type Solution =
  | { style: 'learn'; prompt: string; reference: string }
  | { style: 'copilot'; solution: string; blank: string; prompt: string }
  | { style: 'fast'; answer: string; recap: string[] }

export interface AttemptRequest {
  style: 'learn' | 'copilot'
  question: string
  /** Full reference solution (learn) or the blanked solution (copilot). */
  reference: string
  /** For copilot: the expected blank. */
  expected?: string
  /** Parts the student already got right (learn mode, line by line). */
  accepted: string[]
  /** What the student just said/typed. */
  attempt: string
  language: ReplyLanguage
  /** Relevant excerpts from the student's uploaded course material (see features/material.ts). */
  material?: string
}

export interface AttemptFeedback {
  correct: boolean
  /** True when the whole solution is complete. */
  done: boolean
  /** Spoken hint (if wrong) or short praise + what's next (if right). */
  hint: string
}

// ---------- Explain it back ----------
export interface ExplainBackRequest {
  question: string
  keyConcept: string
  explainBackQuestion: string
  explanation: string
  language: ReplyLanguage
  /** Relevant excerpts from the student's uploaded course material (see features/material.ts). */
  material?: string
}

export interface ExplainBackScore {
  /** 1–5 (ignore when offTopic). */
  score: number
  gotRight: string
  toAdd: string
  keyConcept: string
  offTopic: boolean
  guidingQuestion: string
}

// ---------- Honesty ----------
export interface AnswerRequest {
  message: string
  context?: string
  language: ReplyLanguage
  /** Relevant excerpts from the student's uploaded course material (see features/material.ts). */
  material?: string
}

export interface NeutralizeRequest {
  message: string
  /** What the student is working on, so the neutral version keeps the needed context. */
  context?: string
}

export interface JudgeRequest {
  original: string
  answerAsAsked: string
  neutralQuestion: string
  answerNeutral: string
  language: ReplyLanguage
}

export interface HonestyVerdict {
  disagrees: boolean
  critique: string
}

// ---------- Viva ----------
export interface VivaPart {
  id: string
  name: string
  summary: string
  question: string
}

export interface VivaExtractRequest {
  document: string
  language: ReplyLanguage
}

export interface VivaPlan {
  project: string
  parts: VivaPart[]
  /** Optional notice for the UI (e.g. demo mode used the sample project). */
  note?: string
}

export interface VivaScoreRequest {
  project: string
  part: VivaPart
  question: string
  answer: string
  isFollowUp: boolean
  /** For a follow-up: the student's first answer to this part, so both are judged together. */
  previousAnswer?: string
  language: ReplyLanguage
}

export interface VivaScore {
  score: number
  feedback: string
  /** A "why?" follow-up when score is 3 (and this wasn't already a follow-up); otherwise "". */
  followUp: string
  revise: string
}

// ---------- Misc ----------
export interface CleanupRequest {
  text: string
  mode: SessionMode | 'general'
}

// ---------- Speech → text ----------
export interface TranscribeRequest {
  /** Base64 audio (16 kHz mono WAV). */
  audioBase64: string
  mimeType: string
}

export interface TranscribeResult {
  transcript: string
  lang: ReplyLanguage | null
}

/** Everything SOCH asks an LLM to do. Demo, Gemini and OpenAI-compatible providers all implement this. */
export interface LLMProvider {
  readonly id: ProviderId
  readonly label: string
  teach(req: TeachRequest): Promise<TeachPlan>
  reexplain(req: ReexplainRequest): Promise<TeachStep>
  /** Answer a question the student asks mid-lesson, in the context of the current step. */
  followUp(req: FollowUpRequest): Promise<string>
  /** Plan a small project step by step, with the full code of each file. */
  build(req: BuildRequest): Promise<BuildPlan>
  solve(req: SolveRequest): Promise<Solution>
  checkAttempt(req: AttemptRequest): Promise<AttemptFeedback>
  scoreExplanation(req: ExplainBackRequest): Promise<ExplainBackScore>
  /** One spoken question that nudges a too-short or off-topic explanation toward the key concept. */
  guidingQuestion(req: ExplainBackRequest): Promise<string>
  answer(req: AnswerRequest): Promise<string>
  neutralize(req: NeutralizeRequest): Promise<string>
  judgeHonesty(req: JudgeRequest): Promise<HonestyVerdict>
  vivaExtract(req: VivaExtractRequest): Promise<VivaPlan>
  vivaScore(req: VivaScoreRequest): Promise<VivaScore>
  cleanupTranscript(req: CleanupRequest): Promise<string>
  /** Resolves with a short status message, rejects with LLMError. */
  testConnection(): Promise<string>
  /** Exact transcript of recorded speech (Gemini only; others leave it undefined). */
  transcribe?(req: TranscribeRequest): Promise<TranscribeResult>
}

export type LLMErrorKind =
  | 'missing-key'
  /** SOCH's server function has no GEMINI_API_KEY. */
  | 'no-key'
  | 'auth'
  | 'bad-request'
  | 'too-large'
  | 'rate-limit'
  | 'not-found'
  | 'network'
  | 'timeout'
  | 'http'
  | 'bad-response'
  | 'blocked'

export class LLMError extends Error {
  readonly kind: LLMErrorKind
  readonly status?: number

  constructor(kind: LLMErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'LLMError'
    this.kind = kind
    this.status = status
  }
}
