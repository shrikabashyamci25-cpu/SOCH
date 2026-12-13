/**
 * React hook for speaking, used by every screen. It speaks through voice.ts, so the voice is Sarvam Bulbul
 * when the server has SARVAM_API_KEY, else the browser's speechSynthesis. Same API as before.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { clampRate } from '../store/settings.ts'
import { pickVoice, speechSynthesisSupported } from './browserVoice.ts'
import { speak as voiceSpeak, stopSpeaking } from './voice.ts'
import type { SpeakResult } from './voice.ts'
import type { SpeechLang } from './language.ts'

export { pickVoice, splitForSpeech, speechSynthesisSupported } from './browserVoice.ts'
export type { VoiceChoice } from './browserVoice.ts'

export function useSpeechSynthesis(rate: number) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    speechSynthesisSupported ? window.speechSynthesis.getVoices() : [],
  )
  const [speaking, setSpeaking] = useState(false)
  const [last, setLast] = useState<SpeakResult | null>(null)

  const rateRef = useRef(rate)
  const tokenRef = useRef(0)

  useEffect(() => {
    rateRef.current = clampRate(rate)
  }, [rate])

  // Browser voices load asynchronously in Chrome (used by voiceFor and the browser fallback).
  useEffect(() => {
    if (!speechSynthesisSupported) return
    const synth = window.speechSynthesis
    const update = () => setVoices(synth.getVoices())
    update()
    synth.addEventListener('voiceschanged', update)
    return () => synth.removeEventListener('voiceschanged', update)
  }, [])

  /** Stop speaking immediately (barge-in). Speech is app-wide, so this stops any screen's speech. */
  const stop = useCallback(() => {
    tokenRef.current++
    stopSpeaking()
    setSpeaking(false)
  }, [])

  /**
   * Speak text. Lines queue: a new one waits for the current one to finish (never cut off).
   * `interrupt: true` is for user actions (replay, preview): it stops what is playing first.
   * Resolves `true` when it finished and no newer line was queued after it, `false` when stopped
   * (stop() / barge-in) or superseded. With no voice engine it resolves `true` at once.
   */
  const speak = useCallback(async (text: string, lang = 'en-IN', opts: { interrupt?: boolean } = {}): Promise<boolean> => {
    if (!text.trim()) return true
    const token = ++tokenRef.current
    setSpeaking(true)
    const result = await voiceSpeak(text, { lang: lang as SpeechLang, rate: rateRef.current, interrupt: opts.interrupt })
    if (token === tokenRef.current) {
      setSpeaking(false)
      setLast(result)
    }
    return result.completed && token === tokenRef.current
  }, [])

  const voiceFor = useCallback((lang: string) => pickVoice(voices, lang), [voices])

  useEffect(() => stop, [stop])

  return {
    supported: speechSynthesisSupported,
    speaking,
    voices,
    speak,
    stop,
    voiceFor,
    /** Engine + timing of this hook's last finished speak (see voice.ts → SpeakResult). */
    last,
  }
}
