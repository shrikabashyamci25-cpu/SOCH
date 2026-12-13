/* Is SOCH's server-side Gemini proxy available? Checked once on app load (GET /.netlify/functions/gemini). */
import { useSyncExternalStore } from 'react'
import { SERVER_FUNCTION_URL } from './serverProvider.ts'

/** checking → ready (proxy has a key) | no-key (proxy exists, GEMINI_API_KEY unset) | unavailable (no proxy, e.g. `npm run dev`). */
export type ServerStatus = 'checking' | 'ready' | 'no-key' | 'unavailable'

let status: ServerStatus = 'checking'
/** Why the last check came out as it did (shown in Under the hood when the app falls back to Demo). */
let detail = ''
let inflight: Promise<ServerStatus> | null = null
const listeners = new Set<() => void>()

function set(s: ServerStatus, why = '') {
  status = s
  detail = why
  listeners.forEach((l) => l())
}

async function probe(): Promise<[ServerStatus, string]> {
  try {
    const res = await fetch(SERVER_FUNCTION_URL, { method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(5000) })
    const type = res.headers.get('content-type') ?? 'no content type'
    if (!res.ok) return ['unavailable', `GET ${SERVER_FUNCTION_URL} answered HTTP ${res.status}: the AI proxy isn't running on this server.`]
    // A static host without the proxy answers with index.html, not our JSON.
    if (!type.includes('application/json')) {
      return ['unavailable', `GET ${SERVER_FUNCTION_URL} answered ${type.split(';')[0]}, not JSON: this server isn't running the AI proxy.`]
    }
    const data = (await res.json()) as { ok?: unknown; hasKey?: unknown }
    if (data?.ok !== true) return ['unavailable', `GET ${SERVER_FUNCTION_URL} answered an unexpected reply.`]
    return data.hasKey === true ? ['ready', ''] : ['no-key', 'The AI proxy is running but GEMINI_API_KEY is not set on the server.']
  } catch (e) {
    const why = e instanceof DOMException && e.name === 'TimeoutError' ? 'timed out after 5 s' : e instanceof Error ? e.message : 'failed'
    return ['unavailable', `Couldn't reach the AI proxy (${why}).`]
  }
}

/** Starts (or re-runs, with force) the health check; resolves with the result. */
export function checkServer(force = false): Promise<ServerStatus> {
  if (inflight && !force) return inflight
  if (force) set('checking')
  inflight = probe().then(([s, why]) => {
    set(s, why)
    return s
  })
  return inflight
}

export function getServerStatus(): ServerStatus {
  return status
}

export function getServerDetail(): string {
  return detail
}

/** The health check's reason text ('' when ready or still checking). */
export function useServerDetail(): string {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    getServerDetail,
    getServerDetail,
  )
}

export function useServerStatus(): ServerStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    getServerStatus,
    getServerStatus,
  )
}
