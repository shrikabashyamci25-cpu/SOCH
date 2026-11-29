/**
 * Game layer for the intro screen: XP, levels, a daily streak and badges, all computed from the
 * student's REAL saved sessions (never the demo data). XP rewards understanding (explain-back score)
 * and Learn mode over Fast, matching SOCH's anti-dependence goal.
 */
import { useMemo } from 'react'
import { showToast } from '../app/toast.ts'
import { useSessions } from '../store/sessions.ts'
import type { SessionRecord } from '../store/sessions.ts'

/** XP for one finished session. */
export function sessionXp(s: Pick<SessionRecord, 'score' | 'style' | 'honestyFlagged'>): number {
  const styleBonus = s.style === 'learn' ? 20 : s.style === 'copilot' ? 10 : 0
  return 10 + Math.max(0, Math.min(5, Math.round(s.score))) * 10 + styleBonus + (s.honestyFlagged ? 10 : 0)
}

export const LEVELS = [
  { name: 'Curious', xp: 0 },
  { name: 'Thinker', xp: 100 },
  { name: 'Explainer', xp: 250 },
  { name: 'Problem Solver', xp: 500 },
  { name: 'Mentor', xp: 850 },
  { name: 'Guru', xp: 1300 },
] as const

export interface LevelInfo {
  level: number
  name: string
  xp: number
  /** XP at the start of this level and of the next one (null at max level). */
  floor: number
  next: number | null
  /** 0–1 progress through this level. */
  progress: number
}

export function levelFor(xp: number): LevelInfo {
  let i = 0
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++
  const floor = LEVELS[i].xp
  const next = i + 1 < LEVELS.length ? LEVELS[i + 1].xp : null
  return { level: i + 1, name: LEVELS[i].name, xp, floor, next, progress: next === null ? 1 : (xp - floor) / (next - floor) }
}

function dayKey(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

/** Days in a row with at least one session, ending today (or yesterday, so the streak isn't lost before you study today). */
export function streakDays(sessions: Pick<SessionRecord, 'timestamp'>[], now = Date.now()): number {
  const days = new Set(sessions.map((s) => dayKey(s.timestamp)))
  const day = new Date(now)
  if (!days.has(dayKey(day.getTime()))) day.setDate(day.getDate() - 1)
  let n = 0
  while (days.has(dayKey(day.getTime()))) {
    n++
    day.setDate(day.getDate() - 1)
  }
  return n
}

export interface Badge {
  id: string
  icon: string
  name: string
  /** How to earn it (shown on locked badges too). */
  how: string
  earned: boolean
}

export function badgesFor(sessions: SessionRecord[], streak: number): Badge[] {
  const has = (f: (s: SessionRecord) => boolean) => sessions.some(f)
  return [
    { id: 'first', icon: 'flag', name: 'First step', how: 'Finish one explain-back', earned: sessions.length > 0 },
    { id: 'perfect', icon: 'star', name: 'Perfect 5', how: 'Score 5/5 explaining it back', earned: has((s) => s.score >= 5) },
    { id: 'learner', icon: 'school', name: 'Learn lover', how: 'Do 5 sessions in Learn mode', earned: sessions.filter((s) => s.style === 'learn').length >= 5 },
    { id: 'truth', icon: 'fact_check', name: 'Truth seeker', how: 'Trigger the honesty check', earned: has((s) => !!s.honestyFlagged) },
    { id: 'fire', icon: 'local_fire_department', name: 'On fire', how: 'Study 3 days in a row', earned: streak >= 3 },
    { id: 'allround', icon: 'emoji_events', name: 'All-rounder', how: 'Use both Code and Subject', earned: has((s) => s.mode === 'code') && has((s) => s.mode === 'subject') },
  ]
}

export interface PlayerStats {
  level: LevelInfo
  streak: number
  sessions: number
  badges: Badge[]
}

export function playerStats(sessions: SessionRecord[], now = Date.now()): PlayerStats {
  const xp = sessions.reduce((n, s) => n + sessionXp(s), 0)
  const streak = streakDays(sessions, now)
  return { level: levelFor(xp), streak, sessions: sessions.length, badges: badgesFor(sessions, streak) }
}

/** After a session is saved: a small toast for a level-up and for each newly earned badge. */
export function celebrate(before: PlayerStats, after: PlayerStats): void {
  if (after.level.level > before.level.level) {
    showToast({
      tone: 'success',
      title: `Level up! You're now Level ${after.level.level} · ${after.level.name}`,
      body: after.level.next === null ? 'That is the top level. Keep your streak going.' : `${after.level.next - after.level.xp} XP to the next level.`,
      durationMs: 6000,
    })
  }
  const had = new Set(before.badges.filter((b) => b.earned).map((b) => b.id))
  for (const b of after.badges) {
    if (b.earned && !had.has(b.id)) {
      showToast({ tone: 'success', title: `Badge unlocked: ${b.name}`, body: b.how + '.', durationMs: 6000 })
    }
  }
}

/** Live player stats from saved sessions (for nav chips, Home and Progress). */
export function usePlayer(): PlayerStats {
  const sessions = useSessions()
  return useMemo(() => playerStats(sessions), [sessions])
}
