import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ProgressSession, WeekBucket } from '../features/dependence.ts'

const INK_MUTED = '#64748b' // slate-500
const GRID = '#e2e8f0' // slate-200
const SCORE_LINE = '#4f46e5' // indigo-600 (app accent)
const FAST_BAR = '#d97706' // amber-600

const STYLE_LABEL = { learn: 'Learn', copilot: 'Co-pilot', fast: 'Fast' } as const

const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

const axisProps = {
  stroke: GRID,
  tick: { fill: INK_MUTED, fontSize: 12 },
  tickLine: false,
} as const

function TooltipCard({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg bg-white px-3 py-2 text-sm text-slate-800 shadow-md ring-1 ring-slate-200">{children}</div>
}

interface ScoreChartProps {
  sessions: readonly ProgressSession[]
}

/** Explain-back score (1–5) for each session over time. */
export function ScoreChart({ sessions }: ScoreChartProps) {
  const data = sessions.map((s) => ({ ...s, x: s.timestamp }))
  return (
    <div className="h-64 w-full" role="img" aria-label="Line chart of explain-back score per session over time">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -20 }}>
          <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="x"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={shortDate}
            minTickGap={24}
            {...axisProps}
          />
          <YAxis domain={[0, 5]} ticks={[1, 2, 3, 4, 5]} allowDecimals={false} axisLine={false} {...axisProps} />
          <Tooltip
            cursor={{ stroke: INK_MUTED, strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              const p = active ? (payload?.[0]?.payload as (ProgressSession & { x: number }) | undefined) : undefined
              if (!p) return null
              return (
                <TooltipCard>
                  <p className="font-medium">{p.topic}</p>
                  <p className="text-slate-500">
                    {shortDate(p.timestamp)} · {STYLE_LABEL[p.style]}
                  </p>
                  <p className="mt-1 tabular-nums">
                    Score <span className="font-semibold">{p.score}</span> / 5
                  </p>
                </TooltipCard>
              )
            }}
          />
          <Line
            type="monotone"
            dataKey="score"
            stroke={SCORE_LINE}
            strokeWidth={2}
            dot={{ r: 4, fill: SCORE_LINE, stroke: '#fff', strokeWidth: 2 }}
            activeDot={{ r: 6, fill: SCORE_LINE, stroke: '#fff', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

interface FastUsageChartProps {
  weeks: readonly WeekBucket[]
}

/** % of each week's sessions done in Fast style. */
export function FastUsageChart({ weeks }: FastUsageChartProps) {
  return (
    <div className="h-56 w-full" role="img" aria-label="Bar chart of the share of sessions in Fast style per week">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={[...weeks]} margin={{ top: 8, right: 12, bottom: 0, left: -20 }} barCategoryGap="25%">
          <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v: number) => `${v}%`} axisLine={false} {...axisProps} />
          <Tooltip
            cursor={{ fill: '#f1f5f9' }}
            content={({ active, payload }) => {
              const w = active ? (payload?.[0]?.payload as WeekBucket | undefined) : undefined
              if (!w) return null
              return (
                <TooltipCard>
                  <p className="font-medium">
                    {w.label} · from {shortDate(w.start)}
                  </p>
                  {w.sessions ? (
                    <>
                      <p className="tabular-nums">
                        Fast: <span className="font-semibold">{w.fastPct}%</span> of {w.sessions} session{w.sessions === 1 ? '' : 's'}
                      </p>
                      <p className="tabular-nums text-slate-500">Avg score {w.avgScore} / 5</p>
                    </>
                  ) : (
                    <p className="text-slate-500">No sessions</p>
                  )}
                </TooltipCard>
              )
            }}
          />
          <Bar dataKey="fastPct" fill={FAST_BAR} radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
