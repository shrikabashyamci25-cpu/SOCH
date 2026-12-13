/**
 * SHARED VOICE (skeleton) — promise-based speak() / listen() behind a provider + fallback interface,
 * so new screens (Commute Mode, Rubber Duck, Lecture Capture…) don't each re-wire the Web Speech API.
 *
 * Status: signatures only. Today's screens keep using the hooks useSpeechRecognition.ts and
 * useSpeechSynthesis.ts directly; nothing calls this yet.
 *
 * TODO(voice):
 *  - webSpeechVoice(): wrap webkitSpeechRecognition (interimResults: true) + speechSynthesis,
 *    reusing pickVoice / splitForSpeech / isUnclear from the existing hooks (en-IN / hi-IN / kn-IN, fallback en-IN).
 *  - withVoiceFallback(): try providers in order; a provider that is unavailable or errors before
 *    producing speech/transcript hands over to the next (e.g. Gemini exact transcript → Web Speech → typed input).
 *  - Barge-in: listen() must stop any current speech first.
 *  - Silence: resolve with an empty transcript after `silenceMs` (default 8 s) so callers can say
 *    "Take your time. Tap the mic when you're ready."
 *  - Record each call in features/pipelineLog.ts (kinds "listen", "stt", "tts").
 */
import { notImplemented } from '../app/notImplemented.ts'
import type { SpeechLang } from './language.ts'
import type { RecognitionResult } from './useSpeechRecognition.ts'

export type { SpeechLang }

export interface SpeakOptions {
  lang: SpeechLang
  /** 0.5–2; defaults to the Settings voice speed. */
  rate?: number
  /** Abort = stop speaking now (barge-in). */
  signal?: AbortSignal
}

export interface ListenOptions {
  lang: SpeechLang
  /** Keep listening across pauses (long explain-back answers). Default false. */
  continuous?: boolean
  /** Give up after this much silence (default 8000). */
  silenceMs?: number
  /** Hard cap on one answer (default 60000). */
  maxMs?: number
  /** Also record audio for an exact transcript (see exactTranscript.ts). */
  record?: boolean
  /** Live partial transcript. */
  onInterim?: (text: string) => void
  signal?: AbortSignal
}

/** Same shape the existing recognition hook returns. */
export type ListenResult = RecognitionResult

export type VoiceErrorKind = 'unsupported' | 'permission-denied' | 'no-speech' | 'network' | 'aborted' | 'unknown'

export class VoiceError extends Error {
  readonly kind: VoiceErrorKind
  constructor(kind: VoiceErrorKind, message: string) {
    super(message)
    this.kind = kind
  }
}

/** One speech engine (Web Speech, a cloud STT/TTS, …). */
export interface VoiceProvider {
  id: string
  label: string
  /** Can this provider speak / listen in this browser right now? */
  canSpeak(): boolean
  canListen(): boolean
  /** Resolves true when it finished, false when interrupted. */
  speak(text: string, opts: SpeakOptions): Promise<boolean>
  stopSpeaking(): void
  /** Rejects with VoiceError. */
  listen(opts: ListenOptions): Promise<ListenResult>
  stopListening(): void
}

/** The browser's Web Speech API (Chrome desktop + Android). */
export function webSpeechVoice(): VoiceProvider {
  return notImplemented('webSpeechVoice')
}

/** Tries `providers` in order for each call (see file comment). */
export function withVoiceFallback(providers: VoiceProvider[]): VoiceProvider {
  return notImplemented('withVoiceFallback', providers)
}

/** Set the provider chain used by speak() / listen(). Default: [webSpeechVoice()]. */
export function setVoiceProviders(providers: VoiceProvider[]): void {
  notImplemented('setVoiceProviders', providers)
}

/** Speak through the current provider chain. */
export function speak(text: string, opts: SpeakOptions): Promise<boolean> {
  return notImplemented('speak', text, opts)
}

/** Listen once through the current provider chain. */
export function listen(opts: ListenOptions): Promise<ListenResult> {
  return notImplemented('listen', opts)
}

/** Stop both speaking and listening (e.g. leaving a screen). */
export function stopAll(): void {
  notImplemented('stopAll')
}
