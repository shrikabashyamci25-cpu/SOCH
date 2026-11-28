/* Progress maths + the dependence nudge rule. Pure functions, no React. */
import type { HelpStyle, SessionMode } from '../llm/types.ts'
import type { SessionRecord } from '../store/sessions.ts'
import { DEMO_PROGRESS } from '../demo/index.ts'

const DAY = 24 * 60 * 60 * 1000
const WEEK = 7 * DAY

/** A session as the Progress screen sees it: real or preloaded demo. */
export interface ProgressSession {
  id: string
  mode: SessionMode
  style: HelpStyle
  topic: string
  score: number
  timestamp: number
  demo: boolean
}

export const NUDGE_WINDOW = 3
export const NUDGE_TEXT = "You've been using Fast a lot. Try Learn mode for the next one?"

const MODES: readonly SessionMode[] = ['code', 'subject']
const STYLES: readonly HelpStyle[] = ['learn', 'copilot', 'fast']

function oneOf<T extends string>(v: string, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(v) ? (v as T) : fallback
}

/** Demo sessions dated relative to `now` (noon of that day) so the chart always looks current. */
export function demoSessions(now: number = Date.now()): ProgressSession[] {
  const noon = new Date(now)
  noon.setHours(12, 0, 0, 0)
  return DEMO_PROGRESS.map((d, i) => ({
    id: `demo-${i}`,
    mode: oneOf(d.mode, MODES, 'code'),
    style: oneOf(d.style, STYLES, 'learn'),
    topic: d.topic,
    score: d.score,
    timestamp: noon.getTime() - d.daysAgo * DAY,
    demo: true,
  }))
}

/** Real sessions (plus demo ones when enabled), oldest first. */
export function progressSessions(real: readonly SessionRecord[], includeDemo: boolean, now = Date.now()): ProgressSession[] {
  const mine: ProgressSession[] = real.map((r) => ({
    id: r.id,
    mode: r.mode,
    style: r.style,
    topic: r.topic,
    score: r.score,
    timestamp: r.timestamp,
    demo: false,
  }))
  const all = includeDemo ? [...demoSessions(now), ...mine] : mine
  return all.sort((a, b) => a.timestamp - b.timestamp)
}

export function average(nums: readonly number[]): number {
  return nums.length ? nums.reduce((s, n) => s + n, 0) / nums.length : 0
}

export function fastShare(list: readonly ProgressSession[]): number {
  return list.length ? list.filter((s) => s.style === 'fast').length / list.length : 0
}

export interface WeekBucket {
  /** "Wk 1" = oldest */
  label: string
  /** Start of the week, ms */
  start: number
  sessions: number
  /** 0–100, null when the week has no sessions */
  fastPct: number | null
  avgScore: number | null
}

/** Rolling 7-day buckets ending today, oldest first. Up to `maxWeeks`. */
export function weeklyBuckets(list: readonly ProgressSession[], now = Date.now(), maxWeeks = 8): WeekBucket[] {
  if (!list.length) return []
  const oldest = list[0].timestamp
  const weeks = Math.min(maxWeeks, Math.max(1, Math.ceil((now - oldest) / WEEK)))
  const buckets: WeekBucket[] = []
  for (let w = weeks - 1; w >= 0; w--) {
    const end = now - w * WEEK
    const start = end - WEEK
    const inWeek = list.filter((s) => s.timestamp > start && s.timestamp <= end)
    buckets.push({
      label: `Wk ${weeks - w}`,
      start,
      sessions: inWeek.length,
      fastPct: inWeek.length ? Math.round(fastShare(inWeek) * 100) : null,
      avgScore: inWeek.length ? Math.round(average(inWeek.map((s) => s.score)) * 10) / 10 : null,
    })
  }
  return buckets
}

export interface NudgeCheck {
  show: boolean
  recentFastPct: number
  previousFastPct: number
  recentAvg: number
  previousAvg: number
}

/**
 * Dependence rule: over the last 3 sessions, Fast usage went UP and the average
 * explain-back score went DOWN, both compared with the 3 sessions before them.
 */
export function checkDependence(list: readonly ProgressSession[], window = NUDGE_WINDOW): NudgeCheck {
  const recent = list.slice(-window)
  const previous = list.slice(-2 * window, -window)
  const res: NudgeCheck = {
    show: false,
    recentFastPct: Math.round(fastShare(recent) * 100),
    previousFastPct: Math.round(fastShare(previous) * 100),
    recentAvg: average(recent.map((s) => s.score)),
    previousAvg: average(previous.map((s) => s.score)),
  }
  if (recent.length < window || previous.length < window) return res
  res.show = res.recentFastPct > res.previousFastPct && res.recentAvg < res.previousAvg
  return res
}
