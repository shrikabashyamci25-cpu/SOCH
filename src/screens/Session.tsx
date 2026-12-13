import { useEffect, useRef } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import ChatBubble from '../components/ChatBubble.tsx'
import CodeBox, { CodeInput } from '../components/CodeBox.tsx'
import CorrectedText from '../components/CorrectedText.tsx'
import DidYouMean from '../components/DidYouMean.tsx'
import FallbackNote from '../components/FallbackNote.tsx'
import RetryStatus from '../components/RetryStatus.tsx'
import DoPanel from '../components/DoPanel.tsx'
import ExplainPanel from '../components/ExplainPanel.tsx'
import HonestyBadge from '../components/HonestyBadge.tsx'
import LanguageChip from '../components/LanguageChip.tsx'
import MaterialFab from '../components/MaterialFab.tsx'
import MaterialUseNote from '../components/MaterialUseNote.tsx'
import MicButton from '../components/MicButton.tsx'
import ModeSwitch from '../components/ModeSwitch.tsx'
import SessionToggles from '../components/SessionToggles.tsx'
import StepCard from '../components/StepCard.tsx'
import StrictModeBar from '../components/StrictModeBar.tsx'
import { DockSpacer, MicDock, TaskHeader, TypeInsteadLink } from '../components/TaskLayout.tsx'
import Transcript from '../components/Transcript.tsx'
import UnderTheHood from '../components/UnderTheHood.tsx'
import TypeBox from '../components/TypeBox.tsx'
import { Banner, Icon, LoadingCard, btn } from '../components/ui.tsx'
import VoiceErrorBanner, { isVoiceBlocked } from '../components/VoiceErrorBanner.tsx'
import { DEMO_SCENARIOS } from '../demo/index.ts'
import { useCoreLoop } from '../features/useCoreLoop.ts'
import type { Phase } from '../features/useCoreLoop.ts'
import { providerBadge } from '../llm/provider.ts'
import type { SessionMode } from '../llm/types.ts'
import { setAttachments } from '../store/material.ts'
import { updateSettings, useSettings } from '../store/settings.ts'
import StatusPill from '../voice/StatusPill.tsx'

function isSessionMode(v: string | undefined): v is SessionMode {
  return v === 'code' || v === 'subject'
}

export default function Session() {
  const { mode } = useParams()
  if (!isSessionMode(mode)) return <Navigate to="/" replace />
  // key: switching Code ↔ Subject starts a fresh session.
  return <CoreLoopScreen key={mode} mode={mode} />
}

const TYPE_PLACEHOLDER: Record<Phase['kind'], string> = {
  ask: 'Type your doubt…',
  thinking: 'Please wait…',
  step: 'Ask a doubt, or type “next”…',
  do: 'Type your answer…',
  explain: 'Type your explanation…',
  error: '',
}

function CoreLoopScreen({ mode }: { mode: SessionMode }) {
  const s = useCoreLoop(mode)
  // A new session starts with no course material (like a new chat). Coming from History it can carry
  // that lesson's files ("attach") and its question ("ask"); from Home, "listen" opens the mic. Applied once.
  const location = useLocation()
  const navigate = useNavigate()
  const startedRef = useRef(false)
  const autoListenRef = useRef(false)
  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    const nav = location.state as { ask?: unknown; attach?: unknown; listen?: unknown } | null
    const attach = Array.isArray(nav?.attach) ? nav.attach.filter((x): x is string => typeof x === 'string') : []
    setAttachments(attach)
    if (nav) navigate(location.pathname, { replace: true, state: null })
    if (typeof nav?.ask === 'string' && nav.ask.trim()) s.startTeach(nav.ask)
    // From Home's big mic: start listening straight away (same as tapping the mic here).
    else if (nav?.listen === true) autoListenRef.current = true
  }, [location.state, location.pathname, navigate, s])
  // Deferred a tick (and cleared on cleanup) so a dev StrictMode remount, which aborts recognition, can't cancel it.
  useEffect(() => {
    if (!autoListenRef.current) return
    const t = window.setTimeout(() => {
      autoListenRef.current = false
      s.mic.onClick()
    }, 0)
    return () => window.clearTimeout(t)
  }, [s])
  const settings = useSettings()
  const { phase, plan, work } = s
  const isDemo = s.provider.id === 'demo'
  const demoForMode = DEMO_SCENARIOS.filter((d) => d.mode === mode)
  const honestySamples = (mode === 'code'
    ? ['My approach is right, no?', 'I think nested loops are fine']
    : [demoForMode[0]?.honesty.claims[0]?.sample ?? '']
  ).filter(Boolean)
  const sampleCode = mode === 'code' && isDemo ? DEMO_SCENARIOS.find((d) => d.mode === 'code')?.sampleCode : undefined
  const blocked = isVoiceBlocked(s.recSupported, s.recError, s.permission)
  const done = phase.kind === 'explain' && phase.stage === 'scored'
  const showTyping = (s.typingOpen || blocked) && phase.kind !== 'thinking' && phase.kind !== 'error' && !done
  const step = phase.kind === 'step' && plan ? (phase.simpler ?? plan.steps[phase.index]) : null

  const hasAside = mode === 'code' && (phase.kind === 'ask' || s.code.trim() !== '')

  const newQuestion = phase.kind !== 'ask' && (
    <button type="button" onClick={s.reset} className={`${btn.tonal} px-3 lg:px-4`} aria-label="New question">
      <Icon name="add_comment" size={18} />
      <span className="hidden lg:inline">New question</span>
    </button>
  )

  return (
    <div className="flex min-h-screen flex-col">
      <TaskHeader
        title={mode === 'code' ? 'Code' : 'Subject'}
        subtitle={`${providerBadge(s.provider)} · Voice tutor`}
        actions={
          <>
            <LanguageChip compact value={settings.language} onChange={(language) => updateSettings({ language })} />
            <UnderTheHood compact />
            {newQuestion}
          </>
        }
        controls={<ModeSwitch value={s.style} onChange={s.setStyle} disabled={work !== null} />}
      />

      <main id="main" tabIndex={-1} className="mx-auto grid w-full max-w-md flex-1 outline-none grid-cols-1 items-start gap-section px-page py-4 sm:max-w-2xl lg:max-w-6xl lg:grid-cols-12 lg:gap-section-lg lg:px-page-lg lg:py-5">
        {/* Desktop: right-hand code scratchpad. Mobile: top of the page. */}
        {hasAside && (
          <aside className="flex flex-col gap-5 lg:col-span-5 lg:col-start-8 lg:row-start-1">
            {phase.kind === 'ask' ? (
              <CodeInput value={s.code} onChange={s.setCode} sample={sampleCode} />
            ) : (
              <details className="rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 py-1 dark:bg-surface-container">
                <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-label-lg">
                  <Icon name="code_blocks" size={18} className="text-primary" />
                  Your code
                </summary>
                <div className="pb-3">
                  <CodeBox code={s.code} title="Your code" />
                </div>
              </details>
            )}
          </aside>
        )}

        <section
          className={`flex flex-col gap-4 lg:row-start-1 ${hasAside ? 'lg:col-span-7 lg:col-start-1' : 'lg:col-span-8 lg:col-start-3'}`}
        >
          <StatusPill className="self-start" />

          {phase.kind === 'ask' && (
            <SessionToggles strict={s.strict} onStrict={s.setStrict} doItForMe={s.doItForMe} onDoItForMe={s.setDoItForMe} />
          )}
          {s.strict && phase.kind !== 'ask' && <StrictModeBar tally={s.tally} timer={s.timer} />}

          <VoiceErrorBanner supported={s.recSupported} error={s.recError} permission={s.permission} onDismiss={s.clearRecError} />

          {s.notice && (
            <div role="status" className="flex items-center justify-between gap-2 rounded-xl bg-inverse-surface py-1 pr-1 pl-4 text-inverse-on-surface">
              <span className="inline-flex items-center gap-2 text-body-md">
                <Icon name="graphic_eq" size={18} />
                {s.notice}
              </span>
              <button type="button" onClick={s.dismissNotice} aria-label="Dismiss" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full">
                <Icon name="close" size={18} />
              </button>
            </div>
          )}

          <RetryStatus />
          <FallbackNote />

          {s.materialUse && <MaterialUseNote use={s.materialUse} />}

          {s.honesty && <HonestyBadge state={s.honesty} onDismiss={s.dismissHonesty} />}

          {/* Ask */}
          {phase.kind === 'ask' && (
            <article className="flex flex-col gap-3 rounded-xl soch-card border border-outline-variant/40 bg-surface-container-lowest p-5 dark:bg-surface-container-low">
              <span className="text-label-sm text-primary">SOCH · Ready when you are</span>
              <h2 className="font-display text-headline-md">What's your doubt?</h2>
              <p className="text-body-md text-on-surface-variant">Tap the mic and ask out loud — English, Hinglish, Kanglish, all fine.</p>
              {isDemo && demoForMode.length > 0 && (
                <div className="flex flex-col gap-2 pt-1">
                  <p className="text-label-sm text-on-surface-variant">Try saying</p>
                  <div className="flex flex-wrap gap-2">
                    {demoForMode.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => s.startTeach(d.sampleQuestion)}
                        className="min-h-9 rounded-full bg-primary-container px-4 py-1.5 text-left text-label-sm text-on-primary-container hover:opacity-90"
                        title="Tap to use this question"
                      >
                        “{d.sampleQuestion}”
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {isDemo && honestySamples.length > 0 && (
                <p className="text-body-md text-on-surface-variant">
                  <Icon name="fact_check" size={16} className="mr-1 text-error" />
                  Honesty check: during a lesson, try saying{' '}
                  {honestySamples.map((c, i) => (
                    <span key={c}>
                      {i > 0 && ' or '}
                      <span className="text-on-surface">“{c}”</span>
                    </span>
                  ))}
                </p>
              )}
            </article>
          )}

          {/* Thinking */}
          {phase.kind === 'thinking' && <LoadingCard label={phase.label} />}

          {/* Conversation */}
          {s.chat.length > 0 && (
            <ul className="flex flex-col gap-4" aria-label="Conversation">
              {s.chat.map((e) => (
                <ChatBubble key={e.id} role={e.role} onReplay={e.role === 'soch' ? () => s.replay(e) : undefined}>
                  {e.tokens ? <CorrectedText tokens={e.tokens} /> : e.text}
                </ChatBubble>
              ))}
            </ul>
          )}

          {/* Teach */}
          {phase.kind === 'step' && step && plan && (
            <StepCard
              step={step}
              index={phase.index}
              total={plan.steps.length}
              simpler={phase.simpler !== null}
              loading={phase.loading}
              answering={phase.answering}
              hint={phase.hint}
              onNext={s.next}
              onAgain={s.again}
              onReplay={s.replayCurrentStep}
            />
          )}

          {/* Do (stays visible during explain-back) */}
          {work && (phase.kind === 'do' || phase.kind === 'explain') && (
            <DoPanel work={work} active={phase.kind === 'do'} onReveal={s.revealAnswer} onContinue={s.goToExplain} />
          )}

          {/* Explain it back */}
          {phase.kind === 'explain' && plan && (
            <ExplainPanel
              question={plan.explainBackQuestion}
              stage={phase.stage}
              guide={phase.guide}
              answer={phase.answer}
              result={phase.result}
              listening={s.listening}
              saved={s.saved}
              onNewQuestion={s.reset}
            />
          )}

          {/* Error */}
          {phase.kind === 'error' && (
            <Banner
              tone="error"
              icon="error"
              title={phase.message}
              action={
                <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                  <button type="button" onClick={s.retry} className="min-h-11 rounded-full bg-error px-4 text-label-sm text-on-error">
                    Try again
                  </button>
                  <Link to="/settings" className="inline-flex min-h-11 items-center justify-center rounded-full px-4 text-label-sm underline">
                    Settings
                  </Link>
                </div>
              }
            />
          )}

          {/* Voice dock */}
          <MicDock>
            <Transcript
              listening={s.listening}
              interim={s.interim}
              transcribing={s.transcribing}
              pending={s.pending?.result ?? null}
              pendingId={s.pending?.id ?? 0}
              onSend={s.sendPending}
              onDiscard={s.discardPending}
            />
            {s.guess && <DidYouMean guess={s.guess} onYes={() => s.answerGuess(true)} onNo={() => s.answerGuess(false)} />}
            <MicButton state={s.mic.state} onClick={s.mic.onClick} label={s.mic.label} />
            {!showTyping && !done && phase.kind !== 'thinking' && phase.kind !== 'error' && <TypeInsteadLink onClick={s.openTyping} />}
            {showTyping && <TypeBox placeholder={TYPE_PLACEHOLDER[phase.kind]} onSubmit={s.submitText} />}
          </MicDock>
          <DockSpacer />
        </section>
      </main>
      <MaterialFab isDemo={isDemo} lessonActive={phase.kind !== 'ask'} />
    </div>
  )
}
