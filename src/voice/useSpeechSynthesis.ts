import { useCallback, useEffect, useRef, useState } from 'react'
import { clampRate } from '../store/settings.ts'

export const speechSynthesisSupported = typeof window !== 'undefined' && 'speechSynthesis' in window

export interface VoiceChoice {
  voice: SpeechSynthesisVoice | null
  /** True when no voice for the requested language exists and we fell back. */
  fellBack: boolean
}

const normLang = (l: string) => l.replace('_', '-').toLowerCase()

function bestOf(list: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  return (
    list.find((v) => /google/i.test(v.name)) ??
    list.find((v) => /natural|online/i.test(v.name)) ??
    list[0]
  )
}

/** Exact match → same base language → en-IN → any English → browser default. */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: string): VoiceChoice {
  const want = normLang(lang)
  const base = want.split('-')[0]

  const exact = bestOf(voices.filter((v) => normLang(v.lang) === want))
  if (exact) return { voice: exact, fellBack: false }

  const sameBase = bestOf(voices.filter((v) => normLang(v.lang).split('-')[0] === base))
  if (sameBase) return { voice: sameBase, fellBack: false }

  const enIN = bestOf(voices.filter((v) => normLang(v.lang) === 'en-in'))
  if (enIN) return { voice: enIN, fellBack: true }

  const anyEn = bestOf(voices.filter((v) => normLang(v.lang).startsWith('en')))
  return { voice: anyEn ?? null, fellBack: true }
}

/**
 * Chrome silently cuts off utterances longer than ~15s, so speak sentence-sized chunks.
 */
export function splitForSpeech(text: string, maxLen = 180): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return []
  const sentences = clean.split(/(?<=[.!?।])\s+/)
  const pieces = sentences.flatMap((s) => (s.length > maxLen ? s.split(/(?<=[,;:])\s+/) : [s]))
  const chunks: string[] = []
  let cur = ''
  for (const p of pieces) {
    const joined = cur ? `${cur} ${p}` : p
    if (joined.length <= maxLen) {
      cur = joined
    } else {
      if (cur) chunks.push(cur)
      cur = p
    }
  }
  if (cur) chunks.push(cur)
  return chunks
}

export function useSpeechSynthesis(rate: number) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    speechSynthesisSupported ? window.speechSynthesis.getVoices() : [],
  )
  const [speaking, setSpeaking] = useState(false)

  const voicesRef = useRef(voices)
  const rateRef = useRef(rate)
  const tokenRef = useRef(0)
  // Hold a reference to the live utterance: Chrome can GC it and never fire onend.
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)

  useEffect(() => {
    voicesRef.current = voices
  }, [voices])
  useEffect(() => {
    rateRef.current = clampRate(rate)
  }, [rate])

  // Voices load asynchronously in Chrome.
  useEffect(() => {
    if (!speechSynthesisSupported) return
    const synth = window.speechSynthesis
    const update = () => setVoices(synth.getVoices())
    update()
    synth.addEventListener('voiceschanged', update)
    return () => synth.removeEventListener('voiceschanged', update)
  }, [])

  /** Stop speaking immediately (barge-in). */
  const stop = useCallback(() => {
    tokenRef.current++
    utteranceRef.current = null
    if (speechSynthesisSupported) window.speechSynthesis.cancel()
    setSpeaking(false)
  }, [])

  /**
   * Speak text. Resolves `true` when it finished naturally, `false` when interrupted
   * (stop() / barge-in / replaced by another speak). Without TTS support it resolves `true` at once.
   */
  const speak = useCallback((text: string, lang = 'en-IN'): Promise<boolean> => {
    if (!speechSynthesisSupported) return Promise.resolve(true)
    const chunks = splitForSpeech(text)
    if (!chunks.length) return Promise.resolve(true)

    const synth = window.speechSynthesis
    const token = ++tokenRef.current
    synth.cancel()
    const { voice } = pickVoice(voicesRef.current, lang)
    setSpeaking(true)

    return new Promise<boolean>((resolve) => {
      let i = 0
      const next = () => {
        if (token !== tokenRef.current) return resolve(false) // interrupted / replaced
        if (i >= chunks.length) {
          utteranceRef.current = null
          setSpeaking(false)
          return resolve(true)
        }
        const u = new SpeechSynthesisUtterance(chunks[i++])
        u.lang = voice?.lang ?? lang
        if (voice) u.voice = voice
        u.rate = rateRef.current
        u.onend = next
        u.onerror = next
        utteranceRef.current = u
        synth.speak(u)
      }
      next()
    })
  }, [])

  const voiceFor = useCallback((lang: string) => pickVoice(voices, lang), [voices])

  useEffect(() => stop, [stop])

  return { supported: speechSynthesisSupported, speaking, voices, speak, stop, voiceFor }
}
