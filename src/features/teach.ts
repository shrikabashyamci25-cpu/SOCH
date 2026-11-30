/* Pure helpers for the Teach step: spoken step commands and listening configs. */
import type { ListenOverrides } from '../voice/useSpeechRecognition.ts'

export type StepIntent = 'next' | 'again' | 'doubt'
export type ListenKind = 'ask' | 'step' | 'do' | 'explain' | 'confirm'

/** How long / how to listen in each phase of the core loop. */
export const LISTEN: Record<ListenKind, ListenOverrides> = {
  ask: { continuous: false, silenceTimeoutMs: 8000 },
  // Short window after each step for "next" / "why".
  step: { continuous: false, silenceTimeoutMs: 3500 },
  do: { continuous: false, silenceTimeoutMs: 8000 },
  // Explain it back: up to 60s, ends after a long pause.
  explain: { continuous: true, silenceTimeoutMs: 8000, maxDurationMs: 60000 },
  // "Did you mean …?" — a short yes / no.
  confirm: { continuous: false, silenceTimeoutMs: 6000 },
}

/** "Explain again" — checked first, so "okay but why" re-explains. */
const AGAIN = [
  // English
  'wait', 'why', 'repeat', 'again', 'say that again', 'explain again', 'one more time', 'come again',
  "don't understand", 'dont understand', "didn't understand", 'didnt understand', "didn't get", 'didnt get',
  "don't get", 'dont get', 'not clear', 'unclear', 'confused', 'confusing', 'simpler', 'what do you mean',
  'hold on', 'slow down', 'huh',
  // Hinglish
  'samajh nahi', 'samajh nahin', 'samjh nahi', 'samjha nahi', 'samjhi nahi', 'nahi samjha', 'nahi samjhi',
  'phir se', 'fir se', 'dobara', 'kyun', 'kyu', 'kyon', 'ruko', 'ek minute', 'matlab',
  // Kanglish
  'gottilla', 'gothilla', 'gottagilla', 'gothagilla', 'artha aagilla', 'arthaagilla', 'artha aaglilla', 'artha agilla',
  'yaake', 'yake', 'matte heli', 'matte helu', 'matte', 'innondsala', 'innond sala', 'innondu sala', 'nillu', 'swalpa wait',
  // Devanagari
  'समझ नहीं', 'फिर से', 'दोबारा', 'क्यों', 'रुको', 'मतलब',
  // Kannada
  'ಗೊತ್ತಿಲ್ಲ', 'ಅರ್ಥ ಆಗಿಲ್ಲ', 'ಅರ್ಥವಾಗಿಲ್ಲ', 'ಯಾಕೆ', 'ಮತ್ತೆ', 'ಇನ್ನೊಂದ್ಸಲ', 'ನಿಲ್ಲು',
]

const NEXT = [
  // English
  'next', 'okay', 'ok', 'got it', 'continue', 'go on', 'go ahead', 'understood', 'yes', 'yeah', 'yep', 'sure',
  'done', 'move on', 'makes sense', 'clear', 'alright', 'all right', 'fine', 'cool', 'proceed',
  // Hinglish
  'haan', 'haa', 'han', 'theek hai', 'thik hai', 'theek', 'achha', 'accha', 'acha', 'samajh gaya', 'samajh gayi',
  'samajh aa gaya', 'samajh aaya', 'aage', 'aage chalo', 'chalo',
  // Kanglish
  'sari', 'sariyaagi', 'houdu', 'howdu', 'gottaytu', 'gothaytu', 'gottaythu', 'gothaythu', 'aaytu', 'aaythu',
  'mundhe', 'munde', 'mundakke', 'mundhe hogona',
  // Devanagari
  'हाँ', 'हां', 'ठीक है', 'आगे', 'समझ गया', 'समझ गई', 'अच्छा', 'चलो',
  // Kannada
  'ಸರಿ', 'ಹೌದು', 'ಗೊತ್ತಾಯ್ತು', 'ಮುಂದೆ', 'ಆಯ್ತು', 'ಓಕೆ',
]

const LATIN = /^[a-z0-9 ']+$/

function normalize(text: string): string {
  return ` ${text.toLowerCase().replace(/[.,!?।;:"“”]/g, ' ').replace(/\s+/g, ' ').trim()} `
}

function containsPhrase(normalized: string, phrase: string): boolean {
  // Whole-word match for Latin phrases; substring for Indic scripts (suffixes attach to words).
  return LATIN.test(phrase) ? normalized.includes(` ${phrase} `) : normalized.includes(phrase)
}

/**
 * Detect a question (answered in context), "explain again" or "next" in English, Hindi, Kannada and
 * code-mixed speech.
 */
export function detectStepIntent(text: string): StepIntent | null {
  const t = normalize(text)
  if (isDoubt(t)) return 'doubt'
  if (AGAIN.some((p) => containsPhrase(t, p))) return 'again'
  if (NEXT.some((p) => containsPhrase(t, p))) return 'next'
  return null
}

/** Words that don't make a question on their own ("can you please explain that once more bro"). */
const FILLER = new Set(
  (
    'i me my you your we it its this that the a an is am are was be do does did can could would will please ' +
    'explain say tell show it once more one step part bit little but so and then now just again bro sir maam ' +
    "ma'am miss teacher soch hey hi hello um uh hmm oh yaar re na no not to of me there here" +
    ' mujhe muje phir thoda zara ek aur bhai haan ye yeh woh vo kya hai ho nanage swalpa ond ondu innu yenu enu'
  ).split(' '),
)

/**
 * A real question ("why do we use a set here?", "loop kyun ruk jata hai?") rather than a bare
 * next / why command: after removing the command phrases and filler, at least two words are left.
 */
function isDoubt(normalized: string): boolean {
  let rest = normalized
  for (const p of [...AGAIN, ...NEXT].sort((a, b) => b.length - a.length)) {
    if (LATIN.test(p)) {
      while (rest.includes(` ${p} `)) rest = rest.replace(` ${p} `, ' ')
    } else rest = rest.split(p).join(' ')
  }
  const left = rest.split(' ').filter((w) => w && !FILLER.has(w))
  return left.length >= 2
}

const NO = [
  'no', 'nope', 'nah', 'not', 'wrong', 'incorrect', 'nahi', 'nahin', 'galat', 'illa', 'alla', 'beda',
  'नहीं', 'गलत', 'ಇಲ್ಲ', 'ಅಲ್ಲ', 'ಬೇಡ',
]
const YES = [
  'yes', 'yeah', 'yep', 'yup', 'yes please', 'correct', 'right', 'exactly', 'sure', 'that is right', "that's right",
  'haan', 'haa', 'han', 'ha', 'ji', 'sahi', 'houdu', 'howdu', 'sari',
  'हाँ', 'हां', 'सही', 'ಹೌದು', 'ಸರಿ',
]

/** Answer to "Did you mean …?" — "no" is checked first so "not right" counts as no. */
export function detectYesNo(text: string): 'yes' | 'no' | null {
  const t = normalize(text)
  if (NO.some((p) => containsPhrase(t, p))) return 'no'
  if (YES.some((p) => containsPhrase(t, p))) return 'yes'
  return null
}

/** Fixed lines SOCH speaks. */
export const LINES = {
  noisy: "Sorry, it's a bit noisy. Can you say that again, closer to the mic?",
  offerTyping: "I'm still having trouble hearing you. You can type your question instead.",
  silence: "Take your time. Tap the mic when you're ready.",
  stepHelp: 'Ask me any doubt about this, say why to hear it simpler, or say next to continue.',
  reveal: "No problem. Here's the full solution. Read it once, then explain it back to me.",
  error: "Sorry, something went wrong on my side. Please try again.",
  didYouMean: (guess: string) => `Did you mean: ${guess}? Say yes or no.`,
  confirmNo: 'Okay. Tap the mic and say it once more, or type it below.',
  confirmHelp: 'Sorry, was that a yes or a no?',
}
