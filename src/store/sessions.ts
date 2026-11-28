import { useSyncExternalStore } from 'react'
import type { HelpStyle, SessionMode } from '../llm/types.ts'

export interface SessionRecord {
  id: string
  mode: SessionMode
  style: HelpStyle
  topic: string
  question: string
  /** Explain-back score 1–5. */
  score: number
  gotRight: string
  toAdd: string
  keyConcept: string
  /** ms since epoch */
  timestamp: number
  /** The honesty check flagged a claim in this session ("AI may be just agreeing"). */
  honestyFlagged?: boolean
}

const STORAGE_KEY = 'soch.sessions.v1'
const MAX_SESSIONS = 500

function isRecord(v: unknown): v is SessionRecord {
  if (!v || typeof v !== 'object') return false
  const r = v as Record<string, unknown>
  return (
    typeof r.id === 'string' &&
    (r.mode === 'code' || r.mode === 'subject') &&
    (r.style === 'learn' || r.style === 'copilot' || r.style === 'fast') &&
    typeof r.topic === 'string' &&
    typeof r.score === 'number' &&
    typeof r.timestamp === 'number'
  )
}

function load(): SessionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter(isRecord) : []
  } catch {
    return []
  }
}

let sessions: SessionRecord[] = load()
const listeners = new Set<() => void>()

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions))
  } catch {
    // storage full / disabled — keep in memory
  }
  listeners.forEach((l) => l())
}

export function getSessions(): SessionRecord[] {
  return sessions
}

export function addSession(record: Omit<SessionRecord, 'id'>): SessionRecord {
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const full = { ...record, id }
  sessions = [...sessions, full].slice(-MAX_SESSIONS)
  persist()
  return full
}

export function clearSessions(): void {
  sessions = []
  persist()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

try {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      sessions = load()
      listeners.forEach((l) => l())
    }
  })
} catch {
  // non-browser
}

export function useSessions(): SessionRecord[] {
  return useSyncExternalStore(subscribe, getSessions, getSessions)
}
