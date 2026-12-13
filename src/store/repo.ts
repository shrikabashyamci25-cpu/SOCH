/**
 * SHARED STORAGE (skeleton) — typed localStorage repositories for sessions, concepts, the revision
 * schedule and captured lectures. Used by History, Mastery Map, Scheduler, Lecture Capture, Commute Mode.
 *
 * Status: signatures only. Nothing calls this yet; the existing stores (sessions.ts, history.ts,
 * settings.ts, material.ts) keep working unchanged.
 *
 * TODO(storage):
 *  - Implement createRepo: JSON in localStorage under its key, every access wrapped in try/catch
 *    (see storage.ts → storageAvailable), in-memory fallback when storage is blocked.
 *  - Version each key (".v1") and migrate on read; drop malformed items instead of throwing.
 *  - Notify subscribers on save/remove, and on the window "storage" event (other tabs).
 *  - Move sessions.ts onto sessionsRepo without changing its stored format.
 *  - Never store API keys here (keys live only in settings.ts).
 */
import { notImplemented } from '../app/notImplemented.ts'
import type { HelpStyle, ReplyLanguage, SessionMode } from '../llm/types.ts'
import type { SessionRecord } from './sessions.ts'

export type { SessionRecord }

/** localStorage keys owned by this module (sessions keep the key sessions.ts already uses). */
export const STORAGE_KEYS = {
  concepts: 'soch.concepts.v1',
  schedule: 'soch.schedule.v1',
  lectures: 'soch.lectures.v1',
} as const

// ---------- Records ----------

/** Same buckets as the Viva readiness map. */
export type ConceptStatus = 'can-explain' | 'shaky' | 'cant-explain-yet'

/** One concept the student has met (a node on the Mastery Map). */
export interface ConceptRecord {
  id: string
  /** Short name, e.g. "List vs set lookup". */
  name: string
  mode: SessionMode
  /** The one-sentence key concept from the lesson plan. */
  keyConcept: string
  /** Latest and best explain-back scores, 1–5. */
  lastScore: number
  bestScore: number
  attempts: number
  status: ConceptStatus
  /** ms since epoch */
  firstSeenAt: number
  lastSeenAt: number
  /** Sessions (SessionRecord.id) that taught or tested this concept. */
  sessionIds: string[]
  /** Related concepts (edges on the map). */
  related?: string[]
}

/** A spaced-revision item for the Scheduler / Commute Mode. */
export interface ScheduleItem {
  id: string
  conceptId: string
  /** When it's due next (ms since epoch). */
  dueAt: number
  /** Current gap between reviews, in days. */
  intervalDays: number
  /** SM-2 style ease factor (≥ 1.3). */
  ease: number
  reviews: number
  lastReviewedAt?: number
  lastScore?: number
}

/** A captured lecture (Lecture Capture). */
export interface LectureRecord {
  id: string
  title: string
  createdAt: number
  durationSec: number
  language: ReplyLanguage
  transcript: string
  summary?: string
  /** Explain-back questions generated from the lecture. */
  questions?: string[]
  /** Concepts found in it (ConceptRecord.id). */
  conceptIds?: string[]
}

// ---------- Generic repository ----------

export interface Repo<T extends { id: string }> {
  /** All items, newest first. */
  list(): T[]
  get(id: string): T | undefined
  /** Insert or replace by id. */
  save(item: T): void
  remove(id: string): void
  clear(): void
  /** Called after any change (this tab or another). Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void
}

/** A localStorage-backed repository under `key`. */
export function createRepo<T extends { id: string }>(key: string): Repo<T> {
  // TODO(storage): real implementation (see file comment).
  const todo = (op: string) => () => notImplemented(`Repo(${key}).${op}`)
  return { list: todo('list'), get: todo('get'), save: todo('save'), remove: todo('remove'), clear: todo('clear'), subscribe: todo('subscribe') }
}

export const sessionsRepo: Repo<SessionRecord> = createRepo<SessionRecord>('soch.sessions.v1')
export const conceptsRepo: Repo<ConceptRecord> = createRepo<ConceptRecord>(STORAGE_KEYS.concepts)
export const scheduleRepo: Repo<ScheduleItem> = createRepo<ScheduleItem>(STORAGE_KEYS.schedule)
export const lecturesRepo: Repo<LectureRecord> = createRepo<LectureRecord>(STORAGE_KEYS.lectures)

/** React hook: the repo's items, re-rendering on change (useSyncExternalStore). */
export function useRepoItems<T extends { id: string }>(repo: Repo<T>): T[] {
  return notImplemented('useRepoItems', repo)
}

// ---------- Domain helpers ----------

/** After an explain-back: create/update the concept and its status from the score. */
export function recordConceptScore(input: {
  name: string
  mode: SessionMode
  keyConcept: string
  score: number
  sessionId: string
  style: HelpStyle
  at: number
}): ConceptRecord {
  return notImplemented('recordConceptScore', input)
}

/** Status bucket for a score: 4–5 can explain, 3 shaky, 1–2 can't explain yet. */
export function conceptStatus(score: number): ConceptStatus {
  return notImplemented('conceptStatus', score)
}

/** Items due at or before `now`, most overdue first. */
export function dueItems(now: number): ScheduleItem[] {
  return notImplemented('dueItems', now)
}

/** Schedule the next review of a concept after it was scored (spaced repetition). */
export function scheduleReview(conceptId: string, score: number, now: number): ScheduleItem {
  return notImplemented('scheduleReview', conceptId, score, now)
}
