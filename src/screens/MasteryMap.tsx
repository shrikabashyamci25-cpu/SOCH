import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import NotesToConcepts from '../components/NotesToConcepts.tsx'
import { Card, Icon, PageHeader, Pill, btn, input } from '../components/ui.tsx'
import type { Tone } from '../components/ui.tsx'
import { useMastery } from '../store/repo.ts'
import type { MasteryEntry } from '../store/repo.ts'
import { updateSettings, useSettings } from '../store/settings.ts'

type Group = MasteryEntry['group']

const GROUPS: { id: Group; label: string; hint: string; tone: Tone; icon: string; bar: string }[] = [
  { id: 'weak', label: 'Weak', hint: "Can't explain yet. Revise these first.", tone: 'error', icon: 'warning', bar: 'bg-error' },
  { id: 'shaky', label: 'Shaky', hint: 'Partly there. One more explain-back.', tone: 'warning', icon: 'help', bar: 'bg-warning' },
  { id: 'strong', label: 'Strong', hint: 'You can explain these.', tone: 'success', icon: 'check_circle', bar: 'bg-success' },
  { id: 'new', label: 'Not tested yet', hint: 'Met in a lecture. Explain one back to score it.', tone: 'neutral', icon: 'lightbulb', bar: 'bg-outline' },
]

const DOT: Record<number, string> = { 1: 'bg-error', 2: 'bg-error', 3: 'bg-warning', 4: 'bg-success', 5: 'bg-success' }

/** /mastery: per-concept mastery (weighted recent average of explain-back scores), grouped strong / shaky / weak. */
export default function MasteryMap() {
  const entries = useMastery()
  const settings = useSettings()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? entries.filter((e) => `${e.name} ${e.keyConcept}`.toLowerCase().includes(q)) : entries
  }, [entries, query])

  const counts = useMemo(() => {
    const c: Record<Group, number> = { strong: 0, shaky: 0, weak: 0, new: 0 }
    for (const e of entries) c[e.group]++
    return c
  }, [entries])

  const demoOnly = entries.length > 0 && entries.every((e) => e.sessionIds.every((id) => id.startsWith('demo-')) && !e.lectureIds.length)

  return (
    <div className="flex flex-col gap-section lg:gap-section-lg">
      <PageHeader
        title="Mastery Map"
        subtitle="Each concept's mastery is a weighted average of your explain-back scores. Recent answers count most."
        actions={
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-surface-container-low px-4 text-label-sm dark:bg-surface-container">
            <input
              type="checkbox"
              className="h-4 w-4 accent-primary"
              checked={settings.showDemoData}
              onChange={(e) => updateSettings({ showDemoData: e.target.checked })}
            />
            Demo data
          </label>
        }
      />

      {entries.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          {demoOnly && (
            <p className="text-body-md text-on-surface-variant">
              Showing demo data. Your own concepts appear here after your first explain-back.
            </p>
          )}
          <Summary counts={counts} total={entries.length} />
          <NotesToConcepts />

          {entries.length > 8 && (
            <label className="relative block max-w-md">
              <span className="sr-only">Search concepts</span>
              <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-on-surface-variant" />
              <input className={`${input} pl-10`} placeholder="Search concepts" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {GROUPS.filter((g) => g.id !== 'new' || counts.new > 0).map((g) => {
              const items = filtered.filter((e) => e.group === g.id)
              return (
                <section key={g.id} aria-labelledby={`mastery-${g.id}`} className={g.id === 'new' ? 'lg:col-span-3' : ''}>
                  <Card className="flex h-full flex-col gap-3">
                    <header className="flex items-center justify-between gap-2">
                      <h2 id={`mastery-${g.id}`} className="flex items-center gap-2 text-title-lg">
                        <Pill tone={g.tone} className="px-2">
                          <Icon name={g.icon} size={16} />
                        </Pill>
                        {g.label}
                      </h2>
                      <span className="text-label-lg text-on-surface-variant">{items.length}</span>
                    </header>
                    <p className="text-body-md text-on-surface-variant">{g.hint}</p>
                    {items.length === 0 ? (
                      <p className="text-body-md text-on-surface-variant/80 italic">Nothing here{query ? ' for that search' : ''}.</p>
                    ) : (
                      <ul className={`flex flex-col gap-2 ${g.id === 'new' ? 'sm:grid sm:grid-cols-2 lg:grid-cols-3' : ''}`}>
                        {items.map((e) => (
                          <li key={e.id}>
                            <ConceptRow entry={e} bar={g.bar} open={open === e.id} onToggle={() => setOpen(open === e.id ? null : e.id)} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                </section>
              )
            })}
          </div>

          <p className="text-body-md text-on-surface-variant">
            Weak concepts come back sooner in your{' '}
            <Link to="/scheduler" className="text-primary underline underline-offset-2">
              revision schedule
            </Link>
            .
          </p>
        </>
      )}
    </div>
  )
}

function Summary({ counts, total }: { counts: Record<Group, number>; total: number }) {
  const shown = GROUPS.filter((g) => counts[g.id] > 0)
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-title-lg">
          {counts.strong} of {total} concept{total === 1 ? '' : 's'} strong
        </p>
        <p className="text-body-md text-on-surface-variant">{shown.map((g) => `${counts[g.id]} ${g.label.toLowerCase()}`).join(' · ')}</p>
      </div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-container" role="img" aria-label={shown.map((g) => `${counts[g.id]} ${g.label}`).join(', ')}>
        {['strong', 'shaky', 'weak', 'new'].map((id) => {
          const g = GROUPS.find((x) => x.id === id)!
          return counts[g.id] ? <span key={id} className={`${g.bar} h-full`} style={{ width: `${(counts[g.id] / total) * 100}%` }} /> : null
        })}
      </div>
    </Card>
  )
}

function ConceptRow({ entry: e, bar, open, onToggle }: { entry: MasteryEntry; bar: string; open: boolean; onToggle: () => void }) {
  const navigate = useNavigate()
  const pct = e.mastery === null ? 0 : ((e.mastery - 1) / 4) * 100
  return (
    <div className="rounded-lg border border-outline-variant/40 bg-surface-container-low dark:bg-surface-container">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full min-h-11 flex-col gap-2 rounded-lg p-3 text-left hover:bg-surface-container dark:hover:bg-surface-container-high"
      >
        <span className="flex w-full items-center justify-between gap-2">
          <span className="min-w-0 truncate text-title-md">{e.name}</span>
          <span className="flex shrink-0 items-center gap-1 text-label-lg">
            {e.trend !== 0 && (
              <span className={e.trend > 0 ? 'text-success' : 'text-error'} aria-label={e.trend > 0 ? 'improving' : 'dropping'}>
                {e.trend > 0 ? '▲' : '▼'}
              </span>
            )}
            {e.mastery === null ? '–' : `${e.mastery.toFixed(1)}/5`}
          </span>
        </span>
        <span className="flex w-full items-center gap-3">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-container-high" aria-hidden>
            <span className={`block h-full rounded-full ${bar}`} style={{ width: `${Math.max(pct, e.mastery === null ? 0 : 6)}%` }} />
          </span>
          <span className="flex shrink-0 gap-1" aria-label={`Recent scores: ${e.scores.slice(-5).map((s) => s.score).join(', ') || 'none'}`}>
            {e.scores.slice(-5).map((s, i) => (
              <span key={i} className={`h-2 w-2 rounded-full ${DOT[s.score] ?? 'bg-outline'}`} />
            ))}
          </span>
        </span>
      </button>
      {open && (
        <div className="flex flex-col gap-3 border-t border-outline-variant/40 p-3 text-body-md">
          {e.keyConcept && <p className="text-pretty">{e.keyConcept}</p>}
          <p className="text-on-surface-variant">
            {e.attempts ? `${e.attempts} explain-back${e.attempts === 1 ? '' : 's'}` : 'Not explained back yet'}
            {e.lectureIds.length ? ` · from ${e.lectureIds.length} lecture${e.lectureIds.length === 1 ? '' : 's'}` : ''} · last seen{' '}
            {new Date(e.lastSeenAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
          </p>
          <div>
            <button
              type="button"
              className={btn.tonal}
              onClick={() => navigate(`/session/${e.mode}`, { state: { ask: `Teach me ${e.name} again, simply.` } })}
            >
              <Icon name="mic" size={18} />
              Revise now
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function EmptyState() {
  return (
    <Card className="flex flex-col items-center gap-4 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
        <Icon name="hub" size={28} />
      </span>
      <p className="max-w-prose text-body-md text-on-surface-variant">
        No concepts yet. Ask a doubt out loud and explain it back, or capture a lecture. Each concept you meet shows up here as strong,
        shaky or weak.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link to="/" className={btn.primary}>
          <Icon name="mic" size={18} />
          Ask a doubt
        </Link>
        <Link to="/lectures" className={btn.outline}>
          <Icon name="co_present" size={18} />
          Capture a lecture
        </Link>
      </div>
      <NotesToConcepts className="w-full max-w-xl text-left" />
    </Card>
  )
}
