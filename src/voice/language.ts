import type { ReplyLanguage } from '../llm/types.ts'
import type { Language } from '../store/settings.ts'

export type SpeechLang = 'en-IN' | 'hi-IN' | 'kn-IN'

export interface LanguageOption {
  value: Language
  label: string
  short: string
}

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { value: 'auto', label: 'Auto (match how I speak)', short: 'Auto' },
  { value: 'en', label: 'English', short: 'EN' },
  { value: 'kn', label: 'ಕನ್ನಡ Kannada', short: 'ಕನ್ನಡ' },
  { value: 'hi', label: 'हिंदी Hindi', short: 'हिंदी' },
]

/**
 * Language passed to speech recognition. The Web Speech API cannot auto-detect,
 * so "Auto" listens in en-IN, which copes well with Hinglish/Kanglish in Latin script.
 */
export function recognitionLang(lang: Language): SpeechLang {
  switch (lang) {
    case 'hi':
      return 'hi-IN'
    case 'kn':
      return 'kn-IN'
    default:
      return 'en-IN'
  }
}

const KANNADA_SCRIPT = /[ಀ-೿]/
const DEVANAGARI_SCRIPT = /[ऀ-ॿ]/

/**
 * Pick a TTS voice language for a piece of text: the script wins (Devanagari → hi-IN, Kannada → kn-IN),
 * then the reply language. Latin-script Hinglish reads fine with a Hindi voice; Kannada voices can't
 * read Latin letters well, so Latin-script Kanglish uses en-IN. Missing voices fall back to en-IN.
 */
export function detectSpeechLang(text: string, preferred: Language | ReplyLanguage): SpeechLang {
  if (KANNADA_SCRIPT.test(text)) return 'kn-IN'
  if (DEVANAGARI_SCRIPT.test(text)) return 'hi-IN'
  return preferred === 'hi' || preferred === 'mixed-hi' ? 'hi-IN' : 'en-IN'
}

// ---------- reply language, per message ----------

/** Romanized Hindi words that are rarely English. */
const HI_MARKERS = new Set(
  (
    'hai hain tha thi kya kyu kyun kyon nahi nahin mujhe mujhko samajh samjha samjhi samjhao aaya aayi haan han ' +
    'karo karna kar kaise kaisa kaun kab kahan kitna bata batao bolo dekho matlab acha accha achha theek thik ' +
    'yeh ye woh wo raha rahi rahe hoga hogi ho gaya gayi aur bhi toh mein mera meri mere tera tumhara apna sab kuch ' +
    'chahiye sakta sakti lekin phir ruko chalo yaar bhai abhi'
  ).split(' '),
)
/** Romanized Kannada words that are rarely English. */
const KN_MARKERS = new Set(
  (
    'yaake yake maadi maadu maadbeku maadodu gottilla gothilla gottu gotthu illa ide idu adu enu yenu hege heege ' +
    'aagthide aagutte aagtide beku beda sari swalpa nodi nodu heli helu nanage nange ninge ninna nim nimma namma ' +
    'alli inda mele kelage hogu banni baa bartini artha aaytu aagilla kotte kodi kodu irutte madtini madbeku ondu eradu'
  ).split(' '),
)

/**
 * Language of one message: script first, then romanized markers. Needs at least 2 markers or ~30% of
 * the words, so one Hindi/Kannada word inside an English sentence stays English.
 */
export function detectUserLang(text: string): ReplyLanguage {
  const kn = (text.match(/[ಀ-೿]/g) ?? []).length
  const hi = (text.match(/[ऀ-ॿ]/g) ?? []).length
  if (kn > 0 && kn >= hi) return 'kn'
  if (hi > 0) return 'hi'
  const words = text.toLowerCase().match(/[a-z']+/g) ?? []
  if (!words.length) return 'en'
  const hiCount = words.filter((w) => HI_MARKERS.has(w)).length
  const knCount = words.filter((w) => KN_MARKERS.has(w)).length
  const best = knCount > hiCount ? knCount : hiCount
  if (best === 0 || (best < 2 && best / words.length < 0.3)) return 'en'
  return knCount > hiCount ? 'mixed-kn' : 'mixed-hi'
}

/** True for messages long enough to judge their language (not "next", "haan", "ok"). */
export function judgeableForLang(text: string): boolean {
  return (text.trim().match(/\S+/g) ?? []).length >= 3
}

/**
 * Reply language: Auto → the language of the student's messages (English until they speak otherwise).
 * EN / HI / KN on the chip force that language (HI / KN stay in Latin letters if the student writes that way).
 */
export function replyLanguage(setting: Language, detected: ReplyLanguage): ReplyLanguage {
  switch (setting) {
    case 'en':
      return 'en'
    case 'hi':
      return detected === 'mixed-hi' ? 'mixed-hi' : 'hi'
    case 'kn':
      return detected === 'mixed-kn' ? 'mixed-kn' : 'kn'
    default:
      return detected
  }
}
