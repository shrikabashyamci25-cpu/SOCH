import { useState } from 'react'
import { Link } from 'react-router-dom'
import DocumentInput from '../components/DocumentInput.tsx'
import MicButton from '../components/MicButton.tsx'
import Transcript from '../components/Transcript.tsx'
import TypeBox from '../components/TypeBox.tsx'
import VivaReadinessMap from '../components/VivaReadinessMap.tsx'
import VoiceErrorBanner, { isVoiceBlocked } from '../components/VoiceErrorBanner.tsx'
import { DEMO_VIVA } from '../demo/index.ts'
import { useViva } from '../features/useViva.ts'

export default function Viva() {
  const v = useViva()
  const [doc, setDoc] = useState('')
  const { phase, plan, results } = v
  const isDemo = v.provider.id === 'demo'
  const blocked = isVoiceBlocked(v.recSupported, v.recError, v.permission)
  const inQuestion = phase.kind === 'question'
  const showTyping = inQuestion && (v.typingOpen || blocked)
  const result = inQuestion ? results[phase.index] : undefined
  const attempt = inQuestion ? (phase.followUp ? result?.followUp : result?.first) : undefined

  return (
    <section className="pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/" className="text-sm text-indigo-600 hover:underline">
            ← Home
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            🎤 Viva practice
            <span className="ml-2 align-middle rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
              {isDemo ? 'Demo mode' : v.provider.label}
            </span>
          </h1>
        </div>
        {phase.kind !== 'input' && (
          <button
            type="button"
            onClick={v.reset}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            New document
          </button>
        )}
      </div>

      <div className="mt-5 space-y-5">
        {inQuestion && (
          <VoiceErrorBanner supported={v.recSupported} error={v.recError} permission={v.permission} onDismiss={v.clearRecError} />
        )}
        {v.notice && (
          <div role="alert" className="flex items-start justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>{v.notice}</span>
            <button type="button" onClick={v.dismissNotice} className="font-medium hover:underline">
              Dismiss
            </button>
          </div>
        )}

        {phase.kind === 'input' && (
          <>
            <p className="text-slate-600">
              Give SOCH your project README or report. It picks the 4–6 parts an examiner will grill you on, asks one spoken
              question each, and shows what you can and can't explain yet.
            </p>
            {isDemo && (
              <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600">
                Demo mode always examines the sample AgriVision project. Add an API key in Settings to be examined on your own
                document.
              </p>
            )}
            <DocumentInput value={doc} onChange={setDoc} sample={DEMO_VIVA.sampleDocument} onStart={() => v.start(doc)} />
          </>
        )}

        {phase.kind === 'extracting' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="animate-pulse text-slate-500">Reading your project and picking what an examiner will ask…</p>
          </div>
        )}

        {plan?.note && phase.kind !== 'input' && (
          <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-600">{plan.note}</p>
        )}

        {inQuestion && plan && (
          <>
            {/* Progress through the parts */}
            <ol className="flex flex-wrap gap-2" aria-label="Viva parts">
              {plan.parts.map((p, i) => {
                const done = results[i] && (i < phase.index || phase.stage === 'feedback' || i !== phase.index)
                return (
                  <li
                    key={p.id}
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      i === phase.index
                        ? 'bg-indigo-600 text-white'
                        : done
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {i + 1}. {p.name}
                  </li>
                )
              })}
            </ol>

            <article className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm" aria-live="polite">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                <span>
                  Question {phase.index + 1} of {plan.parts.length} · {plan.parts[phase.index].name}
                </span>
                {phase.followUp && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Follow-up: why?</span>}
              </div>
              <p className="mt-2 text-xl font-semibold text-slate-900">{v.currentQuestion}</p>

              {phase.stage === 'scoring' && <p className="mt-3 animate-pulse text-slate-500">The examiner is thinking…</p>}

              {phase.stage === 'feedback' && attempt && (
                <div className="mt-4 rounded-xl bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">You said: “{attempt.answer}”</p>
                  <p className="mt-2">
                    <span
                      className={`mr-2 rounded-full px-2 py-0.5 text-sm font-bold text-white ${
                        attempt.score >= 4 ? 'bg-emerald-600' : attempt.score === 3 ? 'bg-amber-500' : 'bg-rose-600'
                      }`}
                    >
                      {attempt.score}/5
                    </span>
                    <span className="text-slate-800">{attempt.feedback}</span>
                  </p>
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={v.repeatQuestion}
                  disabled={phase.stage === 'scoring'}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  🔊 Repeat question
                </button>
                {phase.stage === 'feedback' && (
                  <button
                    type="button"
                    onClick={v.next}
                    className="ml-auto rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
                  >
                    Continue →
                  </button>
                )}
              </div>
            </article>
          </>
        )}

        {phase.kind === 'map' && plan && (
          <VivaReadinessMap project={plan.project} results={results} onPracticeAgain={v.practiceAgain} onNewDocument={v.reset} />
        )}

        {phase.kind === 'error' && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5">
            <p className="font-medium text-rose-800">{phase.message}</p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={v.retry} className="rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-700">
                Try again
              </button>
              <Link to="/settings" className="rounded-lg border border-rose-200 px-3 py-1.5 text-sm font-medium text-rose-800 hover:bg-rose-100">
                Check Settings
              </Link>
            </div>
          </div>
        )}
      </div>

      {inQuestion && (
        <div className="sticky bottom-0 z-10 -mx-4 mt-6 border-t border-slate-200 bg-slate-50/95 px-4 pt-3 pb-4 backdrop-blur">
          <div className="mx-auto max-w-2xl space-y-3">
            <Transcript listening={v.listening} interim={v.interim} pending={null} pendingId={0} onSend={() => {}} onDiscard={() => {}} />
            <div className="flex flex-col items-center gap-1">
              <MicButton state={v.mic.state} onClick={v.mic.onClick} label={v.mic.label} />
              {!showTyping && (
                <button type="button" onClick={v.openTyping} className="text-xs text-slate-500 hover:underline">
                  Type instead
                </button>
              )}
            </div>
            {showTyping && <TypeBox placeholder="Type your answer…" onSubmit={v.submitText} />}
          </div>
        </div>
      )}
    </section>
  )
}
