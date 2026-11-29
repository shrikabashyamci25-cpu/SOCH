import { geminiBody, geminiModel, geminiText } from './geminiShared.ts'
import { postJson } from './http.ts'
import { PromptedProvider } from './promptedProvider.ts'
import type { ChatOptions } from './promptedProvider.ts'
import type { ChatPrompt } from './prompts.ts'
import { LLMError } from './types.ts'

export { DEFAULT_GEMINI_MODEL } from './geminiShared.ts'

export interface GeminiConfig {
  apiKey: string
  model: string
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

  protected async chat(prompt: ChatPrompt, { json }: ChatOptions): Promise<string> {
    const key = this.config.apiKey.trim()
    if (!key) throw new LLMError('missing-key', 'Add your Gemini API key in Settings first.')
    const model = geminiModel(this.config.model)
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
    // Key in a header, not the URL, so it never lands in logs or history.
    const data = await postJson(url, geminiBody(prompt, json), { 'x-goog-api-key': key })
    return geminiText(data)
  }
}
