import { TRANSCRIBE_TIMEOUT_MS, geminiBody, geminiModel, geminiText, parseTranscription, transcribeBody } from './geminiShared.ts'
import { modelChain, withModelFallback } from './geminiResilience.ts'
import { postJson } from './http.ts'
import { PromptedProvider } from './promptedProvider.ts'
import type { ChatOptions } from './promptedProvider.ts'
import type { ChatPrompt } from './prompts.ts'
import { LLMError } from './types.ts'
import type { TranscribeRequest, TranscribeResult } from './types.ts'

export const SERVER_FUNCTION_URL = '/.netlify/functions/gemini'
/** Must match the function's limits (netlify/functions/gemini.ts): 20 KB for text, 5 MB with audio. */
const MAX_REQUEST_BYTES = 20 * 1024
const MAX_AUDIO_REQUEST_BYTES = 5 * 1024 * 1024

/** Gemini through SOCH's Netlify function: the key stays on the server (GEMINI_API_KEY). */
export class ServerProvider extends PromptedProvider {
  readonly id = 'server' as const
  readonly label = 'Gemini'
  private readonly model: string
  private readonly fallbackModels: string

  constructor(model: string, fallbackModels: string) {
    super()
    this.model = geminiModel(model)
    this.fallbackModels = fallbackModels
  }

  protected async chat(prompt: ChatPrompt, { json, quick }: ChatOptions): Promise<string> {
    const body = geminiBody(prompt, json)
    // The function already retries 429/500/503 with backoff, so here we only walk the fallback models.
    const chain = modelChain(this.model, this.fallbackModels)
    return withModelFallback(
      quick ? chain.slice(0, 1) : chain,
      (model) => this.send({ model, body }),
      { retry: false },
    )
  }

  /** Exact transcript of recorded speech: one try on the main model (the caller falls back after 6 s). */
  async transcribe(req: TranscribeRequest): Promise<TranscribeResult> {
    const model = modelChain(this.model, this.fallbackModels)[0]
    const text = await this.send({ model, body: transcribeBody(req, model) }, MAX_AUDIO_REQUEST_BYTES, TRANSCRIBE_TIMEOUT_MS)
    return parseTranscription(text)
  }

  private async send(
    payload: { model: string; body: Record<string, unknown> },
    maxBytes = MAX_REQUEST_BYTES,
    timeoutMs?: number,
  ): Promise<string> {
    if (new TextEncoder().encode(JSON.stringify(payload)).byteLength > maxBytes) {
      throw new LLMError(
        'too-large',
        'That is too long for the SOCH server (20 KB limit). Shorten it, or paste your own Gemini key in Settings.',
        413,
      )
    }
    return geminiText(await postJson(SERVER_FUNCTION_URL, payload, {}, timeoutMs))
  }
}
