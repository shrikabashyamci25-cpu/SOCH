import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import NotesToConcepts from '../components/NotesToConcepts.tsx'
import { Card, Icon, PageHeader, Pill, btn, input, radioGroupKeys } from '../components/ui.tsx'
import type { Tone } from '../components/ui.tsx'
import { DAY_NAMES, newId, planSessions, scheduleRepo, slotsRepo, useMastery, useRepoItems } from '../store/repo.ts'
import type { MasteryEntry, PlannedSession, SlotType, StudySlot } from '../store/repo.ts'

const LENGTHS = [10, 15, 20, 30, 45, 60, 90] as const
const TYPES: readonly SlotType[] = ['normal', 'commute']
const TYPE_LABEL: Record<SlotType, { label: string; icon: string; hint: string }> = {
  normal: { label: 'Normal', icon: 'menu_book', hint: 'At a desk: full lessons with explain-back.' },
  commute: { label: 'Commute', icon: 'directions_bus', hint: 'Bus or metro: audio only, quick questions.' },
}
const GROUP_TONE: Record<MasteryEntry['group'], Tone> = { weak: 'error', shaky: 'warning', strong: 'success', new: 'neutral' }

/** /scheduler: weekly study slots, auto-filled with the weakest concepts by spaced repetition. */
export default function Scheduler() {
  const slots = useRepoItems(slotsRepo)
  const schedule = useRepoItems(scheduleRepo)
  const entries = useMastery()

  // "now" is fixed per render of these inputs, so the plan doesn't shift while you look at it.
  const plan = useMemo(() => planSessions(slots, entries, { now: Date.now(), schedule }), [slots, entries, schedule])
  const sortedSlots = useMemo(() => [...slots].sort((a, b) => a.day - b.day || a.time.localeCompare(b.time)), [slots])

  return (
    <div className="flex flex-col gap-section lg:gap-section-lg">
      <PageHeader
        title="Scheduler"
        subtitle="Add the times you can study. SOCH fills each one with your weakest concepts, and brings weak ones back sooner."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex flex-col gap-4">
          <AddSlot />
          <Card className="flex flex-col gap-3">
            <h2 className="text-title-lg">Your weekly slots</h2>
            {sortedSlots.length === 0 ? (
              <p className="text-body-md text-on-surface-variant">No slots yet. Add one above, e.g. Monday 7:30 pm, 30 min.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {sortedSlots.map((s) => (
                  <SlotRow key={s.id} slot={s} />
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-title-lg">Upcoming (next 7 days)</h2>
            <Link to="/mastery" className={btn.text}>
              <Icon name="hub" size={18} />
              Mastery Map
            </Link>
          </div>
          <Upcoming plan={plan} hasSlots={slots.length > 0} hasConcepts={entries.length > 0} />
          <NotesToConcepts />
        </Card>
      </div>
    </div>
  )
}

function AddSlot() {
  const [day, setDay] = useState(() => new Date().getDay())
  const [time, setTime] = useState('19:00')
  const [minutes, setMinutes] = useState<number>(30)
  const [type, setType] = useState<SlotType>('normal')
  const [added, setAdded] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!/^\d{2}:\d{2}$/.test(time)) return
    const dup = slotsRepo.list().some((s) => s.day === day && s.time === time)
    if (dup) {
      setAdded(`You already have a slot on ${DAY_NAMES[day]} at ${time}.`)
      return
    }
    slotsRepo.save({ id: newId(), day, time, minutes, type, createdAt: Date.now() })
    setAdded(`Added ${DAY_NAMES[day]} ${formatTime(time)}, ${minutes} min.`)
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <h2 className="text-title-lg">Add a study slot</h2>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-label-lg">
            Day
            <select className={input} value={day} onChange={(e) => setDay(Number(e.target.value))}>
              {DAY_NAMES.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-label-lg">
            Time
            <input className={input} type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <label className="col-span-2 flex flex-col gap-1 text-label-lg">
            Length
            <select className={input} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
              {LENGTHS.map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </select>
          </label>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-label-lg">Type</legend>
          <div role="radiogroup" aria-label="Slot type" className="grid grid-cols-2 gap-2" onKeyDown={radioGroupKeys(TYPES, type, setType)}>
            {TYPES.map((t) => {
              const on = t === type
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  onClick={() => setType(t)}
                  className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-left text-label-lg ${
                    on ? 'border-primary bg-primary-container text-on-primary-container' : 'border-outline-variant bg-surface-container-low'
                  }`}
                >
                  <Icon name={TYPE_LABEL[t].icon} size={18} />
                  {TYPE_LABEL[t].label}
                </button>
              )
            })}
          </div>
          <p className="text-body-md text-on-surface-variant">{TYPE_LABEL[type].hint}</p>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className={btn.primary}>
            <Icon name="add" size={18} />
            Add slot
          </button>
          <p role="status" className="text-body-md text-on-surface-variant">
            {added}
          </p>
        </div>
      </form>
    </Card>
  )
}

function SlotRow({ slot }: { slot: StudySlot }) {
  const t = TYPE_LABEL[slot.type]
  return (
    <li className="flex items-center justify-between gap-2 rounded-lg bg-surface-container-low px-3 py-2 dark:bg-surface-container">
      <span className="flex min-w-0 items-center gap-2">
        <Icon name={t.icon} size={18} className="text-primary" />
        <span className="text-body-md">
          <span className="text-title-md">{DAY_NAMES[slot.day]}</span> {formatTime(slot.time)} · {slot.minutes} min
        </span>
      </span>
      <button
        type="button"
        className={btn.icon}
        aria-label={`Remove ${DAY_NAMES[slot.day]} ${formatTime(slot.time)} slot`}
        onClick={() => slotsRepo.remove(slot.id)}
      >
        <Icon name="delete" size={20} />
      </button>
    </li>
  )
}

function Upcoming({ plan, hasSlots, hasConcepts }: { plan: PlannedSession[]; hasSlots: boolean; hasConcepts: boolean }) {
  const navigate = useNavigate()
  if (!hasSlots) return <p className="text-body-md text-on-surface-variant">Add a slot to see what you'll revise and when.</p>
  if (!hasConcepts)
    return (
      <p className="text-body-md text-on-surface-variant">
        No concepts to revise yet. Ask a doubt and explain it back, or{' '}
        <Link to="/lectures" className="text-primary underline underline-offset-2">
          capture a lecture
        </Link>
        .
      </p>
    )

  return (
    <ol className="flex flex-col gap-3">
      {plan.map((p, i) => {
        const t = TYPE_LABEL[p.type]
        const start = new Date(p.start)
        const soon = i === 0
        const first = p.concepts[0]
        return (
          <li
            key={`${p.slotId}-${p.start}`}
            className={`flex flex-col gap-2 rounded-lg border p-3 ${soon ? 'border-primary/50 bg-primary-container/30' : 'border-outline-variant/40'}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-title-md">
                <Icon name={t.icon} size={18} className="text-primary" />
                {relativeDay(start)}, {start.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                <span className="text-body-md text-on-surface-variant">· {p.minutes} min</span>
              </p>
              {soon && <Pill tone="primary">Next</Pill>}
            </div>
            {p.concepts.length === 0 ? (
              <p className="text-body-md text-on-surface-variant">Nothing due. Free slot: try a new topic.</p>
            ) : (
              <ul className="flex flex-wrap gap-2" aria-label="Concepts to revise">
                {p.concepts.map((c) => (
                  <li key={c.id}>
                    <Pill tone={GROUP_TONE[c.group]}>
                      {c.name}
                      {c.mastery !== null && <span className="opacity-75">{c.mastery.toFixed(1)}</span>}
                    </Pill>
                  </li>
                ))}
              </ul>
            )}
            {soon && first && (
              <div>
                {p.type === 'commute' ? (
                  <Link to="/commute" className={btn.tonal}>
                    <Icon name="volume_up" size={18} />
                    Start Commute Mode
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={btn.tonal}
                    onClick={() => navigate(`/session/${first.mode}`, { state: { ask: `Teach me ${first.name} again, simply.` } })}
                  >
                    <Icon name="mic" size={18} />
                    Revise {first.name} now
                  </button>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date()
  d.setHours(h, m, 0, 0)
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

function relativeDay(d: Date): string {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - today.getTime()) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })
}
