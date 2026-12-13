/**
 * Light gamification: the study streak shown on Home. Read-only; derived from saved sessions
 * (plus the demo sessions when Settings → "show demo data" is on, like the Mastery Map).
 */
import { useMemo } from 'react'
import { demoSessions } from '../store/repo.ts'
import { useSessions } from '../store/sessions.ts'
import { useSettings } from '../store/settings.ts'

const DAY = 86_400_000

function dayIndex(ms: number): number {
  const d = new Date(ms)
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY)
}

/**
 * Consecutive days (local time) with at least one session, ending today, or yesterday if nothing
 * has been done yet today (the streak isn't lost until the day is over). 0 when there is none.
 */
export function streakDays(timestamps: readonly number[], now: number = Date.now()): number {
  const days = new Set(timestamps.map(dayIndex))
  let day = dayIndex(now)
  if (!days.has(day)) day -= 1
  let n = 0
  while (days.has(day)) {
    n++
    day--
  }
  return n
}

/** React hook: the current streak, live as sessions are saved. */
export function useStreakDays(): number {
  const sessions = useSessions()
  const { showDemoData } = useSettings()
  return useMemo(() => {
    const all = showDemoData ? [...sessions, ...demoSessions()] : sessions
    return streakDays(all.map((s) => s.timestamp))
  }, [sessions, showDemoData])
}
