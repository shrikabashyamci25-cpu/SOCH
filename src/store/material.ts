/* Course material library (uploaded / pasted notes), kept in localStorage. */
import { useSyncExternalStore } from 'react'
import type { MaterialDoc } from '../features/material.ts'

const STORAGE_KEY = 'soch.material.v1'
/** localStorage holds ~5 MB per site, shared with settings and sessions. */
export const MAX_DOC_CHARS = 400_000
export const MAX_TOTAL_CHARS = 1_500_000

function isDoc(v: unknown): v is MaterialDoc {
  if (!v || typeof v !== 'object') return false
  const d = v as Record<string, unknown>
  return typeof d.id === 'string' && typeof d.name === 'string' && typeof d.text === 'string' && typeof d.enabled === 'boolean'
}

function load(): MaterialDoc[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter(isDoc) : []
  } catch {
    return []
  }
}

let docs: MaterialDoc[] = load()
const listeners = new Set<() => void>()

/** Saves and notifies. Returns false when the browser refused to store it (kept for this tab only). */
function commit(next: MaterialDoc[]): boolean {
  docs = next
  let saved = true
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(docs))
  } catch {
    saved = false
  }
  listeners.forEach((l) => l())
  return saved
}

export function getMaterial(): MaterialDoc[] {
  return docs
}

export function totalChars(list = docs): number {
  return list.reduce((n, d) => n + d.text.length, 0)
}

export type AddResult = { ok: true; saved: boolean; truncated: boolean } | { ok: false; error: string }

export function addMaterial(name: string, text: string): AddResult {
  const clean = text.trim()
  if (clean.length < 50) return { ok: false, error: 'That looks empty. Add a bit more text.' }
  const room = MAX_TOTAL_CHARS - totalChars()
  if (room < 1000) return { ok: false, error: 'Your material library is full. Remove a file first.' }
  const limit = Math.min(MAX_DOC_CHARS, room)
  const truncated = clean.length > limit
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const saved = commit([...docs, { id, name: name.trim() || 'Notes', text: clean.slice(0, limit), enabled: true, addedAt: Date.now() }])
  return { ok: true, saved, truncated }
}

export function removeMaterial(id: string): void {
  commit(docs.filter((d) => d.id !== id))
}

export function toggleMaterial(id: string, enabled: boolean): void {
  commit(docs.map((d) => (d.id === id ? { ...d, enabled } : d)))
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

try {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      docs = load()
      listeners.forEach((l) => l())
    }
  })
} catch {
  // non-browser
}

export function useMaterial(): MaterialDoc[] {
  return useSyncExternalStore(subscribe, getMaterial, getMaterial)
}
