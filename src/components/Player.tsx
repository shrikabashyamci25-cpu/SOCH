/* Subtle, "classy" game layer: level ring, XP bar, streak and badges, from the student's real sessions. */
import { Link } from 'react-router-dom'
import { usePlayer } from '../features/gamification.ts'
import type { PlayerStats } from '../features/gamification.ts'
import { Icon } from './ui.tsx'

/** Level number inside a thin progress ring (XP through the current level). */
export function LevelRing({ stats, size = 40 }: { stats: PlayerStats; size?: number }) {
  const { level } = stats
  const r = 16
  const c = 2 * Math.PI * r
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90">
        <circle cx="20" cy="20" r={r} fill="none" strokeWidth="3.5" className="stroke-surface-container-high" />
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="none"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0.02, level.progress))}
          className="stroke-primary transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span className="font-display text-title-md text-primary" style={{ fontSize: size * 0.38 }}>
        {level.level}
      </span>
    </span>
  )
}

function Streak({ stats }: { stats: PlayerStats }) {
  const on = stats.streak > 0
  return (
    <span className={`inline-flex items-center gap-0.5 text-label-sm tabular-nums ${on ? 'text-secondary' : 'text-on-surface-variant'}`}>
      <Icon name="local_fire_department" size={16} fill={on} />
      {stats.streak}
    </span>
  )
}

function label(stats: PlayerStats): string {
  const { level, streak } = stats
  return `Level ${level.level}, ${level.name}, ${level.xp} XP, ${streak}-day streak. Open achievements.`
}

/** Compact chip for the mobile header. */
export function PlayerChip() {
  const stats = usePlayer()
  return (
    <Link
      to="/progress"
      aria-label={label(stats)}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-outline-variant/50 bg-surface-container-lowest py-1 pr-3 pl-1 dark:bg-surface-container-low"
    >
      <LevelRing stats={stats} size={32} />
      <Streak stats={stats} />
    </Link>
  )
}

/** Small card for the desktop sidebar. */
export function SidebarPlayer() {
  const stats = usePlayer()
  const { level } = stats
  return (
    <Link
      to="/progress"
      aria-label={label(stats)}
      className="flex items-center gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-low p-3 transition-colors hover:border-primary/40 dark:bg-surface-container"
    >
      <LevelRing stats={stats} size={40} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-label-lg">{level.name}</span>
        <span className="flex items-center justify-between gap-2 text-label-sm font-normal text-on-surface-variant tabular-nums">
          {level.xp} XP
          <Streak stats={stats} />
        </span>
      </span>
    </Link>
  )
}

/** Slim progress strip for Home. */
export function PlayerStrip() {
  const stats = usePlayer()
  const { level, badges } = stats
  const next = badges.find((b) => !b.earned)
  const pct = Math.round(level.progress * 100)
  return (
    <section
      aria-label="Your level"
      className="flex flex-col gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 sm:flex-row sm:items-center sm:gap-5 lg:p-5 dark:bg-surface-container-low"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <LevelRing stats={stats} size={44} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="text-title-md">
              Level {level.level} · {level.name}
            </span>
            <span className="text-label-sm text-on-surface-variant tabular-nums">
              {level.next === null ? `${level.xp} XP` : `${level.xp} / ${level.next} XP`}
            </span>
          </p>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-surface-container-high"
            role="progressbar"
            aria-label="XP to next level"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
          >
            <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${Math.max(2, pct)}%` }} />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-label-sm text-on-surface-variant sm:justify-end">
        <span className="inline-flex items-center gap-1">
          <Streak stats={stats} /> day streak
        </span>
        <span className="inline-flex items-center gap-1">
          <Icon name="emoji_events" size={16} />
          {badges.filter((b) => b.earned).length}/{badges.length}
        </span>
        {next && (
          <Link to="/progress" className="inline-flex items-center gap-1 text-primary hover:underline">
            <Icon name={next.icon} size={16} />
            Next: {next.name}
          </Link>
        )}
      </div>
    </section>
  )
}

/** Achievements card for Progress: level, XP and every badge with how to earn it. */
export function Achievements() {
  const stats = usePlayer()
  const { level, badges } = stats
  return (
    <section
      aria-label="Achievements"
      className="flex flex-col gap-4 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-5 lg:p-7 dark:bg-surface-container-low"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <LevelRing stats={stats} size={52} />
          <div>
            <h2 className="text-title-lg">
              Level {level.level} · {level.name}
            </h2>
            <p className="text-body-md text-on-surface-variant tabular-nums">
              {level.next === null ? `${level.xp} XP · top level` : `${level.xp} XP · ${level.next - level.xp} XP to Level ${level.level + 1}`}
            </p>
          </div>
        </div>
        <p className="inline-flex items-center gap-1 text-label-lg text-on-surface-variant">
          <Streak stats={stats} /> day streak
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {badges.map((b) => (
          <li
            key={b.id}
            className={`flex flex-col items-center gap-1 rounded-xl p-3 text-center ${
              b.earned ? 'bg-primary-container/60 text-on-primary-container' : 'bg-surface-container-low text-on-surface-variant dark:bg-surface-container'
            }`}
          >
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-full ${
                b.earned ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface-variant/70'
              }`}
            >
              <Icon name={b.earned ? b.icon : 'lock'} size={20} fill={b.earned} />
            </span>
            <span className="text-label-lg">{b.name}</span>
            <span className="text-label-sm font-normal">{b.earned ? 'Earned' : b.how}</span>
          </li>
        ))}
      </ul>
      <p className="text-label-sm font-normal text-on-surface-variant">
        XP comes from explain-backs: 10 + 10 per score point, +20 in Learn mode, +10 in Co-pilot, +10 for triggering the honesty check.
      </p>
    </section>
  )
}
