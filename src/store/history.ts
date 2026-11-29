/* Lesson history: every Code / Subject lesson's conversation, saved on this device so it can be reopened. */
import { useSyncExternalStore } from 'react'
import type { HelpStyle, SessionMode } from '../llm/types.ts'

export interface HistoryMessage {
  role: 'you' | 'soch'
  text: string
}

export interface LessonRecord {
  id: string
  mode: SessionMode
  style: HelpStyle
  question: string
  topic?: string
  keyConcept?: string
  startedAt: number
  updatedAt: number
  messages: HistoryMessage[]
  /** Course material files whose passages were used for this lesson. */
  materials?: string[]
  /** Files attached to this lesson (ids in the local file store, see store/material.ts). */
  attachments?: { id: string; name: string }[]
  /** Explain-back result, once the lesson is finished. */
  result?: { score: number; gotRight: string; toAdd: string }
}

const STORAGE_KEY = 'soch.history.v1'
const ENABLED_KEY = 'soch.history.enabled'
/** Keeps localStorage small: newest 100 lessons, 80 messages each, long messages trimmed. */
const MAX_LESSONS = 100
const MAX_MESSAGES = 80
const MAX_TEXT = 2000

function isRecord(v: unknown): v is LessonRecord {
  if (!v || typeof v !== 'object') return false
  const r = v as Record<string, unknown>
  return typeof r.id === 'string' && typeof r.question === 'string' && Array.isArray(r.messages) && typeof r.updatedAt === 'number'
}

function load(): LessonRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter(isRecord) : []
  } catch {
    return []
  }
}

function loadEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) !== 'off'
  } catch {
    return true
  }
}

let lessons: LessonRecord[] = load()
let enabled = loadEnabled()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lessons))
  } catch {
    // storage full / blocked: keep in memory for this tab
  }
  emit()
}

function trim(r: LessonRecord): LessonRecord {
  return {
    ...r,
    question: r.question.slice(0, MAX_TEXT),
    messages: r.messages.slice(-MAX_MESSAGES).map((m) => ({ role: m.role, text: m.text.slice(0, MAX_TEXT) })),
  }
}

/** Insert or update a lesson (newest first). No-op while history saving is turned off. */
export function saveLesson(r: LessonRecord): void {
  if (!enabled) return
  const rest = lessons.filter((l) => l.id !== r.id)
  lessons = [trim(r), ...rest].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_LESSONS)
  persist()
}

export function deleteLesson(id: string): void {
  lessons = lessons.filter((l) => l.id !== id)
  persist()
}

export function clearHistory(): void {
  lessons = []
  persist()
}

export function getHistory(): LessonRecord[] {
  return lessons
}

export function historyEnabled(): boolean {
  return enabled
}

export function setHistoryEnabled(on: boolean): void {
  enabled = on
  try {
    localStorage.setItem(ENABLED_KEY, on ? 'on' : 'off')
  } catch {
    // keep for this tab
  }
  emit()
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

try {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY || e.key === ENABLED_KEY) {
      lessons = load()
      enabled = loadEnabled()
      emit()
    }
  })
} catch {
  // non-browser
}

export function useHistory(): LessonRecord[] {
  return useSyncExternalStore(subscribe, getHistory, getHistory)
}

export function useHistoryEnabled(): boolean {
  return useSyncExternalStore(subscribe, historyEnabled, historyEnabled)
}

export function newLessonId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}
