import { postJson } from './http.ts'
import { pick } from './json.ts'
import { PromptedProvider } from './promptedProvider.ts'
import type { ChatOptions } from './promptedProvider.ts'
import type { ChatPrompt } from './prompts.ts'
import { LLMError } from './types.ts'

export const DEFAULT_OPENAI_BASE_URL = 'https://api.openai.com/v1'

export interface OpenAIConfig {
  apiKey: string
  baseUrl: string
  model: string
}

export interface OpenAIPreset {
  name: string
  baseUrl: string
  model: string
  keyUrl: string
}

/** Model names change often — these are just starting points; edit them in Settings. */
export const OPENAI_PRESETS: readonly OpenAIPreset[] = [
  { name: 'OpenAI', baseUrl: DEFAULT_OPENAI_BASE_URL, model: 'gpt-4o-mini', keyUrl: 'https://platform.openai.com/api-keys' },
  { name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', keyUrl: 'https://console.groq.com/keys' },
]

/** Any OpenAI-compatible /chat/completions endpoint (OpenAI, Groq, …). */
export class OpenAIProvider extends PromptedProvider {
  readonly id = 'openai' as const
  readonly label: string
  private readonly config: OpenAIConfig

  constructor(config: OpenAIConfig) {
    super()
    this.config = config
    const host = safeHost(config.baseUrl)
    this.label = host ? `OpenAI-compatible (${host})` : 'OpenAI-compatible'
  }

  protected async chat(prompt: ChatPrompt, { json }: ChatOptions): Promise<string> {
    const key = this.config.apiKey.trim()
    if (!key) throw new LLMError('missing-key', 'Add your API key in Settings first.')
    const model = this.config.model.trim()
    if (!model) throw new LLMError('not-found', 'Set a model name in Settings first.')
    const base = (this.config.baseUrl.trim() || DEFAULT_OPENAI_BASE_URL).replace(/\/+$/, '')
    const url = `${base}/chat/completions`

    const body = {
      model,
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user },
      ],
      // temperature is omitted on purpose: some newer models only accept the default.
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }
    const headers = { Authorization: `Bearer ${key}` }

    let data: unknown
    try {
      data = await postJson(url, body, headers)
    } catch (e) {
      // Some compatible servers don't support response_format — retry without it.
      if (json && e instanceof LLMError && e.status === 400 && /response_format|json/i.test(e.message)) {
        const { response_format: _unused, ...plain } = body
        data = await postJson(url, plain, headers)
      } else {
        throw e
      }
    }

    const content = pick(data, 'choices', 0, 'message', 'content')
    if (typeof content !== 'string' || !content.trim()) {
      throw new LLMError('bad-response', 'The AI service returned no text.')
    }
    return content
  }
}

function safeHost(url: string): string | null {
  try {
    return new URL(url).host
  } catch {
    return null
  }
}
