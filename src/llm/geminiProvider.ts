import { TRANSCRIBE_TIMEOUT_MS, geminiBody, geminiModel, geminiText, parseTranscription, transcribeBody } from './geminiShared.ts'
import { modelChain, withModelFallback } from './geminiResilience.ts'
import { postJson } from './http.ts'
import { PromptedProvider } from './promptedProvider.ts'
import type { ChatOptions } from './promptedProvider.ts'
import type { ChatPrompt } from './prompts.ts'
import { LLMError } from './types.ts'
import type { TranscribeRequest, TranscribeResult } from './types.ts'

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
    const body = geminiBody(prompt, json)
    return this.generate(() => body, !!quick)
  }

  /** Exact transcript of recorded speech: one quick try (the caller falls back to Web Speech after 6 s). */
  async transcribe(req: TranscribeRequest): Promise<TranscribeResult> {
    return parseTranscription(await this.generate((model) => transcribeBody(req, model), true, TRANSCRIBE_TIMEOUT_MS))
  }

  /** Retries 429/500/503 with backoff, then tries the fallback models (quick: one try, main model only). */
  private generate(body: (model: string) => Record<string, unknown>, quick: boolean, timeoutMs?: number): Promise<string> {
    const key = this.config.apiKey.trim()
    if (!key) return Promise.reject(new LLMError('missing-key', 'Add your Gemini API key in Settings first.'))
    const chain = modelChain(geminiModel(this.config.model), this.config.fallbackModels)
    return withModelFallback(
      quick ? chain.slice(0, 1) : chain,
      async (model) => {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
        // Key in a header, not the URL, so it never lands in logs or history.
        return geminiText(await postJson(url, body(model), { 'x-goog-api-key': key }, timeoutMs))
      },
      { retry: !quick },
    )
  }
}
