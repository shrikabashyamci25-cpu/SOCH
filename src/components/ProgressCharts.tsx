import type { ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useTheme } from '../app/theme.ts'
import type { ProgressSession, WeekBucket } from '../features/dependence.ts'

/** Chart colours per theme — mirror the tokens in index.css (SVG attributes can't read the CSS tokens reliably). */
const PALETTE = {
  light: { ink: '#4b4566', grid: '#d6d1e8', line: '#7c3aed', fast: '#c27803', dotRing: '#ffffff', cursor: '#efeaf8' },
  dark: { ink: '#a9a1c4', grid: '#2f2852', line: '#a78bfa', fast: '#f5a524', dotRing: '#0f0d1a', cursor: '#241e40' },
}

const STYLE_LABEL = { learn: 'Learn', copilot: 'Co-pilot', fast: 'Fast' } as const

const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

function TooltipCard({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg soch-card border border-outline-variant/40 bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface shadow-md dark:bg-surface-container-high">
      {children}
    </div>
  )
}

interface ScorePoint {
  x: number
  score: number
  topic: string
  helpStyle: ProgressSession['style']
}

interface ScoreChartProps {
  sessions: readonly ProgressSession[]
}

/** Explain-back score (1–5) for each session over time. */
export function ScoreChart({ sessions }: ScoreChartProps) {
  const c = PALETTE[useTheme()]
  const axis = { stroke: c.grid, tick: { fill: c.ink, fontSize: 12, fontFamily: 'Plus Jakarta Sans' }, tickLine: false } as const
  // Only plain fields: Recharts spreads data entries onto SVG dots, so a `style` field would become an invalid style prop.
  const data: ScorePoint[] = sessions.map((s) => ({ x: s.timestamp, score: s.score, topic: s.topic, helpStyle: s.style }))
  return (
    <div className="h-56 w-full lg:h-64" role="img" aria-label="Line chart of explain-back score per session over time">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -20 }}>
          <CartesianGrid stroke={c.grid} strokeOpacity={0.5} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="x" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={shortDate} minTickGap={24} {...axis} />
          <YAxis domain={[0, 5]} ticks={[1, 2, 3, 4, 5]} allowDecimals={false} axisLine={false} {...axis} />
          <Tooltip
            cursor={{ stroke: c.ink, strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              const p = active ? (payload?.[0]?.payload as ScorePoint | undefined) : undefined
              if (!p) return null
              return (
                <TooltipCard>
                  <p className="text-label-lg">{p.topic}</p>
                  <p className="text-on-surface-variant">
                    {shortDate(p.x)} · {STYLE_LABEL[p.helpStyle]}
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
            stroke={c.line}
            strokeWidth={2.5}
            dot={{ r: 4, fill: c.line, stroke: c.dotRing, strokeWidth: 2 }}
            activeDot={{ r: 6, fill: c.line, stroke: c.dotRing, strokeWidth: 2 }}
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
  const c = PALETTE[useTheme()]
  const axis = { stroke: c.grid, tick: { fill: c.ink, fontSize: 12, fontFamily: 'Plus Jakarta Sans' }, tickLine: false } as const
  return (
    <div className="h-48 w-full lg:h-56" role="img" aria-label="Bar chart of the share of sessions in Fast style per week">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={[...weeks]} margin={{ top: 8, right: 8, bottom: 0, left: -20 }} barCategoryGap="25%">
          <CartesianGrid stroke={c.grid} strokeOpacity={0.5} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" {...axis} tickFormatter={(l: string) => l.replace('Wk ', 'W')} />
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tickFormatter={(v: number) => `${v}%`} axisLine={false} {...axis} />
          <Tooltip
            cursor={{ fill: c.cursor }}
            content={({ active, payload }) => {
              const w = active ? (payload?.[0]?.payload as WeekBucket | undefined) : undefined
              if (!w) return null
              return (
                <TooltipCard>
                  <p className="text-label-lg">
                    {w.label} · from {shortDate(w.start)}
                  </p>
                  {w.sessions ? (
                    <>
                      <p className="tabular-nums">
                        Fast: <span className="font-semibold">{w.fastPct}%</span> of {w.sessions} session{w.sessions === 1 ? '' : 's'}
                      </p>
                      <p className="text-on-surface-variant tabular-nums">Avg score {w.avgScore} / 5</p>
                    </>
                  ) : (
                    <p className="text-on-surface-variant">No sessions</p>
                  )}
                </TooltipCard>
              )
            }}
          />
          <Bar dataKey="fastPct" fill={c.fast} radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
