import { pick } from './json.ts'
import { LLMError } from './types.ts'
import type { LLMErrorKind } from './types.ts'

function errorMessage(data: unknown): string | null {
  const m = pick(data, 'error', 'message') ?? pick(data, 'error') ?? pick(data, 'message')
  return typeof m === 'string' ? m : null
}

function classify(status: number, message: string): LLMErrorKind {
  if (status === 401 || status === 403 || /api key|apikey|unauthori[sz]ed|permission/i.test(message)) return 'auth'
  if (status === 429) return 'rate-limit'
  if (status === 404) return 'not-found'
  return 'http'
}

const FRIENDLY: Partial<Record<LLMErrorKind, string>> = {
  auth: 'Your API key was rejected. Check it in Settings.',
  'rate-limit': 'Rate limit reached. Wait a minute and try again.',
  'not-found': 'Model or URL not found. Check the model name and base URL in Settings.',
}

/** POST JSON with a timeout; maps failures to LLMError with student-friendly messages. */
export async function postJson(
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
  timeoutMs = 45000,
): Promise<unknown> {
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs)
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
  } catch {
    if (ctrl.signal.aborted) throw new LLMError('timeout', 'The AI took too long to answer. Please try again.')
    throw new LLMError(
      'network',
      'Could not reach the AI service. Check your internet connection, and the base URL if you set one.',
    )
  } finally {
    window.clearTimeout(timer)
  }

  const raw = await res.text()
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    data = undefined
  }

  if (!res.ok) {
    const detail = errorMessage(data) ?? (raw.slice(0, 200) || `HTTP ${res.status}`)
    const kind = classify(res.status, detail)
    const friendly = FRIENDLY[kind]
    throw new LLMError(kind, friendly ? `${friendly} (${detail})` : detail, res.status)
  }
  if (data === undefined) throw new LLMError('bad-response', 'Unexpected response from the AI service.')
  return data
}
