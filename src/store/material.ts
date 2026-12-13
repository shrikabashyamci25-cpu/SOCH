/**
 * Course material, chat-style:
 * - Files are ATTACHED to the current lesson only (in memory). Every new lesson starts with none.
 * - Each file's text is saved once in a local file store (deduplicated by content), so lessons in History
 *   can remember their files and you can re-attach a recent file without uploading it again.
 */
import { useSyncExternalStore } from 'react'
import { selectMaterial } from '../features/material.ts'
import type { MaterialDoc, MaterialSelection } from '../features/material.ts'

const DOCS_KEY = 'soch.docs.v1'
/** The old always-on library (before material became per lesson): moved into the file store once. */
const LEGACY_KEY = 'soch.material.v1'
/** localStorage holds ~5 MB per site, shared with settings, sessions and history. */
export const MAX_DOC_CHARS = 400_000
export const MAX_TOTAL_CHARS = 1_500_000

export interface StoredDoc {
  id: string
  name: string
  text: string
  addedAt: number
  lastUsed: number
}

/** A file attached to the current lesson. */
export interface Attachment {
  id: string
  name: string
  enabled: boolean
  chars: number
}

function isStored(v: unknown): v is StoredDoc {
  if (!v || typeof v !== 'object') return false
  const d = v as Record<string, unknown>
  return typeof d.id === 'string' && typeof d.name === 'string' && typeof d.text === 'string'
}

/** Content id (FNV-1a of name-independent text): the same file uploaded twice is stored once. */
function contentId(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return `doc-${(h >>> 0).toString(36)}-${text.length.toString(36)}`
}

function loadDocs(): StoredDoc[] {
  try {
    const raw = localStorage.getItem(DOCS_KEY)
    const docs = raw ? (JSON.parse(raw) as unknown[]).filter(isStored) : []
    const legacy = localStorage.getItem(LEGACY_KEY)
    if (legacy) {
      // Old library → recent files (not attached to anything).
      for (const d of (JSON.parse(legacy) as unknown[]).filter(isStored)) {
        const id = contentId(d.text)
        if (!docs.some((x) => x.id === id)) docs.push({ id, name: d.name, text: d.text, addedAt: d.addedAt ?? Date.now(), lastUsed: d.addedAt ?? 0 })
      }
      localStorage.setItem(DOCS_KEY, JSON.stringify(docs))
      localStorage.removeItem(LEGACY_KEY)
    }
    return docs
  } catch {
    return []
  }
}

let docs: StoredDoc[] = loadDocs()
let attached: Attachment[] = []
/** Stable snapshots for useSyncExternalStore. */
let recentSnapshot: StoredDoc[] = []
const listeners = new Set<() => void>()

function refresh() {
  recentSnapshot = [...docs].sort((a, b) => b.lastUsed - a.lastUsed)
  listeners.forEach((l) => l())
}
refresh()

/** Persist the file store; drops least-recently-used files (never attached ones) to stay within budget. */
function persistDocs(): boolean {
  const attachedIds = new Set(attached.map((a) => a.id))
  let total = docs.reduce((n, d) => n + d.text.length, 0)
  if (total > MAX_TOTAL_CHARS) {
    for (const d of [...docs].sort((a, b) => a.lastUsed - b.lastUsed)) {
      if (total <= MAX_TOTAL_CHARS) break
      if (attachedIds.has(d.id)) continue
      docs = docs.filter((x) => x.id !== d.id)
      total -= d.text.length
    }
  }
  try {
    localStorage.setItem(DOCS_KEY, JSON.stringify(docs))
    return true
  } catch {
    return false // kept in memory for this tab
  }
}

// ---------- file store ----------
export function getDoc(id: string): StoredDoc | undefined {
  return docs.find((d) => d.id === id)
}

export function hasDoc(id: string): boolean {
  return docs.some((d) => d.id === id)
}

export function storedChars(): number {
  return docs.reduce((n, d) => n + d.text.length, 0)
}

/** Delete a saved file for good (also detaches it). */
export function deleteStoredDoc(id: string): void {
  docs = docs.filter((d) => d.id !== id)
  attached = attached.filter((a) => a.id !== id)
  persistDocs()
  refresh()
}

// ---------- attachments of the current lesson ----------
export function getAttachments(): Attachment[] {
  return attached
}

/** Attached files with their text, for retrieval (features/material.ts). */
export function getAttachedDocs(): MaterialDoc[] {
  return attached.flatMap((a) => {
    const d = getDoc(a.id)
    return d ? [{ id: d.id, name: a.name, text: d.text, enabled: a.enabled, addedAt: d.addedAt }] : []
  })
}

export function attachDoc(id: string): void {
  const d = getDoc(id)
  if (!d || attached.some((a) => a.id === id)) return
  d.lastUsed = Date.now()
  attached = [...attached, { id, name: d.name, enabled: true, chars: d.text.length }]
  persistDocs()
  refresh()
}

/** Replace the attachments (e.g. "Ask this again" from History). Missing files are skipped. */
export function setAttachments(ids: string[]): void {
  attached = []
  for (const id of ids) attachDoc(id)
  refresh()
}

export function detachDoc(id: string): void {
  attached = attached.filter((a) => a.id !== id)
  refresh()
}

export function toggleAttachment(id: string, enabled: boolean): void {
  attached = attached.map((a) => (a.id === id ? { ...a, enabled } : a))
  refresh()
}

/** A new lesson starts with no material. */
export function clearAttachments(): void {
  if (!attached.length) return
  attached = []
  refresh()
}

export type AddResult = { ok: true; saved: boolean; truncated: boolean } | { ok: false; error: string }

/** Save a new file (or reuse the identical saved one) and attach it to the current lesson. */
export function addMaterial(name: string, text: string): AddResult {
  const clean = text.trim()
  if (clean.length < 50) return { ok: false, error: 'That looks empty. Add a bit more text.' }
  const truncated = clean.length > MAX_DOC_CHARS
  const body = clean.slice(0, MAX_DOC_CHARS)
  const id = contentId(body)
  const now = Date.now()
  const existing = getDoc(id)
  if (existing) {
    existing.name = name.trim() || existing.name
    existing.lastUsed = now
  } else {
    docs = [...docs, { id, name: name.trim() || 'Notes', text: body, addedAt: now, lastUsed: now }]
  }
  attached = attached.some((a) => a.id === id)
    ? attached
    : [...attached, { id, name: name.trim() || existing?.name || 'Notes', enabled: true, chars: body.length }]
  const saved = persistDocs()
  refresh()
  return { ok: true, saved, truncated }
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

try {
  window.addEventListener('storage', (e) => {
    if (e.key === DOCS_KEY) {
      docs = loadDocs()
      refresh()
    }
  })
} catch {
  // non-browser
}

export function useAttachments(): Attachment[] {
  return useSyncExternalStore(subscribe, getAttachments, getAttachments)
}

/** All saved files, most recently used first. */
export function useStoredDocs(): StoredDoc[] {
  return useSyncExternalStore(subscribe, () => recentSnapshot, () => recentSnapshot)
}

/** The passages of the enabled attached files that match `query` (empty when nothing is attached or relevant). */
export function attachedExcerpts(query: string): MaterialSelection {
  return selectMaterial(getAttachedDocs().filter((d) => d.enabled), query)
}
