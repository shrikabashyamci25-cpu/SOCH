import type { Language } from '../store/settings.ts'

export type SpeechLang = 'en-IN' | 'hi-IN' | 'kn-IN'

export interface LanguageOption {
  value: Language
  label: string
  short: string
}

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { value: 'auto', label: 'Auto (English / mixed)', short: 'Auto' },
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

/** Pick a TTS language for a piece of text: script wins, then the user's setting. */
export function detectSpeechLang(text: string, preferred: Language): SpeechLang {
  if (KANNADA_SCRIPT.test(text)) return 'kn-IN'
  if (DEVANAGARI_SCRIPT.test(text)) return 'hi-IN'
  // Latin-script Hinglish reads fine with a Hindi voice; Kannada voices can't read Latin well.
  return preferred === 'hi' ? 'hi-IN' : 'en-IN'
}
