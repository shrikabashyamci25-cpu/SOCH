import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ChatBubble from '../components/ChatBubble.tsx'
import CorrectedText from '../components/CorrectedText.tsx'
import FallbackNote from '../components/FallbackNote.tsx'
import LanguageChip from '../components/LanguageChip.tsx'
import MaterialFab from '../components/MaterialFab.tsx'
import MicButton from '../components/MicButton.tsx'
import ProjectPanel from '../components/ProjectPanel.tsx'
import RetryStatus from '../components/RetryStatus.tsx'
import { DockSpacer, MicDock, TaskHeader, TypeInsteadLink } from '../components/TaskLayout.tsx'
import Transcript from '../components/Transcript.tsx'
import TypeBox from '../components/TypeBox.tsx'
import { Banner, Icon, Loading, LoadingCard, btn } from '../components/ui.tsx'
import VoiceErrorBanner, { isVoiceBlocked } from '../components/VoiceErrorBanner.tsx'
import { DEMO_BUILD } from '../demo/index.ts'
import { STITCH_URL } from '../features/stitch.ts'
import { useBuilder } from '../features/useBuilder.ts'
import type { BuildPhase } from '../features/useBuilder.ts'
import { providerBadge } from '../llm/provider.ts'
import type { BuildPlan } from '../llm/types.ts'
import { clearAttachments } from '../store/material.ts'
import { updateSettings, useSettings } from '../store/settings.ts'

const IDEAS = ['A to-do list website', 'A calculator web app', 'A personal portfolio page', 'A quiz game in Python']

const TYPE_PLACEHOLDER: Record<BuildPhase['kind'], string> = {
  design: 'Type “skip” to let SOCH design it…',
  ask: 'Describe what you want to build…',
  thinking: 'Please wait…',
  step: 'Ask a doubt, or type “next”…',
  done: 'Ask anything about your project…',
  error: '',
}

/** "Build a project" (under Code): SOCH builds it file by file and explains each step as it goes. */
export default function Build() {
  const s = useBuilder()
  const settings = useSettings()
  // Like a new lesson: this tool starts with no notes attached.
  useEffect(() => clearAttachments(), [])
  const { phase, plan } = s
  const isDemo = s.provider.id === 'demo'
  const blocked = isVoiceBlocked(s.recSupported, s.recError, s.permission)
  const showTyping = (s.typingOpen || blocked) && phase.kind !== 'thinking' && phase.kind !== 'error' && phase.kind !== 'design'
  const upTo = plan ? (phase.kind === 'step' ? phase.index : plan.steps.length - 1) : 0
  const building = plan && (phase.kind === 'step' || phase.kind === 'done')
  const projectPanel = building && plan && (
    <ProjectPanel
      plan={plan}
      upTo={upTo}
      activeFile={phase.kind === 'step' ? plan.steps[phase.index].file : null}
      complete={phase.kind === 'done'}
    />
  )

  return (
    <div className="flex min-h-screen flex-col">
      <TaskHeader
        title="Build a project"
        subtitle={`${providerBadge(s.provider)} · Code`}
        actions={
          <>
            <LanguageChip compact value={settings.language} onChange={(language) => updateSettings({ language })} />
            {phase.kind !== 'ask' && (
              <button type="button" onClick={s.reset} className={`${btn.tonal} px-3 lg:px-4`} aria-label="New project">
                <Icon name="add_comment" size={18} />
                <span className="hidden lg:inline">New project</span>
              </button>
            )}
          </>
        }
      />

      <main
        id="main"
        tabIndex={-1}
        className="mx-auto grid w-full max-w-md flex-1 grid-cols-1 items-start gap-section px-page py-4 outline-none sm:max-w-2xl lg:max-w-7xl lg:grid-cols-12 lg:gap-section-lg lg:px-page-lg lg:py-5"
      >
        {/* Desktop: the project (code + preview) on the right, updated as SOCH builds. Mobile: under the step. */}
        {projectPanel && (
          <aside className="hidden flex-col gap-4 lg:sticky lg:top-24 lg:col-span-7 lg:col-start-6 lg:row-start-1 lg:flex">{projectPanel}</aside>
        )}

        <section
          className={`flex flex-col gap-4 lg:row-start-1 ${building ? 'lg:col-span-5 lg:col-start-1' : 'lg:col-span-8 lg:col-start-3'}`}
        >
          <VoiceErrorBanner supported={s.recSupported} error={s.recError} permission={s.permission} onDismiss={s.clearRecError} />

          {s.notice && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-xl bg-inverse-surface py-1 pr-1 pl-4 text-inverse-on-surface"
            >
              <span className="inline-flex items-center gap-2 text-body-md">
                <Icon name="info" size={18} />
                {s.notice}
              </span>
              <button
                type="button"
                onClick={s.dismissNotice}
                aria-label="Dismiss"
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
          )}
          <RetryStatus />
          <FallbackNote />

          {phase.kind === 'ask' && (
            <article className="flex flex-col gap-3 rounded-xl soch-card border border-outline-variant/40 bg-surface-container-lowest p-5 dark:bg-surface-container-low">
              <span className="inline-flex items-center gap-1 text-label-sm text-primary">
                <Icon name="construction" size={16} />
                SOCH · Project builder
              </span>
              <h2 className="font-display text-headline-md">What do you want to build?</h2>
              <p className="text-body-md text-on-surface-variant">
                Tap the mic and describe it. SOCH builds it with you one file at a time — explaining every step, showing exactly what to
                type, with a live preview — and you can stop it any time to ask a doubt.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <p className="text-label-sm text-on-surface-variant">Try saying</p>
                <div className="flex flex-wrap gap-2">
                  {(isDemo ? DEMO_BUILD.sampleRequests : IDEAS).map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => s.startBuild(idea)}
                      className="min-h-9 rounded-full bg-primary-container px-4 py-1.5 text-left text-label-sm text-on-primary-container hover:opacity-90"
                      title="Tap to build this"
                    >
                      “{idea}”
                    </button>
                  ))}
                </div>
              </div>
              {isDemo && <p className="text-label-sm font-normal text-on-surface-variant">{DEMO_BUILD.note}</p>}
            </article>
          )}

          {phase.kind === 'design' && <DesignCard prompt={phase.prompt} error={phase.error} onUse={s.useDesign} onSkip={s.skipDesign} />}

          {phase.kind === 'thinking' && <LoadingCard label="Planning your project and writing the code…" lines={4} />}

          {s.chat.length > 0 && (
            <ul className="flex flex-col gap-4" aria-label="Conversation">
              {s.chat.map((e) => (
                <ChatBubble key={e.id} role={e.role} onReplay={e.role === 'soch' ? () => s.replay(e) : undefined}>
                  {e.tokens ? <CorrectedText tokens={e.tokens} /> : e.text}
                </ChatBubble>
              ))}
            </ul>
          )}

          {phase.kind === 'step' && plan && (
            <BuildStepCard
              plan={plan}
              phase={phase}
              onNext={s.next}
              onBack={s.back}
              onAgain={s.again}
              onReplay={s.replayStep}
              onGoTo={s.goToStep}
            />
          )}

          {phase.kind === 'done' && plan && (
            <DoneCard plan={plan} loading={phase.loading} hint={phase.hint} onReview={() => s.goToStep(0)} onNew={s.reset} />
          )}

          {projectPanel && <div className="lg:hidden">{projectPanel}</div>}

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
                  <Link
                    to="/settings"
                    className="inline-flex min-h-11 items-center justify-center rounded-full px-4 text-label-sm underline"
                  >
                    Settings
                  </Link>
                </div>
              }
            />
          )}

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
            <MicButton state={s.mic.state} onClick={s.mic.onClick} label={s.mic.label} />
            {!showTyping && phase.kind !== 'thinking' && phase.kind !== 'error' && phase.kind !== 'design' && (
              <TypeInsteadLink onClick={s.openTyping} />
            )}
            {showTyping && <TypeBox placeholder={TYPE_PLACEHOLDER[phase.kind]} onSubmit={s.submitText} />}
          </MicDock>
          <DockSpacer />
        </section>
      </main>
      <MaterialFab isDemo={isDemo} lessonActive={phase.kind !== 'ask'} />
    </div>
  )
}

interface BuildStepCardProps {
  plan: BuildPlan
  phase: Extract<BuildPhase, { kind: 'step' }>
  onNext: () => void
  onBack: () => void
  onAgain: () => void
  onReplay: () => void
  onGoTo: (i: number) => void
}

function BuildStepCard({ plan, phase, onNext, onBack, onAgain, onReplay, onGoTo }: BuildStepCardProps) {
  const step = plan.steps[phase.index]
  const total = plan.steps.length
  const last = phase.index === total - 1
  const isNewFile = !plan.steps.slice(0, phase.index).some((s) => s.file === step.file)
  return (
    <article
      className="flex flex-col gap-3 rounded-xl border-2 border-primary/40 bg-surface-container-lowest p-5 dark:bg-surface-container-low"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-primary px-2 py-0.5 text-label-sm text-on-primary tabular-nums">
          Step {phase.index + 1} of {total}
        </span>
        <div className="flex items-center gap-1">
          {plan.steps.map((s, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onGoTo(i)}
              disabled={phase.loading}
              aria-label={`Go to step ${i + 1}: ${s.title}`}
              className="flex h-6 items-center"
            >
              <span
                className={`h-1.5 rounded-full transition-all ${i === phase.index ? 'w-5 bg-primary' : i < phase.index ? 'w-2.5 bg-primary/50' : 'w-2.5 bg-surface-container-highest'}`}
              />
            </button>
          ))}
        </div>
      </div>

      <h2 className="text-title-lg">{step.title}</h2>
      <span className="inline-flex w-fit items-center gap-1 rounded-full bg-surface-container px-2 py-0.5 font-code text-label-sm">
        <Icon name="description" size={14} />
        {step.file} · {isNewFile ? 'new file' : 'update'}
      </span>

      {phase.loading ? (
        <Loading label={phase.answering ? 'Answering your doubt…' : 'Finding a simpler way to explain this…'} />
      ) : (
        <p className="text-body-lg text-pretty text-on-surface-variant">{phase.simpler ?? step.say}</p>
      )}
      {phase.simpler && !phase.loading && (
        <span className="w-fit rounded-full bg-warning-container px-2 py-0.5 text-label-sm text-on-warning-container">Simpler version</span>
      )}

      <div className="flex gap-3 rounded-lg bg-secondary-container/60 p-3 text-on-secondary-container">
        <Icon name="construction" size={20} className="mt-0.5 shrink-0" />
        <div className="flex flex-col gap-0.5">
          <span className="text-label-sm">Your turn</span>
          <span className="text-body-md">{step.todo}</span>
        </div>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          disabled={phase.loading || phase.index === 0}
          className={btn.icon}
          aria-label="Previous step"
        >
          <Icon name="arrow_back" />
        </button>
        <button type="button" onClick={onAgain} disabled={phase.loading} className={btn.outline}>
          <Icon name="help" size={18} />
          Explain again
        </button>
        <button type="button" onClick={onReplay} disabled={phase.loading} className={btn.icon} aria-label="Replay this step">
          <Icon name="volume_up" />
        </button>
        <button type="button" onClick={onNext} disabled={phase.loading} className={`${btn.primary} ml-auto`}>
          {last ? 'Finish project' : 'Next step'}
          <Icon name="arrow_forward" size={18} />
        </button>
      </div>
      <p className="text-label-sm font-normal text-on-surface-variant">
        {phase.hint || 'Ask any doubt about this step (“why do we need this line?”). Say “next” to continue, or “why” to hear it simpler.'}
      </p>
    </article>
  )
}

/** Design it in Google Stitch: copy SOCH's prompt, paste Stitch's code back (or skip). */
function DesignCard({ prompt, error, onUse, onSkip }: { prompt: string; error: string; onUse: (code: string) => void; onSkip: () => void }) {
  const [code, setCode] = useState('')
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // clipboard blocked: the prompt is selectable text
    }
  }
  return (
    <article className="flex flex-col gap-4 rounded-xl border-2 border-primary/40 bg-surface-container-lowest p-5 dark:bg-surface-container-low" aria-live="polite">
      <span className="inline-flex items-center gap-1 text-label-sm text-primary">
        <Icon name="palette" size={16} />
        Design it in Google Stitch
      </span>
      <h2 className="font-display text-headline-md">Get a professional design first</h2>

      <ol className="flex flex-col gap-3">
        <li className="flex flex-col gap-2">
          <span className="text-label-lg">1. Copy this prompt</span>
          <p className="rounded-lg bg-surface-container p-3 text-body-md select-all">{prompt}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={copy} className={btn.tonal}>
              <Icon name={copied ? 'check' : 'content_copy'} size={18} />
              {copied ? 'Copied' : 'Copy prompt'}
            </button>
            <a href={STITCH_URL} target="_blank" rel="noopener noreferrer" className={btn.outline}>
              <Icon name="open_in_new" size={18} />
              Open Stitch
            </a>
          </div>
        </li>
        <li className="text-body-md text-on-surface-variant">
          <span className="text-label-lg text-on-surface">2. In Stitch</span> paste it, let it design the screen, then open the screen's
          code and copy all of the HTML.
        </li>
        <li className="flex flex-col gap-2">
          <label htmlFor="stitch-code" className="text-label-lg">
            3. Paste the code here
          </label>
          <textarea
            id="stitch-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            rows={7}
            spellCheck={false}
            placeholder="<!DOCTYPE html> …"
            className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest p-3 font-code text-code-sm focus:border-primary focus:outline-none dark:bg-surface-container"
          />
          {error && (
            <p role="alert" className="text-body-md text-error">
              {error}
            </p>
          )}
        </li>
      </ol>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onSkip} className={btn.outline}>
          Skip — SOCH designs it
        </button>
        <button type="button" onClick={() => onUse(code)} disabled={!code.trim()} className={`${btn.primary} ml-auto`}>
          <Icon name="auto_awesome" size={18} />
          Use my design
        </button>
      </div>
      <p className="text-label-sm font-normal text-on-surface-variant">
        SOCH keeps your design exactly as Stitch made it and writes the JavaScript that makes it work, step by step.
      </p>
    </article>
  )
}

function DoneCard({
  plan,
  loading,
  hint,
  onReview,
  onNew,
}: {
  plan: BuildPlan
  loading: boolean
  hint: string
  onReview: () => void
  onNew: () => void
}) {
  return (
    <article
      className="flex flex-col gap-3 rounded-xl soch-card border border-outline-variant/40 bg-surface-container-lowest p-5 dark:bg-surface-container-low"
      aria-live="polite"
    >
      <span className="inline-flex items-center gap-1 text-label-sm text-primary">
        <Icon name="rocket_launch" size={16} />
        Project ready
      </span>
      <h2 className="font-display text-headline-md">{plan.project}</h2>
      {plan.summary && <p className="text-body-md text-on-surface-variant">{plan.summary}</p>}
      {plan.run.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-label-lg">How to run it</span>
          <ol className="list-decimal pl-5 text-body-md text-on-surface-variant">
            {plan.run.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ol>
        </div>
      )}
      {loading && <Loading label="Answering your doubt…" />}
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" onClick={onReview} className={btn.outline}>
          <Icon name="replay" size={18} />
          Walk through again
        </button>
        <button type="button" onClick={onNew} className={btn.primary}>
          <Icon name="add_comment" size={18} />
          Build something else
        </button>
      </div>
      <p className="text-label-sm font-normal text-on-surface-variant">
        {hint || 'Tap the mic to ask anything about how your project works.'}
      </p>
    </article>
  )
}
