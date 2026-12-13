/**
 * The task-shaped LLMProvider (teach, scoreExplanation, judgeHonesty, vivaExtract, build…) on top of the
 * shared ask.ts chain, so Code / Subject / Viva / Build / Rubber Duck / Try-it-in-60s all go
 * Gemini (own key and/or SOCH's server) → backup (OpenAI-compatible) → offline.
 *
 * For structured calls "offline" means the scripted Demo answer: provider.ts wraps this in withDemoFallback,
 * so a turn where every AI failed is answered from src/demo/*.json (with a toast + note), never a crash.
 * Every call is recorded by ask.ts (getLastAsk), which the StatusPill and the pipeline log read.
 */
import type { Settings } from '../store/settings.ts'
import { askStrict, currentAskChain } from './ask.ts'
import type { AskProvider } from './ask.ts'
import { GeminiProvider } from './geminiProvider.ts'
import { PromptedProvider } from './promptedProvider.ts'
import type { ChatOptions } from './promptedProvider.ts'
import type { ChatPrompt } from './prompts.ts'
import type { LLMProvider, ProviderId, TranscribeRequest, TranscribeResult } from './types.ts'

/** Per-provider time limit before the chain moves on. Long enough for a whole Build plan. */
const JSON_TIMEOUT_MS = 50_000
const TEXT_TIMEOUT_MS = 30_000
const QUICK_TIMEOUT_MS = 8_000

export class AskChainProvider extends PromptedProvider {
  readonly id: ProviderId
  readonly label: string
  private readonly chain: AskProvider[]
  private readonly gemini: GeminiProvider | null

  constructor(chain: AskProvider[], settings: Settings) {
    super()
    if (!chain.length) throw new Error('AskChainProvider needs at least one provider.')
    this.chain = chain
    this.id = chain[0].id
    this.label = chain[0].label
    // Exact transcripts of recorded speech need Gemini's audio input: only with the student's own key.
    this.gemini = settings.geminiApiKey.trim()
      ? new GeminiProvider({ apiKey: settings.geminiApiKey, model: settings.geminiModel, fallbackModels: settings.geminiFallbackModels })
      : null
    if (this.gemini) {
      const g = this.gemini
      this.transcribe = (req: TranscribeRequest) => g.transcribe(req)
    }
  }

  transcribe?: (req: TranscribeRequest) => Promise<TranscribeResult>

  protected async chat(prompt: ChatPrompt, options: ChatOptions): Promise<string> {
    const r = await askStrict(
      {
        prompt: prompt.user,
        system: prompt.system,
        json: options.json,
        temperature: prompt.temperature,
        fast: prompt.noThinking,
        quick: options.quick,
        timeoutMs: options.quick ? QUICK_TIMEOUT_MS : options.json ? JSON_TIMEOUT_MS : TEXT_TIMEOUT_MS,
      },
      this.chain,
    )
    return r.text
  }
}

/** The chain provider for these Settings, or null when no AI is set up (then the app uses Demo). */
export function askChainProvider(s: Settings): LLMProvider | null {
  const chain = currentAskChain(s)
  return chain.length ? new AskChainProvider(chain, s) : null
}
