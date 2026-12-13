import { useState } from 'react'
import { Link } from 'react-router-dom'
import DidYouMean from '../components/DidYouMean.tsx'
import FallbackNote from '../components/FallbackNote.tsx'
import RetryStatus from '../components/RetryStatus.tsx'
import DocumentInput from '../components/DocumentInput.tsx'
import LanguageChip from '../components/LanguageChip.tsx'
import MicButton from '../components/MicButton.tsx'
import { DockSpacer, MicDock, TaskHeader, TypeInsteadLink } from '../components/TaskLayout.tsx'
import Transcript from '../components/Transcript.tsx'
import TypeBox from '../components/TypeBox.tsx'
import { Banner, Icon, Loading, LoadingCard, btn } from '../components/ui.tsx'
import VivaReadinessMap, { ReadinessList, readinessPercent } from '../components/VivaReadinessMap.tsx'
import VoiceErrorBanner, { isVoiceBlocked } from '../components/VoiceErrorBanner.tsx'
import { DEMO_VIVA } from '../demo/index.ts'
import { useViva } from '../features/useViva.ts'
import { providerBadge } from '../llm/provider.ts'
import type { VivaPhase } from '../features/useViva.ts'
import type { PartResult } from '../features/viva.ts'
import { updateSettings, useSettings } from '../store/settings.ts'
import { conceptsRepo, lecturesRepo, useRepoItems } from '../store/repo.ts'
import { lectureVivaDocument } from '../features/lecture.ts'

/** Read-only stage indicator: Setup → Questions → Report. */
function StageTabs({ phase, total }: { phase: VivaPhase; total: number }) {
  const current = phase.kind === 'question' ? 1 : phase.kind === 'map' ? 2 : 0
  const labels = ['1. Setup', phase.kind === 'question' ? `2. Q${phase.index + 1} of ${total}` : '2. Questions', '3. Report']
  return (
    <ol className="grid grid-cols-3 gap-1 rounded-full bg-surface-container-low p-1 lg:min-w-96 dark:bg-surface-container" aria-label="Viva stages">
      {labels.map((label, i) => (
        <li
          key={i}
          aria-current={i === current ? 'step' : undefined}
          className={`flex min-h-10 items-center justify-center rounded-full px-2 text-label-sm tabular-nums ${
            i === current ? 'soch-selected bg-primary text-on-primary' : 'text-on-surface-variant'
          }`}
        >
          {label}
        </li>
      ))}
    </ol>
  )
}

export default function Viva() {
  const v = useViva()
  const settings = useSettings()
  const [doc, setDoc] = useState('')
  // Saved Lecture Capture notes: one tap to be examined on what was taught in class.
  const lectures = useRepoItems(lecturesRepo)
  const conceptName = (id: string) => conceptsRepo.get(id)?.name
  const lectureConcepts = [...new Set(lectures.flatMap((l) => (l.conceptIds ?? []).map(conceptName).filter((n): n is string => !!n)))]
  const lectureDoc = lectureVivaDocument(lectures, conceptName)
  const { phase, plan, results } = v
  const isDemo = v.provider.id === 'demo'
  const blocked = isVoiceBlocked(v.recSupported, v.recError, v.permission)
  const inQuestion = phase.kind === 'question'
  const showTyping = inQuestion && (v.typingOpen || blocked)
  const result = inQuestion ? results[phase.index] : undefined
  const attempt = inQuestion ? (phase.followUp ? result?.followUp : result?.first) : undefined
  const answered = results.filter((r): r is PartResult => Boolean(r))

  return (
    <div className="flex min-h-screen flex-col">
      <TaskHeader
        title="Viva practice"
        subtitle={plan && phase.kind !== 'input' ? `${plan.project} · ${providerBadge(v.provider)}` : providerBadge(v.provider)}
        actions={
          <>
            <LanguageChip compact value={settings.language} onChange={(language) => updateSettings({ language })} />
            {phase.kind !== 'input' && (
              <button type="button" onClick={v.reset} className={`${btn.tonal} px-3 lg:px-4`} aria-label="New document">
                <Icon name="note_add" size={18} />
                <span className="hidden lg:inline">New document</span>
              </button>
            )}
          </>
        }
        controls={<StageTabs phase={phase} total={plan?.parts.length ?? 0} />}
      />

      <main id="main" tabIndex={-1} className="mx-auto grid w-full max-w-md flex-1 outline-none grid-cols-1 items-start gap-section px-page py-4 sm:max-w-2xl lg:max-w-6xl lg:grid-cols-12 lg:gap-section-lg lg:px-page-lg lg:py-8">
        <section
          className={`flex flex-col gap-5 ${inQuestion ? 'lg:col-span-6' : 'lg:col-span-8 lg:col-start-3'}`}
        >
          {inQuestion && (
            <VoiceErrorBanner supported={v.recSupported} error={v.recError} permission={v.permission} onDismiss={v.clearRecError} />
          )}
          {v.notice && (
            <div role="status" className="flex items-center justify-between gap-2 rounded-xl bg-inverse-surface py-1 pr-1 pl-4 text-inverse-on-surface">
              <span className="inline-flex items-center gap-2 text-body-md">
                <Icon name="graphic_eq" size={18} />
                {v.notice}
              </span>
              <button type="button" onClick={v.dismissNotice} aria-label="Dismiss" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full">
                <Icon name="close" size={18} />
              </button>
            </div>
          )}

          <RetryStatus />
          <FallbackNote />

          {phase.kind === 'input' && (
            <>
              {isDemo && (
                <Banner tone="primary" icon="info" role="status">
                  Demo mode always examines the sample AgriVision project. Add an API key in Settings to be examined on your own
                  document.
                </Banner>
              )}
              {lectures.length > 0 && (
                <article className="soch-card flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary-container/30 p-4 lg:p-card">
                  <div className="flex items-start gap-3">
                    <Icon name="co_present" size={22} className="mt-0.5 text-primary" />
                    <div className="flex min-w-0 flex-col gap-1">
                      <h2 className="text-title-md">Viva on your lecture notes</h2>
                      <p className="text-body-md text-on-surface-variant">
                        {lectures.length === 1 ? '1 saved lecture' : `${lectures.length} saved lectures`}
                        {lectureConcepts.length > 0 && ` · ${lectureConcepts.slice(0, 4).join(', ')}${lectureConcepts.length > 4 ? '…' : ''}`}
                      </p>
                      {isDemo && <p className="text-label-sm text-on-surface-variant">Demo mode still asks about the sample project.</p>}
                    </div>
                  </div>
                  <button type="button" onClick={() => v.start(lectureDoc)} className={`${btn.primary} self-start`}>
                    <Icon name="record_voice_over" size={18} />
                    Start viva from lectures
                  </button>
                </article>
              )}
              <DocumentInput value={doc} onChange={setDoc} sample={DEMO_VIVA.sampleDocument} onStart={() => v.start(doc)} />
            </>
          )}

          {phase.kind === 'extracting' && (
            <LoadingCard label="Reading your project and picking what an examiner will ask…" lines={4} />
          )}

          {plan?.note && phase.kind !== 'input' && (
            <Banner tone="neutral" icon="info" role="status">
              {plan.note}
            </Banner>
          )}

          {inQuestion && plan && (
            <>
              <article
                className="soch-card flex flex-col gap-4 rounded-xl border-2 border-primary/35 bg-surface-container-lowest p-card lg:p-card-lg dark:bg-surface-container-low"
                aria-live="polite"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-primary px-4 py-1 text-label-sm text-on-primary tabular-nums">
                      Q{phase.index + 1} of {plan.parts.length}
                    </span>
                    {phase.followUp && (
                      <span className="rounded-full bg-warning-container px-3 py-1 text-label-sm text-on-warning-container">Follow-up: why?</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={v.repeatQuestion}
                    disabled={phase.stage === 'scoring'}
                    aria-label="Repeat question"
                    className={`${btn.icon} -my-2 -mr-2`}
                  >
                    <Icon name="volume_up" />
                  </button>
                </div>
                <h2 className="font-display text-headline-md text-balance">{v.currentQuestion}</h2>
                <p className="text-body-md text-on-surface-variant">
                  {plan.parts[phase.index].name} · {plan.project}
                </p>

                {phase.stage === 'scoring' && (
                  <Loading label="The examiner is thinking…" />
                )}

                {phase.stage === 'feedback' && attempt && (
                  <div className="flex flex-col gap-2 rounded-xl bg-surface-container-low p-4 dark:bg-surface-container">
                    <span className="text-label-sm text-on-surface-variant">Your answer</span>
                    <p className="text-body-lg">“{attempt.answer}”</p>
                    <p className="flex items-start gap-2 pt-1">
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-label-sm tabular-nums ${
                          attempt.score >= 4
                            ? 'bg-success-container text-on-success-container'
                            : attempt.score === 3
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-error-container text-on-error-container'
                        }`}
                      >
                        {attempt.score}/5
                      </span>
                      <span className="text-body-md">{attempt.feedback}</span>
                    </p>
                  </div>
                )}

                {phase.stage === 'feedback' && (
                  <button type="button" onClick={v.next} className={`${btn.primary} self-end`}>
                    Continue
                    <Icon name="arrow_forward" size={18} />
                  </button>
                )}
              </article>

              {/* Parts overview */}
              <ol className="flex gap-2 overflow-x-auto pb-1" aria-label="Viva parts">
                {plan.parts.map((p, i) => (
                  <li
                    key={p.id}
                    className={`shrink-0 rounded-full px-3 py-1 text-label-sm ${
                      i === phase.index
                        ? 'bg-primary-container text-on-primary-container'
                        : results[i]
                          ? 'bg-surface-container-high text-on-surface'
                          : 'bg-surface-container-low text-on-surface-variant dark:bg-surface-container'
                    }`}
                  >
                    {i + 1}. {p.name}
                  </li>
                ))}
              </ol>

              <MicDock>
                <Transcript listening={v.listening} transcribing={v.transcribing} interim={v.interim} pending={null} pendingId={0} onSend={() => {}} onDiscard={() => {}} />
                {v.guess && <DidYouMean guess={v.guess} onYes={() => v.answerGuess(true)} onNo={() => v.answerGuess(false)} />}
                <MicButton state={v.mic.state} onClick={v.mic.onClick} label={v.mic.label} />
                {!showTyping && <TypeInsteadLink onClick={v.openTyping} />}
                {showTyping && <TypeBox placeholder="Type your answer…" onSubmit={v.submitText} />}
              </MicDock>
              <DockSpacer />
            </>
          )}

          {phase.kind === 'map' && plan && (
            <VivaReadinessMap project={plan.project} results={results} onPracticeAgain={v.practiceAgain} onNewDocument={v.reset} />
          )}

          {phase.kind === 'error' && (
            <Banner
              tone="error"
              icon="error"
              title={phase.message}
              action={
                <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                  <button type="button" onClick={v.retry} className="min-h-11 rounded-full bg-error px-4 text-label-sm text-on-error">
                    Try again
                  </button>
                  <Link to="/settings" className="inline-flex min-h-11 items-center justify-center rounded-full px-4 text-label-sm underline">
                    Settings
                  </Link>
                </div>
              }
            />
          )}
        </section>

        {/* Desktop: live readiness while answering */}
        {inQuestion && plan && (
          <aside className="hidden flex-col gap-4 rounded-xl soch-card border border-outline-variant/40 bg-surface-container-lowest p-7 lg:col-span-6 lg:flex dark:bg-surface-container-low">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-headline-md">Viva readiness</h2>
                <p className="text-body-md text-on-surface-variant">Live assessment by project part</p>
              </div>
              {answered.length > 0 && (
                <span className="rounded-full bg-primary-container px-4 py-1 font-display text-headline-md text-on-primary-container tabular-nums">
                  {readinessPercent(answered)}%
                </span>
              )}
            </div>
            {answered.length > 0 ? (
              <ReadinessList results={answered} tinted />
            ) : (
              <p className="rounded-xl bg-surface-container-low p-4 text-body-md text-on-surface-variant dark:bg-surface-container">
                Answer the first question and each part will appear here as Can explain, Shaky or Can't explain yet.
              </p>
            )}
          </aside>
        )}
      </main>
    </div>
  )
}
