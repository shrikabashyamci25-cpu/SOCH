import { postJson } from './http.ts'
import { pick } from './json.ts'
import { PromptedProvider } from './promptedProvider.ts'
import type { ChatOptions } from './promptedProvider.ts'
import type { ChatPrompt } from './prompts.ts'
import { LLMError } from './types.ts'

export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash'

export interface GeminiConfig {
  apiKey: string
  model: string
}

/** Google Gemini via REST, called straight from the browser. */
export class GeminiProvider extends PromptedProvider {
  readonly id = 'gemini' as const
  readonly label = 'Google Gemini'
  private readonly config: GeminiConfig

  constructor(config: GeminiConfig) {
    super()
    this.config = config
  }

  protected async chat(prompt: ChatPrompt, { json }: ChatOptions): Promise<string> {
    const key = this.config.apiKey.trim()
    if (!key) throw new LLMError('missing-key', 'Add your Gemini API key in Settings first.')
    const model = this.config.model.trim() || DEFAULT_GEMINI_MODEL
    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent` +
      `?key=${encodeURIComponent(key)}`

    const data = await postJson(url, {
      systemInstruction: { parts: [{ text: prompt.system }] },
      contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
      generationConfig: {
        temperature: prompt.temperature ?? 0.4,
        ...(json ? { responseMimeType: 'application/json' } : {}),
      },
    })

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
}
