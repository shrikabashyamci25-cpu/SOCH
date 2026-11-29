import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Icon } from '../components/ui.tsx'
import { playerStats } from '../features/gamification.ts'
import { useSessions } from '../store/sessions.ts'

/** Auto-continue after this long (shown as a countdown ring on the Start button). */
const AUTO_MS = 8000
const AUTO_MS_REDUCED = 5000

const QUESTS = [
  { icon: 'mic', title: 'Learn by speaking', body: "Step-by-step teaching. Interrupt anytime with “wait, why?”", reward: '+20 XP' },
  { icon: 'psychology', title: 'Explain it back', body: 'You explain out loud; SOCH scores your understanding.', reward: 'up to +50 XP' },
  { icon: 'fact_check', title: 'Honesty check', body: 'Warns you when the AI is just agreeing with you.', reward: '+10 XP' },
  { icon: 'record_voice_over', title: 'Viva ready', body: 'Practise explaining your own project.', reward: 'Exam prep' },
] as const

const TWINKLES: [string, string, number][] = [
  ['12%', '18%', 0],
  ['82%', '12%', 600],
  ['70%', '62%', 1200],
  ['18%', '72%', 300],
  ['50%', '8%', 900],
  ['90%', '85%', 1500],
]

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/** The logo with its sound-wave bars bouncing like an equaliser. */
function AnimatedLogo() {
  const bars = [
    { x: 15, y: 22.5, h: 11, d: 0 },
    { x: 24, y: 15, h: 26, d: 120 },
    { x: 33, y: 19, h: 18, d: 240 },
    { x: 42, y: 23.5, h: 9, d: 360 },
  ]
  return (
    <svg viewBox="0 0 64 64" className="soch-neon relative h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="intro-neon" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#e879f9" />
        </linearGradient>
      </defs>
      <g transform="translate(32 32) scale(0.86) translate(-32 -33)">
      <path
        fill="#4338ca"
        stroke="url(#intro-neon)"
        strokeWidth="3.2"
        strokeLinejoin="round"
        d="M18 4h28a15 15 0 0 1 15 15v17a15 15 0 0 1-15 15H29.5l-12.2 9.4c-1.4 1.1-3.4-.1-3-1.9l1.6-7.8A15 15 0 0 1 3 36V19A15 15 0 0 1 18 4z"
      />
      {bars.map((b) => (
        <rect
          key={b.x}
          x={b.x}
          y={b.y}
          width="6"
          height={b.h}
          rx="3"
          fill="#fff"
          className="soch-eq"
          style={{ animationDelay: `${b.d}ms`, transformOrigin: `${b.x + 3}px 28px` }}
        />
      ))}
      </g>
    </svg>
  )
}

/**
 * Full-screen, game-style intro shown once per page load (App keeps it closed while navigating inside the app).
 * Shows the student's real level, XP, streak and badges (from saved sessions, never demo data), the four
 * "quests", and a Start button that counts down and continues on its own. Skip, tap anywhere, or
 * Esc / Enter / Space also continue.
 */
export default function Intro({ onDone }: { onDone: () => void }) {
  const reduced = useRef(prefersReducedMotion()).current
  const autoMs = reduced ? AUTO_MS_REDUCED : AUTO_MS
  const sessions = useSessions()
  const stats = useMemo(() => playerStats(sessions), [sessions])
  const [leaving, setLeaving] = useState(false)
  const leavingRef = useRef(false)
  const startRef = useRef<HTMLButtonElement>(null)

  const finish = useCallback(() => {
    if (leavingRef.current) return
    leavingRef.current = true
    setLeaving(true)
    window.setTimeout(onDone, reduced ? 150 : 550)
  }, [onDone, reduced])

  useEffect(() => {
    startRef.current?.focus({ preventScroll: true })
    const t = window.setTimeout(finish, autoMs)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        finish()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('keydown', onKey)
    }
  }, [finish, autoMs])

  // Staggered entrance: block i rises after i × 130 ms.
  const delay = (i: number): CSSProperties => ({ animationDelay: `${(reduced ? 50 : 130) * i}ms` })
  const { level, streak, badges } = stats
  const earned = badges.filter((b) => b.earned).length
  const xpText = level.next === null ? `${level.xp} XP · max level` : `${level.xp - level.floor} / ${level.next - level.floor} XP`
  const isNew = stats.sessions === 0
  const nextBadge = badges.find((b) => !b.earned)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="intro-title"
      onClick={finish}
      className={`fixed inset-0 z-[70] flex cursor-pointer flex-col overflow-x-hidden overflow-y-auto bg-surface ${leaving ? 'soch-intro-leave' : ''}`}
    >
      {/* Drifting colour blobs + twinkles */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="soch-blob absolute -top-24 -left-16 h-72 w-72 rounded-full bg-primary/25 blur-3xl sm:h-96 sm:w-96" />
        <span className="soch-blob soch-blob-2 absolute top-1/3 -right-20 h-72 w-72 rounded-full bg-secondary/25 blur-3xl sm:h-96 sm:w-96" />
        <span className="soch-blob soch-blob-3 absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-tertiary-container blur-3xl sm:h-80 sm:w-80" />
        {TWINKLES.map(([left, top, d]) => (
          <span key={left + top} className="soch-twinkle absolute text-primary" style={{ left, top, animationDelay: `${d}ms` }}>
            <Icon name="auto_awesome" size={16} />
          </span>
        ))}
      </div>

      <button
        type="button"
        data-intro-skip
        onClick={(e) => {
          e.stopPropagation()
          finish()
        }}
        className="absolute top-3 right-3 z-10 inline-flex min-h-11 items-center gap-1 rounded-full bg-surface/70 px-4 text-label-lg text-on-surface-variant backdrop-blur hover:text-on-surface sm:top-5 sm:right-5"
      >
        Skip
        <Icon name="arrow_forward" size={18} />
      </button>

      <div className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-4 px-4 pt-12 pb-0 sm:gap-6 sm:px-6 sm:py-12">
        {/* Hero */}
        <div className="soch-intro-item flex flex-col items-center gap-1 text-center sm:gap-2" style={delay(0)}>
          <div className="relative h-16 w-16 sm:h-24 sm:w-24">
            <span aria-hidden className="soch-pulse absolute inset-2 rounded-full bg-primary/40 blur-md" />
            <AnimatedLogo />
          </div>
          <h1
            id="intro-title"
            className="soch-shine bg-gradient-to-r from-primary via-[#8b5cf6] to-primary bg-[length:200%_100%] bg-clip-text font-display text-[40px] leading-tight font-bold tracking-tight text-transparent sm:text-[64px]"
          >
            SOCH
          </h1>
          <p className="font-display text-title-lg text-on-surface sm:text-headline-md">Say it. Understand it.</p>
          <p className="max-w-xl text-body-md text-pretty text-on-surface-variant sm:text-body-lg">
            A voice-first AI tutor for Indian students. Ask out loud in English, Hindi, or Kannada.
          </p>
        </div>

        <div className="grid w-full grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-5">
          {/* Player card: real progress from saved sessions */}
          <section
            aria-label="Your progress"
            className="soch-intro-item flex flex-col gap-3 rounded-2xl border border-primary/25 bg-surface-container-lowest/85 p-4 shadow-sm backdrop-blur lg:col-span-2 lg:p-5 dark:bg-surface-container-low/85"
            style={delay(1)}
          >
            <div className="flex items-center gap-3">
              <span
                className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full font-display text-headline-md text-primary"
                style={{
                  background: `conic-gradient(var(--color-primary) ${Math.round(level.progress * 360)}deg, var(--color-surface-container-high) 0)`,
                }}
                aria-hidden
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-container-lowest dark:bg-surface-container-low">
                  {level.level}
                </span>
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="text-title-md">
                    Level {level.level} · {level.name}
                  </span>
                  <span className="text-label-sm text-on-surface-variant tabular-nums">{xpText}</span>
                </p>
                <div
                  className="h-2.5 overflow-hidden rounded-full bg-surface-container-high"
                  role="progressbar"
                  aria-label="XP to next level"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(level.progress * 100)}
                >
                  <div
                    className="soch-xp-fill h-full rounded-full bg-gradient-to-r from-primary to-secondary"
                    style={{ width: `${Math.max(3, Math.round(level.progress * 100))}%`, animationDelay: reduced ? '0ms' : '500ms' }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-label-sm ${
                  streak > 0 ? 'bg-secondary-container text-on-secondary-container' : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                <span className={`flex ${streak > 0 ? 'soch-flicker' : ''}`}>
                  <Icon name="local_fire_department" size={16} fill={streak > 0} />
                </span>
                {streak > 0 ? `${streak}-day streak` : 'Start a streak today'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-container px-3 py-1 text-label-sm text-on-surface-variant">
                <Icon name="emoji_events" size={16} />
                {earned}/{badges.length} badges
              </span>
            </div>

            <ul className="flex flex-wrap gap-2" aria-label="Badges">
              {badges.map((b, i) => (
                <li
                  key={b.id}
                  title={`${b.name}: ${b.earned ? 'earned' : b.how}`}
                  className={`soch-badge relative flex h-9 w-9 items-center justify-center rounded-full ${
                    b.earned ? 'bg-primary text-on-primary shadow-sm' : 'bg-surface-container text-on-surface-variant/60'
                  }`}
                  style={{ animationDelay: `${(reduced ? 0 : 700) + i * 90}ms` }}
                >
                  <Icon name={b.icon} size={18} fill={b.earned} />
                  {!b.earned && (
                    <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-surface-container-highest">
                      <Icon name="lock" size={10} />
                    </span>
                  )}
                  <span className="sr-only">
                    {b.name}: {b.earned ? 'earned' : `locked. ${b.how}`}
                  </span>
                </li>
              ))}
            </ul>

            {nextBadge && (
              <p className="mt-auto flex items-center gap-2 rounded-xl bg-primary-container/60 px-3 py-2 text-label-sm text-on-primary-container">
                <Icon name={nextBadge.icon} size={18} />
                <span>
                  Next badge: <span className="font-semibold">{nextBadge.name}</span>. {nextBadge.how}.
                </span>
              </p>
            )}

            {/* New students already see "Next badge: First step…" above. */}
            {!isNew && (
              <p className="text-label-sm font-normal text-on-surface-variant">
                {level.next === null
                  ? 'Max level. Keep your streak alive!'
                  : `${level.next - level.xp} XP to Level ${level.level + 1}. Learn mode earns the most.`}
              </p>
            )}
          </section>

          {/* Quests = the four features */}
          <ul className="grid grid-cols-2 gap-2 sm:gap-3 lg:col-span-3" aria-label="What you can do">
            {QUESTS.map((q, i) => (
              <li key={q.title} className="soch-intro-item" style={delay(2 + i)}>
                <div className="soch-quest flex h-full flex-col gap-1.5 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest/85 p-3 backdrop-blur sm:gap-2 sm:p-4 dark:bg-surface-container-low/85">
                  <div className="flex items-center justify-between gap-1">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-container text-on-primary-container sm:h-10 sm:w-10">
                      <Icon name={q.icon} size={20} />
                    </span>
                    <span className="truncate rounded-full bg-secondary-container px-2 py-0.5 text-[11px] leading-4 font-semibold text-on-secondary-container">
                      {q.reward}
                    </span>
                  </div>
                  <span className="text-label-lg sm:text-title-md">{q.title}</span>
                  <span className="text-label-sm font-normal text-on-surface-variant sm:text-body-md">{q.body}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Start: counts down, then continues on its own */}
        <div
          className="soch-intro-item sticky bottom-0 -mx-4 flex w-[calc(100%+2rem)] flex-col items-center gap-1 bg-gradient-to-t from-surface via-surface/95 to-transparent px-4 pt-6 pb-3 sm:static sm:mx-0 sm:w-auto sm:gap-2 sm:bg-none sm:p-0"
          style={delay(6)}
        >
          <button
            ref={startRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              finish()
            }}
            className="soch-start soch-btn-3d relative inline-flex min-h-14 items-center gap-3 rounded-full bg-primary py-2 pr-6 pl-2 font-display text-title-lg text-on-primary shadow-lg transition-transform hover:scale-[1.03] active:scale-95"
          >
            <span className="relative flex h-10 w-10 items-center justify-center">
              <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden>
                <circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
                <circle
                  cx="20"
                  cy="20"
                  r="17"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray="100"
                  className="soch-countdown"
                  style={{ animationDuration: `${autoMs}ms` }}
                />
              </svg>
              <Icon name="play_arrow" size={24} fill />
            </span>
            {isNew ? 'Start your first quest' : 'Continue learning'}
          </button>
          <p className="text-label-lg tracking-wide text-secondary">Coding · Any subject · Projects</p>
          <p className="text-label-sm text-on-surface-variant">Tap anywhere to continue</p>
        </div>
      </div>
    </div>
  )
}
