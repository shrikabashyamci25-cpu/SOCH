import { geminiBody, geminiModel, geminiText } from './geminiShared.ts'
import { modelChain, withModelFallback } from './geminiResilience.ts'
import { postJson } from './http.ts'
import { PromptedProvider } from './promptedProvider.ts'
import type { ChatOptions } from './promptedProvider.ts'
import type { ChatPrompt } from './prompts.ts'
import { LLMError } from './types.ts'

export { DEFAULT_GEMINI_MODEL } from './geminiShared.ts'

export interface GeminiConfig {
  apiKey: string
  model: string
  /** Comma-separated models to try when the main one is busy / unavailable. */
  fallbackModels: string
}

/** Google Gemini via REST, called straight from the browser with the student's own key (Settings). */
export class GeminiProvider extends PromptedProvider {
  readonly id = 'gemini' as const
  readonly label = 'Gemini (your key)'
  private readonly config: GeminiConfig

  constructor(config: GeminiConfig) {
    super()
    this.config = config
  }

  protected async chat(prompt: ChatPrompt, { json, quick }: ChatOptions): Promise<string> {
    const key = this.config.apiKey.trim()
    if (!key) throw new LLMError('missing-key', 'Add your Gemini API key in Settings first.')
    const body = geminiBody(prompt, json)
    // Retries 429/500/503 with backoff, then tries the fallback models.
    const chain = modelChain(geminiModel(this.config.model), this.config.fallbackModels)
    return withModelFallback(
      quick ? chain.slice(0, 1) : chain,
      async (model) => {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
        // Key in a header, not the URL, so it never lands in logs or history.
        return geminiText(await postJson(url, body, { 'x-goog-api-key': key }))
      },
      { retry: !quick },
    )
  }
}
