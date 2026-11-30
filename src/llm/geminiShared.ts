/* Gemini request/response shapes shared by the direct (user's key) and server-proxy providers. */
import { parseJsonLoose, pick } from './json.ts'
import { TRANSCRIBE_PROMPT } from './prompts.ts'
import type { ChatPrompt } from './prompts.ts'
import { LLMError, REPLY_LANGUAGES } from './types.ts'
import type { TranscribeRequest, TranscribeResult } from './types.ts'

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash'
/** Suggested when the configured model 404s. */
export const FALLBACK_GEMINI_MODEL = 'gemini-flash-latest'

/** generateContent body. Structured calls ask Gemini for JSON output. */
export function geminiBody(prompt: ChatPrompt, json: boolean, model = ''): Record<string, unknown> {
  return {
    systemInstruction: { parts: [{ text: prompt.system }] },
    contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
    generationConfig: {
      temperature: prompt.temperature ?? 0.4,
      ...(json ? { responseMimeType: 'application/json' } : {}),
      ...(prompt.noThinking && /^gemini-2\.5-flash/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    },
  }
}

/** Text of the first candidate (thought parts skipped), or a clear LLMError. */
export function geminiText(data: unknown): string {
  const blockReason = pick(data, 'promptFeedback', 'blockReason')
  if (typeof blockReason === 'string') {
    throw new LLMError('blocked', `Gemini blocked this request (${blockReason}). Try rephrasing.`)
  }
  const parts = pick(data, 'candidates', 0, 'content', 'parts')
  const text = Array.isArray(parts)
    ? parts
        .filter((p) => !pick(p, 'thought'))
        .map((p) => pick(p, 'text'))
        .filter((t): t is string => typeof t === 'string')
        .join('')
    : ''
  if (!text) {
    const finish = pick(data, 'candidates', 0, 'finishReason')
    throw new LLMError('bad-response', `Gemini returned no text${typeof finish === 'string' ? ` (${finish})` : ''}.`)
  }
  return text
}

/** generateContent body for transcription: prompt + inline audio, JSON out, no "thinking" (speed). */
export function transcribeBody(req: TranscribeRequest, model: string): Record<string, unknown> {
  return {
    contents: [{ role: 'user', parts: [{ text: TRANSCRIBE_PROMPT }, { inlineData: { mimeType: req.mimeType, data: req.audioBase64 } }] }],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      // 2.5 Flash models think by default; transcription doesn't need it and must be fast.
      ...(/^gemini-2\.5-flash/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    },
  }
}

export function parseTranscription(text: string): TranscribeResult {
  const v = parseJsonLoose(text)
  const transcript = typeof pick(v, 'transcript') === 'string' ? String(pick(v, 'transcript')).trim() : ''
  const lang = REPLY_LANGUAGES.find((l) => l === pick(v, 'lang')) ?? null
  return { transcript, lang }
}

/** Transcription has to beat the 6 s fallback, so it gets a short network timeout. */
export const TRANSCRIBE_TIMEOUT_MS = 6000

export function geminiModel(model: string): string {
  return model.trim() || DEFAULT_GEMINI_MODEL
}
