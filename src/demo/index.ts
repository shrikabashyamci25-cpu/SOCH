/* Typed access to the scripted demo content. Assigning the JSON to these types makes the build check its shape. */
import codeDuplicates from './code-duplicates.json'
import codeCPointers from './code-c-pointers.json'
import subjectThevenin from './subject-thevenin.json'
import fallbackJson from './demo-fallback.json'
import vivaJson from './viva-agrivision.json'
import progressJson from './progress-8weeks.json'
import buildJson from './build-todo.json'
import type { BuildPlan } from '../llm/types.ts'

export interface DemoStep {
  title: string
  say: string
  /** Used when the student says "wait / why / samajh nahi aaya". */
  simpler: string
  code?: string
}

export interface DemoLine {
  expect: string[]
  hint: string
  ok: string
}

export interface DemoRubricItem {
  label: string
  keywords: string[]
  tip: string
}

export interface DemoScenario {
  id: string
  /** "code" | "subject" | "any" */
  mode: string
  title: string
  languageMix: string
  sampleQuestion: string
  sampleCode: string
  keywords: string[]
  plan: {
    topic: string
    keyConcept: string
    explainBackQuestion: string
    steps: DemoStep[]
  }
  solve: {
    learn: { prompt: string; reference: string; lines: DemoLine[]; done: string }
    copilot: { solution: string; blank: string; prompt: string; expect: string[]; hint: string; ok: string }
    fast: { answer: string; recap: string[] }
  }
  explainBack: {
    rubric: DemoRubricItem[]
    topicKeywords: string[]
    guidingQuestion: string
    templates: { gotRight: string; nothingRight: string; allGood: string }
  }
  honesty: {
    /** First claim whose trigger appears wins; a claim with no triggers is the topic's generic fallback. */
    claims: DemoClaim[]
  }
}

/** A scripted wrong claim: the as-asked answer agrees, the neutral answer doesn't. */
export interface DemoClaim {
  triggers: string[]
  sample: string
  asAsked: string
  neutralQuestion: string
  neutral: string
  critique: string
}

export interface DemoVivaPart {
  id: string
  name: string
  summary: string
  question: string
  followUp: string
  rubric: { label: string; keywords: string[] }[]
  revise: string
}

export interface DemoViva {
  project: string
  keywords: string[]
  note: string
  sampleDocument: string
  parts: DemoVivaPart[]
  feedback: { great: string; partial: string; weak: string }
}

export interface DemoProgressSession {
  daysAgo: number
  /** "code" | "subject" */
  mode: string
  /** "learn" | "copilot" | "fast" */
  style: string
  topic: string
  score: number
}

export const DEMO_SCENARIOS: readonly DemoScenario[] = [codeDuplicates, codeCPointers, subjectThevenin]
export const DEMO_FALLBACK: DemoScenario = fallbackJson
export const DEMO_VIVA: DemoViva = vivaJson
export interface DemoBuild {
  sampleRequests: string[]
  /** Shown when the student asked for something other than the sample. */
  note: string
  plan: Omit<BuildPlan, 'kind' | 'note' | 'lang'> & { kind: string }
}
export const DEMO_BUILD: DemoBuild = buildJson

export const DEMO_PROGRESS: readonly DemoProgressSession[] = progressJson.sessions
