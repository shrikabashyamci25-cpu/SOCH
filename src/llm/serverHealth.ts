/* Is SOCH's server-side Gemini proxy available? Checked once on app load (GET /.netlify/functions/gemini). */
import { useSyncExternalStore } from 'react'
import { SERVER_FUNCTION_URL } from './serverProvider.ts'

/** checking → ready (proxy has a key) | no-key (proxy exists, GEMINI_API_KEY unset) | unavailable (no proxy, e.g. `npm run dev`). */
export type ServerStatus = 'checking' | 'ready' | 'no-key' | 'unavailable'

let status: ServerStatus = 'checking'
let inflight: Promise<ServerStatus> | null = null
const listeners = new Set<() => void>()

function set(s: ServerStatus) {
  status = s
  listeners.forEach((l) => l())
}

async function probe(): Promise<ServerStatus> {
  try {
    const res = await fetch(SERVER_FUNCTION_URL, { method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(5000) })
    // Plain `vite` dev or another static host answers with index.html (or 404), not our JSON.
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('application/json')) return 'unavailable'
    const data = (await res.json()) as { ok?: unknown; hasKey?: unknown }
    if (data?.ok !== true) return 'unavailable'
    return data.hasKey === true ? 'ready' : 'no-key'
  } catch {
    return 'unavailable'
  }
}

/** Starts (or re-runs, with force) the health check; resolves with the result. */
export function checkServer(force = false): Promise<ServerStatus> {
  if (inflight && !force) return inflight
  if (force) set('checking')
  inflight = probe().then((s) => {
    set(s)
    return s
  })
  return inflight
}

export function getServerStatus(): ServerStatus {
  return status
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
