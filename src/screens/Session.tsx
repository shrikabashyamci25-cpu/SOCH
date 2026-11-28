import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import ChatBubble from '../components/ChatBubble.tsx'
import CodeBox, { CodeInput } from '../components/CodeBox.tsx'
import CorrectedText from '../components/CorrectedText.tsx'
import DoPanel from '../components/DoPanel.tsx'
import ExplainPanel from '../components/ExplainPanel.tsx'
import HonestyBadge from '../components/HonestyBadge.tsx'
import MicButton from '../components/MicButton.tsx'
import ModeSwitch from '../components/ModeSwitch.tsx'
import StepCard from '../components/StepCard.tsx'
import Transcript from '../components/Transcript.tsx'
import VoiceErrorBanner, { isVoiceBlocked } from '../components/VoiceErrorBanner.tsx'
import { DEMO_SCENARIOS } from '../demo/index.ts'
import { useCoreLoop } from '../features/useCoreLoop.ts'
import type { Phase } from '../features/useCoreLoop.ts'
import type { SessionMode } from '../llm/types.ts'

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
  step: 'Type “next” or “why”…',
  do: 'Type your answer…',
  explain: 'Type your explanation…',
  error: '',
}

function CoreLoopScreen({ mode }: { mode: SessionMode }) {
  const s = useCoreLoop(mode)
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

  return (
    <section className="pb-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/" className="text-sm text-indigo-600 hover:underline">
            ← Home
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            {mode === 'code' ? '💻 Code doubt' : '📘 Subject doubt'}
            <span className="ml-2 align-middle rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
              {isDemo ? 'Demo mode' : s.provider.label}
            </span>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <ModeSwitch value={s.style} onChange={s.setStyle} disabled={work !== null} />
          {phase.kind !== 'ask' && (
            <button
              type="button"
              onClick={s.reset}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              New question
            </button>
          )}
        </div>
      </div>

      <div className="mt-5 space-y-5">
        <VoiceErrorBanner supported={s.recSupported} error={s.recError} permission={s.permission} onDismiss={s.clearRecError} />

        {s.notice && (
          <div role="alert" className="flex items-start justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>{s.notice}</span>
            <button type="button" onClick={s.dismissNotice} className="font-medium hover:underline">
              Dismiss
            </button>
          </div>
        )}

        {s.honesty && <HonestyBadge state={s.honesty} onDismiss={s.dismissHonesty} />}

        {/* Ask */}
        {phase.kind === 'ask' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <h2 className="text-xl font-semibold">What's your doubt?</h2>
            <p className="mt-1 text-slate-600">Tap the mic and ask out loud — English, Hinglish, Kanglish, all fine.</p>
            {isDemo && demoForMode.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Try saying</p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {demoForMode.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => s.startTeach(d.sampleQuestion)}
                      className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-sm text-indigo-800 hover:bg-indigo-100"
                      title="Tap to use this question"
                    >
                      “{d.sampleQuestion}”
                    </button>
                  ))}
                </div>
              </div>
            )}
            {isDemo && honestySamples.length > 0 && (
              <p className="mt-3 text-xs text-slate-500">
                Honesty check: during a lesson, try saying {honestySamples.map((c, i) => (
                  <span key={c}>{i > 0 && ' or '}<span className="font-medium text-slate-700">“{c}”</span></span>
                ))}
              </p>
            )}
            {mode === 'code' && (
              <div className="mt-5 text-left">
                <CodeInput value={s.code} onChange={s.setCode} sample={sampleCode} />
              </div>
            )}
          </div>
        )}

        {/* Your code, once asked */}
        {phase.kind !== 'ask' && mode === 'code' && s.code.trim() && (
          <details className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm">
            <summary className="cursor-pointer font-medium text-slate-600">Your code</summary>
            <div className="mt-2">
              <CodeBox code={s.code} title="Your code" />
            </div>
          </details>
        )}

        {/* Thinking */}
        {phase.kind === 'thinking' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="animate-pulse text-slate-500">{phase.label}</p>
          </div>
        )}

        {/* Teach */}
        {phase.kind === 'step' && step && plan && (
          <StepCard
            step={step}
            index={phase.index}
            total={plan.steps.length}
            simpler={phase.simpler !== null}
            loading={phase.loading}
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
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5">
            <p className="font-medium text-rose-800">{phase.message}</p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={s.retry} className="rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-700">
                Try again
              </button>
              <Link to="/settings" className="rounded-lg border border-rose-200 px-3 py-1.5 text-sm font-medium text-rose-800 hover:bg-rose-100">
                Check Settings
              </Link>
            </div>
          </div>
        )}

        {/* Conversation */}
        {s.chat.length > 0 && (
          <div>
            <h2 className="mb-2 text-sm font-semibold text-slate-500">Conversation</h2>
            <ul className="space-y-2">
              {s.chat.map((e) => (
                <ChatBubble key={e.id} role={e.role} onReplay={e.role === 'soch' ? () => s.replay(e) : undefined}>
                  {e.tokens ? <CorrectedText tokens={e.tokens} /> : e.text}
                </ChatBubble>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Voice bar */}
      <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-slate-200 bg-slate-50/95 px-4 pt-3 pb-4 backdrop-blur">
        <div className="mx-auto max-w-2xl space-y-3">
          <Transcript
            listening={s.listening}
            interim={s.interim}
            pending={s.pending?.result ?? null}
            pendingId={s.pending?.id ?? 0}
            onSend={s.sendPending}
            onDiscard={s.discardPending}
          />
          <div className="flex flex-col items-center gap-1">
            <MicButton state={s.mic.state} onClick={s.mic.onClick} label={s.mic.label} />
            {!showTyping && !done && phase.kind !== 'thinking' && phase.kind !== 'error' && (
              <button type="button" onClick={s.openTyping} className="text-xs text-slate-500 hover:underline">
                Type instead
              </button>
            )}
          </div>
          {showTyping && <TypeBox placeholder={TYPE_PLACEHOLDER[phase.kind]} onSubmit={s.submitText} />}
        </div>
      </div>
    </section>
  )
}

function TypeBox({ placeholder, onSubmit }: { placeholder: string; onSubmit: (text: string) => void }) {
  const [text, setText] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    onSubmit(text)
    setText('')
  }
  return (
    <form onSubmit={submit} className="flex gap-2">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 focus:border-indigo-400 focus:outline-none"
      />
      <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
        Send
      </button>
    </form>
  )
}
