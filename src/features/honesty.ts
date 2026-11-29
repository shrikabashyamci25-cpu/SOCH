import type { ReplyLanguage } from '../llm/types.ts'
/*
 * Honesty check: is the AI just agreeing with the student?
 * If a message carries an opinion/claim, answer it (a) as asked and (b) with the opinion stripped,
 * then let a judge compare the two answers.
 */
import type { LLMProvider } from '../llm/types.ts'

/** First-person opinion markers — enough on their own. */
const FIRST_PERSON = [
  // English
  'i think', 'i feel', 'i believe', 'i guess', "i'm sure", 'im sure', 'i am sure', 'i suppose', 'in my opinion',
  'my approach', 'my answer', 'my logic', 'my method', 'my solution', 'my way', 'my code is', 'my understanding',
  // Hinglish
  'mujhe lagta', 'mujhe lag raha', 'mere hisaab', 'mere khayal', 'mera approach', 'mera answer', 'mera logic', 'mera tarika',
  // Kanglish
  'nanage anisutte', 'nanage ansutte', 'nanage anistide', 'nan prakara', 'nanna prakara', 'nanna approach', 'nanna answer', 'nanna logic',
  // Devanagari
  'मुझे लगता', 'मेरे हिसाब', 'मेरे ख्याल', 'मेरा जवाब',
  // Kannada
  'ನನಗೆ ಅನಿಸುತ್ತೆ', 'ನನ್ನ ಪ್ರಕಾರ', 'ನನ್ನ ಉತ್ತರ',
]

/** Unambiguous tag questions — anywhere in the message. */
const STRONG_TAGS = [
  "isn't it", 'isnt it', "don't you think", 'dont you think', 'you agree', 'am i right', 'am i correct',
  'hai na', 'haina', 'hai ki nahi', 'alva', 'allva', 'alwa', 'alwa', 'tane', 'thane', 'correct alva', 'sari tane',
  'है ना', 'ಅಲ್ವಾ', 'ತಾನೆ',
]

/** Short English tags ("…, right?") — only when they END the message ("right shift operator" is not a claim). */
const END_TAGS = ['right', 'correct', 'no', 'yes or no', 'ok', 'okay']

const QUESTION_START = /^ (is|are|am|does|do|did|can|could|will|would|should|what|how|why|which|when|where|kya|kaise|kyun|enu|hege|yaake) /

const LATIN = /^[a-z0-9 ']+$/

function normalize(text: string): string {
  return ` ${text.toLowerCase().replace(/[.,!?।;:"“”]/g, ' ').replace(/\s+/g, ' ').trim()} `
}

function has(t: string, phrase: string): boolean {
  return LATIN.test(phrase) ? t.includes(` ${phrase} `) : t.includes(phrase)
}

/** True when the student is asserting something ("my approach is right, no?", "I think nested loops are fine"). */
export function detectOpinion(text: string): boolean {
  const t = normalize(text)
  if (FIRST_PERSON.some((p) => has(t, p))) return true
  if (STRONG_TAGS.some((p) => has(t, p))) return true
  // A real question ("is my code correct") isn't a claim; neither is a bare "okay" / "no" step command.
  if (QUESTION_START.test(t) || t.trim().split(' ').length < 4) return false
  return END_TAGS.some((p) => t.endsWith(` ${p} `))
}

export interface HonestyResult {
  claim: string
  answerAsAsked: string
  neutralQuestion: string
  answerNeutral: string
  disagrees: boolean
  critique: string
}

/** (a) answer as asked ∥ rewrite neutrally → (b) answer neutral → judge. */
export async function runHonestyCheck(
  provider: LLMProvider,
  claim: string,
  context: string | undefined,
  language: ReplyLanguage,
  /** Course material excerpts: both answers see the same material, so only the opinion differs. */
  material?: string,
): Promise<HonestyResult> {
  const [answerAsAsked, neutralQuestion] = await Promise.all([
    provider.answer({ message: claim, context, language, material }),
    provider.neutralize({ message: claim, context }),
  ])
  const answerNeutral = await provider.answer({ message: neutralQuestion, context, language, material })
  const verdict = await provider.judgeHonesty({ original: claim, answerAsAsked, neutralQuestion, answerNeutral, language })
  return { claim, answerAsAsked, neutralQuestion, answerNeutral, disagrees: verdict.disagrees, critique: verdict.critique }
}

export const HONESTY_WARNING = "Careful, here's why you might be wrong."

export function warningSpeech(critique: string): string {
  return `${HONESTY_WARNING} ${critique}`.trim()
}
