import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import DependenceNudge from '../components/DependenceNudge.tsx'
import { Achievements } from '../components/Player.tsx'
import { FastUsageChart, ScoreChart } from '../components/ProgressCharts.tsx'
import { Icon, Pill, btn, scoreTone } from '../components/ui.tsx'
import {
  NUDGE_TEXT,
  average,
  checkDependence,
  fastShare,
  progressSessions,
  weeklyBuckets,
  type ProgressSession,
} from '../features/dependence.ts'
import { useSessions } from '../store/sessions.ts'
import { updateSettings, useSettings } from '../store/settings.ts'
import { detectSpeechLang } from '../voice/language.ts'
import { useSpeechSynthesis } from '../voice/useSpeechSynthesis.ts'

const RECENT_COUNT = 8
const STYLE_LABEL = { learn: 'Learn', copilot: 'Co-pilot', fast: 'Fast' } as const

export default function Progress() {
  const settings = useSettings()
  const real = useSessions()
  const tts = useSpeechSynthesis(settings.voiceRate)

  // Recompute "now" only when inputs change, so demo dates stay stable during a render cycle.
  const { sessions, weeks, check } = useMemo(() => {
    const now = Date.now()
    const sessions = progressSessions(real, settings.showDemoData, now)
    return { sessions, weeks: weeklyBuckets(sessions, now), check: checkDependence(sessions) }
  }, [real, settings.showDemoData])

  const [dismissed, setDismissed] = useState(false)
  const showNudge = check.show && !dismissed

  // Speak the nudge once each time it appears.
  const spokenRef = useRef(false)
  useEffect(() => {
    if (!showNudge) {
      spokenRef.current = false
      return
    }
    if (spokenRef.current) return
    spokenRef.current = true
    void tts.speak(NUDGE_TEXT, detectSpeechLang(NUDGE_TEXT, settings.language))
  }, [showNudge, tts.speak, settings.language])

  const speakNudge = () =>
    tts.speaking ? tts.stop() : void tts.speak(NUDGE_TEXT, detectSpeechLang(NUDGE_TEXT, settings.language))

  const dismissNudge = () => {
    tts.stop()
    setDismissed(true)
  }

  const recent = sessions.slice(-RECENT_COUNT).reverse()
  const realCount = sessions.filter((s) => !s.demo).length
  const last3 = sessions.slice(-3)

  return (
    <div className="flex flex-col gap-5 lg:gap-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-headline-lg">Progress</h1>
          <p className="text-body-md text-on-surface-variant">Are you learning, or just getting answers?</p>
        </div>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-surface-container-low px-4 text-label-sm dark:bg-surface-container">
          <input
            type="checkbox"
            checked={settings.showDemoData}
            onChange={(e) => updateSettings({ showDemoData: e.target.checked })}
            className="h-4 w-4 accent-primary"
          />
          Demo data (8 weeks)
        </label>
      </div>

      {showNudge && (
        <DependenceNudge check={check} text={NUDGE_TEXT} speaking={tts.speaking} onSpeak={speakNudge} onDismiss={dismissNudge} />
      )}

      <Achievements />

      {sessions.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
            <ChartCard
              className="lg:col-span-7"
              title="Understanding score"
              subtitle="Explain-back score per session (1–5)"
              figure={`${average(sessions.map((s) => s.score)).toFixed(1)}`}
              figureNote={`avg · last 3: ${average(last3.map((s) => s.score)).toFixed(1)}`}
              figureClass="text-primary"
            >
              <ScoreChart sessions={sessions} />
            </ChartCard>
            <ChartCard
              className="lg:col-span-5"
              title="Fast-mode use"
              subtitle="Share of each week's sessions in Fast"
              figure={`${Math.round(fastShare(sessions) * 100)}%`}
              figureNote={`overall · ${sessions.length} sessions`}
              figureClass="text-warning"
            >
              <FastUsageChart weeks={weeks} />
            </ChartCard>
          </div>

          <section className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-title-lg">Recent sessions</h2>
              <span className="text-body-md text-on-surface-variant">
                {settings.showDemoData
                  ? `${realCount} of yours + sample sessions`
                  : `${realCount} session${realCount === 1 ? '' : 's'}`}
              </span>
            </div>
            <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-4">
              {recent.map((s) => (
                <SessionRow key={s.id} s={s} />
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}

function ChartCard({
  title,
  subtitle,
  figure,
  figureNote,
  figureClass,
  className = '',
  children,
}: {
  title: string
  subtitle: string
  figure: string
  figureNote: string
  figureClass: string
  className?: string
  children: ReactNode
}) {
  return (
    <section
      className={`flex flex-col gap-4 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-5 lg:p-7 dark:bg-surface-container-low ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-title-lg">{title}</h2>
          <p className="text-body-md text-on-surface-variant">{subtitle}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <span className={`font-display text-headline-lg tabular-nums ${figureClass}`}>{figure}</span>
          <span className="text-label-sm text-on-surface-variant">{figureNote}</span>
        </div>
      </div>
      {children}
    </section>
  )
}

function SessionRow({ s }: { s: ProgressSession }) {
  return (
    <li className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 lg:p-5 dark:bg-surface-container-low">
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-title-md">{s.topic}</span>
        <span className="text-body-md text-on-surface-variant">
          {s.mode === 'code' ? 'Code' : 'Subject'} · {STYLE_LABEL[s.style]} ·{' '}
          {new Date(s.timestamp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
          {s.demo && <span className="ml-2 rounded bg-surface-container-high px-1.5 py-0.5 text-label-sm uppercase">demo</span>}
        </span>
      </div>
      <Pill tone={scoreTone(s.score)} className="shrink-0 tabular-nums">
        {s.score}/5
      </Pill>
    </li>
  )
}

function EmptyState() {
  return (
    <section className="flex flex-col items-center gap-4 rounded-xl bg-surface-container-low p-7 text-center lg:p-8 dark:bg-surface-container">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-container text-on-primary-container lg:h-16 lg:w-16">
        <Icon name="mic" size={28} />
      </span>
      <h2 className="text-title-lg">No sessions yet</h2>
      <p className="max-w-prose text-body-md text-on-surface-variant">
        Ask your first coding or subject doubt by voice to see your understanding grow week by week — or turn on demo data
        above to see 8 sample weeks.
      </p>
      <Link to="/" className={btn.primary}>
        Start first session
      </Link>
    </section>
  )
}
