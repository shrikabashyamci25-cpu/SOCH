import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import ChatBubble from '../components/ChatBubble.tsx'
import { EmptyArt } from '../components/Illustrations.tsx'
import { Duotone } from '../components/ToolkitTile.tsx'
import { Banner, EmptyState, Icon, PageHeader, Pill, btn, input, scoreTone } from '../components/ui.tsx'
import { clearHistory, deleteLesson, useHistory, useHistoryEnabled } from '../store/history.ts'
import { hasDoc, useStoredDocs } from '../store/material.ts'
import type { LessonRecord } from '../store/history.ts'
import { useSettings } from '../store/settings.ts'
import { detectSpeechLang } from '../voice/language.ts'
import { useSpeechSynthesis } from '../voice/useSpeechSynthesis.ts'

const STYLE_LABEL = { learn: 'Learn', copilot: 'Co-pilot', fast: 'Fast' } as const

function dayLabel(t: number): string {
  const d = new Date(t)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

const time = (t: number) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

/** Five glowing score dots (or "Not finished"). */
function ScoreDots({ lesson }: { lesson: LessonRecord }) {
  if (!lesson.result) return <Pill tone="neutral">Not finished</Pill>
  const score = lesson.result.score
  return (
    <span className="inline-flex shrink-0 items-center gap-1 pt-1" role="img" aria-label={`Score ${score} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={`h-2 w-2 rounded-full ${n <= score ? 'soch-glow-dot' : 'bg-surface-container-highest'}`} />
      ))}
    </span>
  )
}

function ResultPill({ lesson }: { lesson: LessonRecord }) {
  if (!lesson.result) return <Pill tone="neutral">Not finished</Pill>
  return (
    <Pill tone={scoreTone(lesson.result.score)} className="tabular-nums">
      {lesson.result.score}/5
    </Pill>
  )
}

/** /history and /history/:id */
export default function History() {
  const { id } = useParams()
  return id ? <LessonDetail id={id} /> : <LessonList />
}

function LessonList() {
  const lessons = useHistory()
  const enabled = useHistoryEnabled()
  const [query, setQuery] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const shown = q
      ? lessons.filter((l) => [l.question, l.topic ?? '', ...l.messages.map((m) => m.text)].some((t) => t.toLowerCase().includes(q)))
      : lessons
    const map = new Map<string, LessonRecord[]>()
    for (const l of shown) {
      const k = dayLabel(l.updatedAt)
      map.set(k, [...(map.get(k) ?? []), l])
    }
    return [...map.entries()]
  }, [lessons, query])

  return (
    <div className="flex flex-col gap-section lg:gap-section-lg">
      <PageHeader
        title="History"
        subtitle="Every lesson's conversation, saved on this device."
        actions={
          lessons.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (!confirmClear) return setConfirmClear(true)
              clearHistory()
              setConfirmClear(false)
            }}
            onBlur={() => setConfirmClear(false)}
            className={confirmClear ? btn.danger : btn.text}
          >
            <Icon name="delete" size={18} />
            {confirmClear ? 'Tap again to clear all' : 'Clear history'}
          </button>
          )
        }
      />

      {!enabled && (
        <Banner tone="warning" icon="info" role="status" title="History saving is off">
          <p>
            New lessons aren't being saved. Turn it back on in{' '}
            <Link to="/settings" className="underline">
              Settings
            </Link>
            .
          </p>
        </Banner>
      )}

      {lessons.length === 0 ? (
        <EmptyState
          art={<EmptyArt name="history" />}
          title="No lessons yet"
          action={
            <Link to="/session/code" className={btn.primary}>
              <Icon name="mic" size={18} fill />
              Start a lesson
            </Link>
          }
        >
          Ask a doubt in Code or Subject and the whole conversation is saved here, so you can read it again before your exam.
        </EmptyState>
      ) : (
        <>
          <label className="relative block">
            <span className="sr-only">Search your lessons</span>
            <span className="pointer-events-none absolute top-1/2 left-4 flex -translate-y-1/2 text-on-surface-variant">
              <Icon name="search" size={20} />
            </span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search questions, topics, answers…"
              className={`${input} rounded-full pl-11`}
            />
          </label>

          {groups.length === 0 && <p className="text-body-md text-on-surface-variant">Nothing matches “{query}”.</p>}

          {groups.map(([day, items]) => (
            <section key={day} className="flex flex-col gap-2" aria-label={day}>
              <h2 className="text-label-lg text-on-surface-variant">{day}</h2>
              <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-3">
                {items.map((l, i) => (
                  <li key={l.id} className="soch-pop" style={{ '--i': Math.min(i, 8) } as CSSProperties}>
                    <Link
                      to={`/history/${l.id}`}
                      data-testid="history-item"
                      style={{ '--glow': l.mode === 'code' ? 'var(--color-marigold)' : 'var(--color-sky)' } as CSSProperties}
                      className="soch-tile flex h-full items-start gap-3 rounded-xl p-4"
                    >
                      <span className="soch-badge flex h-11 w-11 shrink-0 items-center justify-center rounded-lg">
                        <Duotone name={l.mode === 'code' ? 'code' : 'subject'} size={24} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="line-clamp-2 text-title-md">{l.question}</span>
                        <span className="text-label-sm font-normal text-on-surface-variant">
                          {[l.topic, STYLE_LABEL[l.style], time(l.updatedAt)].filter(Boolean).join(' · ')}
                        </span>
                        {(l.attachments?.length ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-1 text-label-sm font-normal text-primary">
                            <Icon name="menu_book" size={14} /> {l.attachments!.map((a) => a.name).join(', ')}
                          </span>
                        )}
                      </span>
                      <ScoreDots lesson={l} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  )
}

function LessonDetail({ id }: { id: string }) {
  const lesson = useHistory().find((l) => l.id === id)
  const navigate = useNavigate()
  const settings = useSettings()
  const tts = useSpeechSynthesis(settings.voiceRate)
  useStoredDocs() // re-render if a saved file is deleted
  if (!lesson) return <Navigate to="/history" replace />
  const files = lesson.attachments ?? []
  const available = files.filter((f) => hasDoc(f.id)).map((f) => f.id)

  return (
    <div className="flex flex-col gap-5">
      <Link to="/history" className={`${btn.text} -ml-3 self-start`}>
        <Icon name="arrow_back" size={18} />
        All lessons
      </Link>

      <header className="flex flex-col gap-2">
        <p className="text-label-sm text-on-surface-variant">
          {lesson.mode === 'code' ? 'Code' : 'Subject'} · {STYLE_LABEL[lesson.style]} · {dayLabel(lesson.startedAt)}, {time(lesson.startedAt)}
        </p>
        <h1 className="font-display text-headline-md text-balance lg:text-headline-lg">{lesson.question}</h1>
      </header>

      {files.length > 0 && (
        <section aria-label="Course material for this lesson" className="flex flex-col gap-2 rounded-xl bg-surface-container-low p-4 dark:bg-surface-container">
          <h2 className="inline-flex items-center gap-2 text-label-lg">
            <Icon name="menu_book" size={18} className="text-primary" />
            Material attached to this lesson
          </h2>
          <ul className="flex flex-wrap gap-2">
            {files.map((f) => (
              <li
                key={f.id}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-label-sm ${
                  hasDoc(f.id) ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container-high text-on-surface-variant line-through'
                }`}
                title={hasDoc(f.id) ? f.name : `${f.name} (deleted from this browser)`}
              >
                {f.name}
              </li>
            ))}
          </ul>
          {lesson.materials && lesson.materials.length > 0 && (
            <p className="text-label-sm font-normal text-on-surface-variant">SOCH used passages from: {lesson.materials.join(', ')}</p>
          )}
        </section>
      )}

      {lesson.result ? (
        <section className="flex flex-wrap items-center gap-3 rounded-xl soch-card border border-outline-variant/40 bg-surface-container-lowest p-4 dark:bg-surface-container-low">
          <ResultPill lesson={lesson} />
          <p className="min-w-0 flex-1 basis-60 text-body-md">
            <span className="text-success">✓ {lesson.result.gotRight}</span>
            {lesson.result.toAdd && <span className="block text-on-surface-variant">+ {lesson.result.toAdd}</span>}
          </p>
        </section>
      ) : (
        <Banner tone="neutral" icon="info" role="status">
          This lesson wasn't finished (no explain-back yet).
        </Banner>
      )}

      {lesson.keyConcept && (
        <p className="rounded-xl bg-primary-container/50 p-4 text-body-md text-on-primary-container">
          <span className="text-label-lg">Key concept: </span>
          {lesson.keyConcept}
        </p>
      )}

      <ul className="flex flex-col gap-4" aria-label="Conversation">
        {lesson.messages.map((m, i) => (
          <ChatBubble
            key={i}
            role={m.role}
            onReplay={m.role === 'soch' ? () => void tts.speak(m.text, detectSpeechLang(m.text, settings.language), { interrupt: true }) : undefined}
          >
            {m.text}
          </ChatBubble>
        ))}
      </ul>

      <div className="flex flex-wrap gap-2 border-t border-outline-variant/40 pt-4">
        <button
          type="button"
          onClick={() => navigate(`/session/${lesson.mode}`, { state: { ask: lesson.question, attach: available } })}
          className={btn.primary}
        >
          <Icon name="replay" size={18} />
          Ask this again
        </button>
        {available.length > 0 && (
          <button type="button" onClick={() => navigate(`/session/${lesson.mode}`, { state: { attach: available } })} className={btn.secondary}>
            <Icon name="menu_book" size={18} />
            New question with this material
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            tts.stop()
            deleteLesson(lesson.id)
            navigate('/history', { replace: true })
          }}
          className={btn.outline}
        >
          <Icon name="delete" size={18} />
          Delete
        </button>
      </div>
    </div>
  )
}
