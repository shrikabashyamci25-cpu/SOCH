/**
 * SHARED STORAGE: typed localStorage repositories for sessions, concepts, study slots, the revision
 * schedule and captured lectures. Used by History, Mastery Map, Scheduler, Lecture Capture and Commute Mode.
 *
 * - Every access is wrapped in try/catch; when storage is blocked, data lives in memory for this tab.
 * - Keys are versioned (".v1"); malformed items are dropped on read instead of throwing.
 * - Subscribers are notified on save/remove and on the window "storage" event (other tabs).
 * - sessionsRepo is an adapter over sessions.ts: same key, same stored format, so nothing breaks.
 * - Never store API keys here (keys live only in settings.ts).
 */
import { useMemo, useSyncExternalStore } from 'react'
import type { HelpStyle, ReplyLanguage, SessionMode } from '../llm/types.ts'
import { getSessions, useSessions } from './sessions.ts'
import type { SessionRecord } from './sessions.ts'
import { getHistory } from './history.ts'
import type { LessonRecord } from './history.ts'
import { getSettings, useSettings } from './settings.ts'
import { DEMO_PROGRESS } from '../demo/index.ts'

export type { SessionRecord }

/** localStorage keys owned by this module (sessions keep the key sessions.ts already uses). */
export const STORAGE_KEYS = {
  sessions: 'soch.sessions.v1',
  concepts: 'soch.concepts.v1',
  schedule: 'soch.schedule.v1',
  slots: 'soch.slots.v1',
  lectures: 'soch.lectures.v1',
} as const

// ---------- Records ----------

/** Same buckets as the Viva readiness map. */
export type ConceptStatus = 'can-explain' | 'shaky' | 'cant-explain-yet'

/** One explain-back score for a concept. */
export interface ConceptScore {
  score: number
  at: number
  sessionId?: string
  style?: HelpStyle
}

/** One concept the student has met (a node on the Mastery Map). */
export interface ConceptRecord {
  id: string
  /** Short name, e.g. "List vs set lookup". */
  name: string
  mode: SessionMode
  /** The one-sentence key concept from the lesson plan. */
  keyConcept: string
  /** Latest and best explain-back scores, 1–5 (0 = never scored, e.g. only met in a lecture). */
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
  /** Every score, oldest first (newest 20 kept). */
  scores?: ConceptScore[]
  /** Where it came from: an explain-back, or a captured lecture (not scored yet). */
  source?: 'session' | 'lecture'
  /** Lectures (LectureRecord.id) that mentioned it. */
  lectureIds?: string[]
}

/** A spaced-revision item for the Scheduler / Commute Mode (one per concept). */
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

export type SlotType = 'normal' | 'commute'

/** A weekly study slot the student added on the Scheduler. */
export interface StudySlot {
  id: string
  /** 0 = Sunday … 6 = Saturday */
  day: number
  /** "HH:MM", 24-hour */
  time: string
  minutes: number
  type: SlotType
  createdAt: number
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
  /** Short notes (one line each). */
  notes?: string[]
  /** Practice / explain-back questions generated from the lecture. */
  questions?: string[]
  /** Concepts found in it (ConceptRecord.id). */
  conceptIds?: string[]
  /** "audio" when transcribed, "text" when the student pasted notes. */
  source?: 'audio' | 'text'
}

// ---------- Generic repository ----------

export interface Repo<T extends { id: string }> {
  /** All items, newest first (insertion order: last saved first). */
  list(): T[]
  get(id: string): T | undefined
  /** Insert or replace by id. */
  save(item: T): void
  /** Insert or replace several at once (one write, one notification). */
  saveMany(items: T[]): void
  remove(id: string): void
  clear(): void
  /** Called after any change (this tab or another). Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void
}

function isItem(v: unknown): v is { id: string } {
  return !!v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'string'
}

/** A localStorage-backed repository under `key`. `valid` drops malformed items on read. */
export function createRepo<T extends { id: string }>(
  key: string,
  opts: { valid?: (v: unknown) => boolean; max?: number } = {},
): Repo<T> {
  const valid = opts.valid ?? isItem
  const max = opts.max ?? 500
  const listeners = new Set<() => void>()

  const load = (): T[] => {
    try {
      const raw = localStorage.getItem(key)
      const parsed: unknown = raw ? JSON.parse(raw) : []
      return Array.isArray(parsed) ? (parsed.filter((v) => isItem(v) && valid(v)) as T[]) : []
    } catch {
      return []
    }
  }

  let items: T[] = load()
  const emit = () => listeners.forEach((l) => l())
  const persist = () => {
    try {
      localStorage.setItem(key, JSON.stringify(items))
    } catch {
      // storage full / blocked: keep in memory for this tab
    }
    emit()
  }

  try {
    window.addEventListener('storage', (e) => {
      if (e.key === key || e.key === null) {
        items = load()
        emit()
      }
    })
  } catch {
    // non-browser
  }

  return {
    list: () => items,
    get: (id) => items.find((i) => i.id === id),
    save(item) {
      items = [item, ...items.filter((i) => i.id !== item.id)].slice(0, max)
      persist()
    },
    saveMany(next) {
      if (!next.length) return
      const ids = new Set(next.map((i) => i.id))
      items = [...next, ...items.filter((i) => !ids.has(i.id))].slice(0, max)
      persist()
    },
    remove(id) {
      items = items.filter((i) => i.id !== id)
      persist()
    },
    clear() {
      items = []
      persist()
    },
    subscribe(l) {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
  }
}

/**
 * Sessions: an adapter over sessions.ts (same key and format; sessions.ts keeps owning the writes it does).
 * Writes here go to localStorage and then fire a same-tab "storage" event so sessions.ts reloads.
 */
function createSessionsRepo(): Repo<SessionRecord> {
  const key = STORAGE_KEYS.sessions
  // sessions.ts stores oldest first; the repo lists newest first. Cache so useSyncExternalStore is stable.
  let src: SessionRecord[] | null = null
  let cached: SessionRecord[] = []
  const list = () => {
    const s = getSessions()
    if (s !== src) {
      src = s
      cached = [...s].reverse()
    }
    return cached
  }
  const write = (next: SessionRecord[]) => {
    try {
      localStorage.setItem(key, JSON.stringify(next))
      window.dispatchEvent(new StorageEvent('storage', { key }))
    } catch {
      // storage blocked: sessions.ts keeps its in-memory copy
    }
  }
  const listeners = new Set<() => void>()
  let unsubscribe: (() => void) | null = null
  return {
    list,
    get: (id) => getSessions().find((s) => s.id === id),
    save: (item) => {
      const s = getSessions()
      write(s.some((x) => x.id === item.id) ? s.map((x) => (x.id === item.id ? item : x)) : [...s, item])
    },
    saveMany: (items) => {
      const ids = new Set(items.map((i) => i.id))
      write([...getSessions().filter((x) => !ids.has(x.id)), ...items])
    },
    remove: (id) => write(getSessions().filter((s) => s.id !== id)),
    clear: () => write([]),
    subscribe(l) {
      listeners.add(l)
      // sessions.ts has no exported subscribe; listen to its storage event + our own writes.
      if (!unsubscribe) {
        const onStorage = (e: StorageEvent) => {
          if (e.key === key || e.key === null) queueMicrotask(() => listeners.forEach((x) => x()))
        }
        try {
          window.addEventListener('storage', onStorage)
          unsubscribe = () => window.removeEventListener('storage', onStorage)
        } catch {
          // non-browser
        }
      }
      return () => {
        listeners.delete(l)
        if (!listeners.size && unsubscribe) {
          unsubscribe()
          unsubscribe = null
        }
      }
    },
  }
}

const hasStr = (r: Record<string, unknown>, k: string) => typeof r[k] === 'string'
const hasNum = (r: Record<string, unknown>, k: string) => typeof r[k] === 'number' && Number.isFinite(r[k])

export const sessionsRepo: Repo<SessionRecord> = createSessionsRepo()
export const conceptsRepo: Repo<ConceptRecord> = createRepo<ConceptRecord>(STORAGE_KEYS.concepts, {
  valid: (v) => {
    const r = v as Record<string, unknown>
    return hasStr(r, 'name') && hasNum(r, 'lastSeenAt') && Array.isArray(r.sessionIds)
  },
})
export const scheduleRepo: Repo<ScheduleItem> = createRepo<ScheduleItem>(STORAGE_KEYS.schedule, {
  valid: (v) => {
    const r = v as Record<string, unknown>
    return hasStr(r, 'conceptId') && hasNum(r, 'dueAt') && hasNum(r, 'intervalDays')
  },
})
export const slotsRepo: Repo<StudySlot> = createRepo<StudySlot>(STORAGE_KEYS.slots, {
  max: 50,
  valid: (v) => {
    const r = v as Record<string, unknown>
    return hasNum(r, 'day') && hasStr(r, 'time') && /^\d{2}:\d{2}$/.test(r.time as string) && hasNum(r, 'minutes')
  },
})
export const lecturesRepo: Repo<LectureRecord> = createRepo<LectureRecord>(STORAGE_KEYS.lectures, {
  max: 50,
  valid: (v) => {
    const r = v as Record<string, unknown>
    return hasStr(r, 'title') && hasStr(r, 'transcript') && hasNum(r, 'createdAt')
  },
})

/** React hook: the repo's items, re-rendering on change (useSyncExternalStore). */
export function useRepoItems<T extends { id: string }>(repo: Repo<T>): T[] {
  return useSyncExternalStore(repo.subscribe, repo.list, repo.list)
}

export function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

// ---------- Concepts + mastery ----------

const DAY = 86_400_000

/** Stable id for a concept name ("For Loops (Python)" and "for loops  (python)" are the same concept). */
export function conceptKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** Status bucket for a score: 4–5 can explain, 3 shaky, 1–2 can't explain yet. */
export function conceptStatus(score: number): ConceptStatus {
  if (score >= 3.75) return 'can-explain'
  if (score >= 2.75) return 'shaky'
  return 'cant-explain-yet'
}

/**
 * Weighted recent average: the newest score counts most, each older one 0.6× the one after it
 * (last 6 only), so one good answer after two bad ones lifts mastery but doesn't erase the history.
 */
export function weightedMastery(scores: readonly { score: number }[]): number | null {
  const recent = scores.slice(-6)
  if (!recent.length) return null
  let sum = 0
  let weights = 0
  recent.forEach((s, i) => {
    const w = 0.6 ** (recent.length - 1 - i)
    sum += s.score * w
    weights += w
  })
  return Math.round((sum / weights) * 10) / 10
}

interface ScoreInput {
  name: string
  mode?: SessionMode
  keyConcept?: string
  score: number
  sessionId?: string
  style?: HelpStyle
  at?: number
}

function upsertScore(existing: ConceptRecord | undefined, input: ScoreInput): ConceptRecord {
  const at = input.at ?? Date.now()
  const score = Math.max(1, Math.min(5, Math.round(input.score)))
  const entry: ConceptScore = { score, at, sessionId: input.sessionId, style: input.style }
  const scores = [...(existing?.scores ?? []), entry].sort((a, b) => a.at - b.at).slice(-20)
  const mastery = weightedMastery(scores) ?? score
  const sessionIds = existing?.sessionIds ?? []
  return {
    id: existing?.id ?? conceptKey(input.name),
    name: existing?.name ?? input.name.trim(),
    mode: input.mode ?? existing?.mode ?? 'subject',
    keyConcept: input.keyConcept?.trim() || existing?.keyConcept || '',
    lastScore: scores[scores.length - 1].score,
    bestScore: Math.max(existing?.bestScore ?? 0, score),
    attempts: scores.length,
    status: conceptStatus(mastery),
    firstSeenAt: Math.min(existing?.firstSeenAt ?? at, at),
    lastSeenAt: Math.max(existing?.lastSeenAt ?? at, at),
    sessionIds: input.sessionId && !sessionIds.includes(input.sessionId) ? [...sessionIds, input.sessionId] : sessionIds,
    related: existing?.related,
    scores,
    source: 'session',
    lectureIds: existing?.lectureIds,
  }
}

/**
 * After an explain-back: create/update the concept, its status and its revision schedule.
 * Call as recordConceptScore("Ohm's law", 4) or with the full object from a finished session.
 */
export function recordConceptScore(concept: string, score: number, extra?: Omit<ScoreInput, 'name' | 'score'>): ConceptRecord
export function recordConceptScore(input: ScoreInput): ConceptRecord
export function recordConceptScore(
  a: string | ScoreInput,
  score?: number,
  extra?: Omit<ScoreInput, 'name' | 'score'>,
): ConceptRecord {
  const input: ScoreInput = typeof a === 'string' ? { ...extra, name: a, score: score ?? 0 } : a
  if (!input.name.trim()) throw new Error('recordConceptScore: empty concept name')
  const id = conceptKey(input.name)
  const existing = conceptsRepo.get(id)
  // Same session scored twice (e.g. a retry): replace, don't double-count.
  const base =
    existing && input.sessionId
      ? { ...existing, scores: (existing.scores ?? []).filter((s) => s.sessionId !== input.sessionId) }
      : existing
  const rec = upsertScore(base, input)
  conceptsRepo.save(rec)
  scheduleReview(rec.id, rec.lastScore, input.at ?? Date.now())
  return rec
}

/** Concepts met in a lecture (not scored yet). Existing concepts just get the lecture linked. */
export function addLectureConcepts(names: string[], lectureId: string, mode: SessionMode = 'subject', at = Date.now()): string[] {
  const out: ConceptRecord[] = []
  for (const raw of names) {
    const name = raw.trim()
    if (!name) continue
    const id = conceptKey(name)
    if (out.some((c) => c.id === id)) continue
    const existing = conceptsRepo.get(id)
    const lectureIds = [...new Set([...(existing?.lectureIds ?? []), lectureId])]
    out.push(
      existing
        ? { ...existing, lectureIds }
        : {
            id,
            name,
            mode,
            keyConcept: '',
            lastScore: 0,
            bestScore: 0,
            attempts: 0,
            status: 'cant-explain-yet',
            firstSeenAt: at,
            lastSeenAt: at,
            sessionIds: [],
            scores: [],
            source: 'lecture',
            lectureIds,
          },
    )
  }
  conceptsRepo.saveMany(out)
  // New, never-tested concepts are due right away so the Scheduler picks them up.
  const due = out.filter((c) => !scheduleRepo.list().some((s) => s.conceptId === c.id))
  scheduleRepo.saveMany(due.map((c) => ({ id: c.id, conceptId: c.id, dueAt: at, intervalDays: 0.5, ease: 2.3, reviews: 0 })))
  return out.map((c) => c.id)
}

/** A concept as the Mastery Map shows it. */
export interface MasteryEntry {
  id: string
  name: string
  mode: SessionMode
  keyConcept: string
  /** Weighted recent average 1–5, or null when never scored. */
  mastery: number | null
  /** 'new' = met (e.g. in a lecture) but never explained back. */
  group: 'strong' | 'shaky' | 'weak' | 'new'
  attempts: number
  /** Oldest first. */
  scores: ConceptScore[]
  lastSeenAt: number
  /** Last score minus the one before it (trend arrow), or 0. */
  trend: number
  sessionIds: string[]
  lectureIds: string[]
}

export function masteryGroup(mastery: number | null): MasteryEntry['group'] {
  if (mastery === null) return 'new'
  const s = conceptStatus(mastery)
  return s === 'can-explain' ? 'strong' : s === 'shaky' ? 'shaky' : 'weak'
}

/** Short concept name for a saved session (its topic; the key-concept sentence as a fallback). */
export function sessionConceptName(s: Pick<SessionRecord, 'topic' | 'keyConcept' | 'question'>): string {
  return (s.topic || s.keyConcept || s.question || '').trim().slice(0, 80)
}

/**
 * Per-concept mastery, derived from saved sessions plus the concepts repo (lecture concepts, scores
 * recorded with recordConceptScore). A session already recorded in the repo is not counted twice.
 * `extraSessions` defaults to the demo data when Settings → "show demo data" is on. Weakest first.
 */
export function getMastery(extraSessions: readonly SessionRecord[] = settingsDemo(getSettings().showDemoData)): MasteryEntry[] {
  return computeMastery(conceptsRepo.list(), [...getSessions(), ...extraSessions])
}

export function computeMastery(concepts: readonly ConceptRecord[], sessions: readonly SessionRecord[]): MasteryEntry[] {
  const map = new Map<string, ConceptRecord>()
  for (const c of concepts) map.set(c.id, { ...c, scores: c.scores ?? [] })
  const counted = new Set(concepts.flatMap((c) => (c.scores ?? []).map((s) => s.sessionId).filter(Boolean)))
  for (const s of sessions) {
    if (counted.has(s.id)) continue
    const name = sessionConceptName(s)
    if (!name || !(s.score >= 1)) continue
    const id = conceptKey(name)
    map.set(
      id,
      upsertScore(map.get(id), { name, mode: s.mode, keyConcept: s.keyConcept, score: s.score, sessionId: s.id, style: s.style, at: s.timestamp }),
    )
  }
  return [...map.values()]
    .map((c): MasteryEntry => {
      const scores = c.scores ?? []
      const mastery = weightedMastery(scores)
      return {
        id: c.id,
        name: c.name,
        mode: c.mode,
        keyConcept: c.keyConcept,
        mastery,
        group: masteryGroup(mastery),
        attempts: scores.length,
        scores,
        lastSeenAt: c.lastSeenAt,
        trend: scores.length > 1 ? scores[scores.length - 1].score - scores[scores.length - 2].score : 0,
        sessionIds: c.sessionIds,
        lectureIds: c.lectureIds ?? [],
      }
    })
    .sort((a, b) => (a.mastery ?? 0) - (b.mastery ?? 0) || b.lastSeenAt - a.lastSeenAt)
}

let demoCache: { day: number; sessions: SessionRecord[] } | null = null

/** The 8 weeks of demo progress (Settings → "show demo data") as session records, ids "demo-…". Stable per day. */
export function demoSessions(now: number = Date.now()): SessionRecord[] {
  const day = Math.floor(now / DAY)
  if (demoCache?.day === day) return demoCache.sessions
  const sessions = DEMO_PROGRESS.map((d, i): SessionRecord => ({
    id: `demo-${i}`,
    mode: d.mode === 'code' ? 'code' : 'subject',
    style: d.style === 'fast' ? 'fast' : d.style === 'copilot' ? 'copilot' : 'learn',
    topic: d.topic,
    question: d.topic,
    score: d.score,
    gotRight: '',
    toAdd: '',
    keyConcept: '',
    timestamp: (day - d.daysAgo) * DAY + 17 * 3600_000,
  }))
  demoCache = { day, sessions }
  return sessions
}

/** Demo sessions when Settings → "show demo data" is on, else none. */
function settingsDemo(show: boolean): SessionRecord[] {
  return show ? demoSessions() : []
}

/** React hook for getMastery: recomputes when sessions, concepts or the demo-data setting change. */
export function useMastery(): MasteryEntry[] {
  const sessions = useSessions()
  const concepts = useRepoItems(conceptsRepo)
  const { showDemoData } = useSettings()
  return useMemo(() => computeMastery(concepts, [...sessions, ...settingsDemo(showDemoData)]), [concepts, sessions, showDemoData])
}

// ---------- Spaced repetition ----------

/** Days until the next review for a given (weighted) mastery, before ease is applied. */
function baseInterval(score: number): number {
  if (score < 2.75) return 0.5 // weak: back within the day
  if (score < 3.75) return 1.5 // shaky: in a day or two
  return 3 // strong: a few days, then growing
}

/**
 * Schedule the next review of a concept after it was scored (SM-2 style): weak scores reset the gap
 * to half a day and lower the ease; strong scores multiply the gap by the ease.
 */
export function scheduleReview(conceptId: string, score: number, now: number = Date.now()): ScheduleItem {
  const prev = scheduleRepo.list().find((s) => s.conceptId === conceptId)
  const ease = Math.max(1.3, Math.min(3, (prev?.ease ?? 2.3) + (score >= 5 ? 0.15 : score >= 4 ? 0.05 : score === 3 ? -0.1 : -0.25)))
  const intervalDays =
    score >= 4 && prev && prev.reviews > 0 && (prev.lastScore ?? 0) >= 4
      ? Math.min(60, Math.max(baseInterval(score), prev.intervalDays * ease))
      : baseInterval(score)
  const item: ScheduleItem = {
    id: prev?.id ?? conceptId,
    conceptId,
    dueAt: now + intervalDays * DAY,
    intervalDays,
    ease,
    reviews: (prev?.reviews ?? 0) + 1,
    lastReviewedAt: now,
    lastScore: score,
  }
  scheduleRepo.save(item)
  return item
}

/** Items due at or before `now`, most overdue first. */
export function dueItems(now: number = Date.now()): ScheduleItem[] {
  return scheduleRepo
    .list()
    .filter((s) => s.dueAt <= now)
    .sort((a, b) => a.dueAt - b.dueAt)
}

/** Schedule state for every concept: stored items, or one derived from its mastery for concepts without one. */
export function scheduleFor(entries: readonly MasteryEntry[], stored: readonly ScheduleItem[] = scheduleRepo.list()): ScheduleItem[] {
  const byConcept = new Map(stored.map((s) => [s.conceptId, s]))
  return entries.map((e) => {
    const s = byConcept.get(e.id)
    if (s) return s
    const interval = e.mastery === null ? 0.5 : baseInterval(e.mastery)
    return { id: e.id, conceptId: e.id, dueAt: e.lastSeenAt + interval * DAY, intervalDays: interval, ease: 2.3, reviews: e.attempts }
  })
}

// ---------- Study slots → upcoming sessions ----------

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

/** One planned study session: a slot occurrence filled with concepts to revise. */
export interface PlannedSession {
  slotId: string
  type: SlotType
  start: number
  minutes: number
  concepts: MasteryEntry[]
}

/** Next start time of a weekly slot at or after `from`. */
export function nextOccurrence(slot: Pick<StudySlot, 'day' | 'time'>, from: number): number {
  const [h, m] = slot.time.split(':').map(Number)
  const d = new Date(from)
  d.setHours(h, m, 0, 0)
  d.setDate(d.getDate() + ((slot.day - d.getDay() + 7) % 7))
  if (d.getTime() < from) d.setDate(d.getDate() + 7)
  return d.getTime()
}

/** How many concepts fit: ~8 min each in a normal slot, ~5 min each on a commute (audio only, quicker). */
export function conceptsPerSlot(slot: Pick<StudySlot, 'minutes' | 'type'>): number {
  return Math.max(1, Math.min(6, Math.floor(slot.minutes / (slot.type === 'commute' ? 5 : 8))))
}

/**
 * Fill upcoming slot occurrences (next `days` days) with concepts using spaced repetition: each slot
 * takes the concepts due by its start time, most overdue and weakest first. A concept placed in a slot
 * is assumed revised there and comes back after its interval, so weak concepts (short intervals)
 * reappear sooner. When nothing is due, the slot is topped up with the weakest concepts.
 */
export function planSessions(
  slots: readonly StudySlot[],
  entries: readonly MasteryEntry[],
  opts: { now?: number; days?: number; schedule?: readonly ScheduleItem[] } = {},
): PlannedSession[] {
  const now = opts.now ?? Date.now()
  const horizon = now + (opts.days ?? 7) * DAY
  const occurrences: { slot: StudySlot; start: number }[] = []
  for (const slot of slots) {
    for (let t = nextOccurrence(slot, now - slot.minutes * 60_000); t < horizon; t += 7 * DAY) occurrences.push({ slot, start: t })
  }
  occurrences.sort((a, b) => a.start - b.start)

  const byId = new Map(entries.map((e) => [e.id, e]))
  const due = new Map(scheduleFor(entries, opts.schedule).map((s) => [s.conceptId, { at: s.dueAt, interval: s.intervalDays }]))
  const weakness = (e: MasteryEntry) => (e.mastery === null ? 2.5 : e.mastery)
  const placed = new Map<string, number>()

  return occurrences.map(({ slot, start }) => {
    const n = conceptsPerSlot(slot)
    const ranked = [...due.entries()]
      .map(([id, d]) => ({ e: byId.get(id)!, d }))
      .filter((x) => x.e)
      .sort((a, b) => {
        const aDue = a.d.at <= start ? 0 : 1
        const bDue = b.d.at <= start ? 0 : 1
        return aDue - bDue || weakness(a.e) - weakness(b.e) || a.d.at - b.d.at
      })
    // Due (or due within a day) first; top up with the weakest others not already placed in the last day.
    const picked = ranked
      .filter((x) => x.d.at - start < DAY || start - (placed.get(x.e.id) ?? -Infinity) >= DAY)
      .slice(0, n)
    for (const p of picked) {
      due.set(p.e.id, { at: start + p.d.interval * DAY, interval: p.d.interval })
      placed.set(p.e.id, start)
    }
    return { slotId: slot.id, type: slot.type, start, minutes: slot.minutes, concepts: picked.map((p) => p.e) }
  })
}

/**
 * The next planned study session, for Commute Mode (pass type 'commute') or a "revise now" button.
 * With no slots of that type, returns an ad-hoc session right now with the most due / weakest concepts.
 * Null only when the student has no concepts yet.
 */
export function getNextSession(opts: { type?: SlotType; now?: number; minutes?: number } = {}): PlannedSession | null {
  const now = opts.now ?? Date.now()
  const entries = getMastery()
  if (!entries.length) return null
  const slots = slotsRepo.list().filter((s) => !opts.type || s.type === opts.type)
  const planned = planSessions(slots, entries, { now }).find((p) => p.concepts.length)
  if (planned) return planned
  const type = opts.type ?? 'normal'
  const minutes = opts.minutes ?? 15
  const adHoc: StudySlot = { id: 'now', day: new Date(now).getDay(), time: '00:00', minutes, type, createdAt: now }
  const sched = new Map(scheduleFor(entries).map((s) => [s.conceptId, s.dueAt]))
  const concepts = [...entries]
    .sort((a, b) => Number((sched.get(a.id) ?? 0) > now) - Number((sched.get(b.id) ?? 0) > now) || (a.mastery ?? 2.5) - (b.mastery ?? 2.5))
    .slice(0, conceptsPerSlot(adHoc))
  return { slotId: adHoc.id, type, start: now, minutes, concepts }
}

// ---------- History (read helpers for the History screen) ----------

/** A saved session joined with its lesson conversation (when history saving was on). */
export interface HistoryEntry {
  id: string
  session?: SessionRecord
  lesson?: LessonRecord
  mode: SessionMode
  style: HelpStyle
  question: string
  concept: string
  keyConcept: string
  score: number | null
  at: number
}

/** Sessions + lessons, newest first, matched by question text (lessons don't carry the session id). */
export function historyEntries(
  sessions: readonly SessionRecord[] = getSessions(),
  lessons: readonly LessonRecord[] = getHistory(),
): HistoryEntry[] {
  const used = new Set<string>()
  const out: HistoryEntry[] = sessions.map((s) => {
    const lesson = lessons.find(
      (l) => !used.has(l.id) && l.question.trim() === s.question.trim() && Math.abs(l.updatedAt - s.timestamp) < 6 * 3600_000,
    )
    if (lesson) used.add(lesson.id)
    return {
      id: s.id,
      session: s,
      lesson,
      mode: s.mode,
      style: s.style,
      question: s.question || s.topic,
      concept: sessionConceptName(s),
      keyConcept: s.keyConcept,
      score: s.score,
      at: s.timestamp,
    }
  })
  for (const l of lessons) {
    if (used.has(l.id)) continue
    out.push({
      id: l.id,
      lesson: l,
      mode: l.mode,
      style: l.style,
      question: l.question,
      concept: (l.topic || l.keyConcept || l.question).slice(0, 80),
      keyConcept: l.keyConcept ?? '',
      score: l.result?.score ?? null,
      at: l.updatedAt,
    })
  }
  return out.sort((a, b) => b.at - a.at)
}

/** Case-insensitive search over question, concept, key concept, mode, style and the conversation. */
export function searchHistory(query: string, entries: readonly HistoryEntry[] = historyEntries()): HistoryEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return [...entries]
  return entries.filter((e) => {
    const hay = [e.question, e.concept, e.keyConcept, e.mode, e.style, ...(e.lesson?.messages.map((m) => m.text) ?? [])]
      .join(' ')
      .toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}
