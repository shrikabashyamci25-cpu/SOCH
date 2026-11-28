import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import DependenceNudge from '../components/DependenceNudge.tsx'
import { FastUsageChart, ScoreChart } from '../components/ProgressCharts.tsx'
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
const STYLE_CHIP = {
  learn: 'bg-emerald-50 text-emerald-800',
  copilot: 'bg-sky-50 text-sky-800',
  fast: 'bg-amber-50 text-amber-900',
} as const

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

  return (
    <section className="space-y-5 pb-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">📈 Progress</h1>
          <p className="mt-1 text-sm text-slate-600">Are you learning, or just getting answers? Your explain-back scores tell.</p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={settings.showDemoData}
            onChange={(e) => updateSettings({ showDemoData: e.target.checked })}
            className="h-4 w-4 accent-indigo-600"
          />
          Show demo data (8 weeks)
        </label>
      </div>

      {showNudge && (
        <DependenceNudge check={check} text={NUDGE_TEXT} speaking={tts.speaking} onSpeak={speakNudge} onDismiss={dismissNudge} />
      )}

      {sessions.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <StatRow sessions={sessions} />

          <Card title="Explain-back score per session" subtitle="1–5, scored when you explain the idea back in your own words">
            <ScoreChart sessions={sessions} />
          </Card>

          <Card title="Fast-style usage per week" subtitle="Share of that week's sessions where you asked for the full answer">
            <FastUsageChart weeks={weeks} />
          </Card>

          <Card
            title="Last sessions"
            subtitle={
              settings.showDemoData
                ? `${realCount} of yours + sample sessions marked “demo”`
                : `${realCount} session${realCount === 1 ? '' : 's'}`
            }
          >
            <SessionList sessions={recent} />
          </Card>
        </>
      )}
    </section>
  )
}

function StatRow({ sessions }: { sessions: readonly ProgressSession[] }) {
  const last3 = sessions.slice(-3)
  const stats = [
    { label: 'Sessions', value: String(sessions.length) },
    { label: 'Average score', value: `${average(sessions.map((s) => s.score)).toFixed(1)} / 5` },
    { label: 'Last 3 average', value: `${average(last3.map((s) => s.score)).toFixed(1)} / 5` },
    { label: 'Fast overall', value: `${Math.round(fastShare(sessions) * 100)}%` },
  ]
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{s.label}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{s.value}</p>
        </div>
      ))}
    </div>
  )
}

function SessionList({ sessions }: { sessions: readonly ProgressSession[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {sessions.map((s) => (
        <li key={s.id} className="flex items-center gap-3 py-2.5">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums ${scoreTone(s.score)}`}
            aria-label={`Score ${s.score} out of 5`}
          >
            {s.score}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-slate-800">{s.topic}</p>
            <p className="text-xs text-slate-500">
              {new Date(s.timestamp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} ·{' '}
              {s.mode === 'code' ? 'Code' : 'Subject'}
              {s.demo && <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] uppercase">demo</span>}
            </p>
          </div>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STYLE_CHIP[s.style]}`}>{STYLE_LABEL[s.style]}</span>
        </li>
      ))}
    </ul>
  )
}

function scoreTone(score: number): string {
  if (score >= 4) return 'bg-emerald-100 text-emerald-800'
  if (score === 3) return 'bg-amber-100 text-amber-900'
  return 'bg-rose-100 text-rose-800'
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold">{title}</h2>
      {subtitle && <p className="mb-3 text-sm text-slate-500">{subtitle}</p>}
      {children}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
      <p className="font-medium text-slate-800">No sessions yet.</p>
      <p className="mt-1 text-sm text-slate-600">
        Finish a doubt and explain it back to see your scores here — or turn on demo data above to see 8 sample weeks.
      </p>
      <Link to="/" className="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
        Ask a doubt
      </Link>
    </div>
  )
}
