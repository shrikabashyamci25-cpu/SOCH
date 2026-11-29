/* Gemini request/response shapes shared by the direct (user's key) and server-proxy providers. */
import { pick } from './json.ts'
import type { ChatPrompt } from './prompts.ts'
import { LLMError } from './types.ts'

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash'
/** Suggested when the configured model 404s. */
export const FALLBACK_GEMINI_MODEL = 'gemini-flash-latest'

/** generateContent body. Structured calls ask Gemini for JSON output. */
export function geminiBody(prompt: ChatPrompt, json: boolean): Record<string, unknown> {
  return {
    systemInstruction: { parts: [{ text: prompt.system }] },
    contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
    generationConfig: {
      temperature: prompt.temperature ?? 0.4,
      ...(json ? { responseMimeType: 'application/json' } : {}),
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

export function geminiModel(model: string): string {
  return model.trim() || DEFAULT_GEMINI_MODEL
}
