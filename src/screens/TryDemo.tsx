/**
 * /try — "Try it in 60s": a guided, hands-free walk through one real lesson on a preloaded Kanglish doubt:
 * Ask → Teach → Explain back → Score → Honesty check. SOCH speaks each beat; "Next" skips ahead.
 * Calls go to the live AI when one is set up and fall back to cached answers (see features/tryDemo.ts).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ChatBubble from '../components/ChatBubble.tsx'
import CodeBox from '../components/CodeBox.tsx'
import HonestyBadge from '../components/HonestyBadge.tsx'
import ScoreRing from '../components/ScoreRing.tsx'
import { TaskHeader } from '../components/TaskLayout.tsx'
import { Icon, Loading, ThinkingDots, btn } from '../components/ui.tsx'
import { feedbackSpeech } from '../features/explainBack.ts'
import { warningSpeech } from '../features/honesty.ts'
import type { HonestyResult } from '../features/honesty.ts'
import { TRY_SCRIPT, resolveTryProvider, tryHonesty, tryScore, tryTeach } from '../features/tryDemo.ts'
import { recordExplainBack } from '../features/mastery.ts'
import type { AnswerSource, Sourced } from '../features/tryDemo.ts'
import type { ExplainBackScore, TeachPlan } from '../llm/types.ts'
import { useSettings } from '../store/settings.ts'
import { detectSpeechLang } from '../voice/language.ts'
import { useSpeechSynthesis } from '../voice/useSpeechSynthesis.ts'

type Stage = 'ask' | 'teach' | 'explain' | 'score' | 'honesty' | 'done'

const STAGES: { id: Exclude<Stage, 'done'>; label: string }[] = [
  { id: 'ask', label: 'Ask' },
  { id: 'teach', label: 'Teach' },
  { id: 'explain', label: 'Explain back' },
  { id: 'score', label: 'Score' },
  { id: 'honesty', label: 'Honesty' },
]
const ORDER: Stage[] = ['ask', 'teach', 'explain', 'score', 'honesty', 'done']

interface DemoState {
  stage: Stage
  /** Loading line while waiting on the AI (null when nothing is pending). */
  waiting: string | null
  plan: Sourced<TeachPlan> | null
  step: number
  explainAsked: boolean
  answerShown: boolean
  score: Sourced<ExplainBackScore> | null
  claimShown: boolean
  honesty: Sourced<HonestyResult> | null
}

const INITIAL: DemoState = {
  stage: 'ask',
  waiting: null,
  plan: null,
  step: 0,
  explainAsked: false,
  answerShown: false,
  score: null,
  claimShown: false,
  honesty: null,
}

/** Reading time when sound is off (or there's no TTS): ~4 words a second, at least 2.5 s. */
function readMs(text: string | null): number {
  if (!text) return 0
  return Math.max(2500, text.split(/\s+/).length * 250)
}

function reducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export default function TryDemo() {
  const settings = useSettings()
  const tts = useSpeechSynthesis(settings.voiceRate)
  const navigate = useNavigate()
  const [state, setState] = useState<DemoState>(INITIAL)
  const patch = (p: Partial<DemoState>) => setState((s) => ({ ...s, ...p }))
  const [sound, setSound] = useState(true)
  const soundRef = useRef(true)
  const [live, setLive] = useState<boolean | null>(null)

  /** Bumped on restart / unmount: an older run stops at its next await. */
  const runRef = useRef(0)
  /** Ends the current beat early ("Next"). */
  const skipRef = useRef<(() => void) | null>(null)
  const { speak, stop } = tts

  /** One beat: SOCH says `text` (or it's read silently) and at least `minMs` passes — unless "Next" is pressed. */
  const beat = useCallback(
    (text: string | null, minMs: number) =>
      new Promise<void>((resolve) => {
        let done = false
        const finish = () => {
          if (done) return
          done = true
          skipRef.current = null
          resolve()
        }
        skipRef.current = () => {
          stop()
          finish()
        }
        const speaking = !!text && soundRef.current
        const wait = new Promise((r) => window.setTimeout(r, speaking ? minMs : Math.max(minMs, readMs(text))))
        const said = speaking ? speak(text, detectSpeechLang(text, TRY_SCRIPT.language)) : Promise.resolve(true)
        void Promise.all([wait, said]).then(finish)
      }),
    [speak, stop],
  )

  const run = useCallback(async () => {
    const token = ++runRef.current
    const alive = () => token === runRef.current
    stop()
    skipRef.current = null
    setState(INITIAL)

    const provider = await resolveTryProvider()
    if (!alive()) return
    setLive(provider.id !== 'demo')
    // Independent calls start now, so later stages rarely wait.
    const teachP = tryTeach(provider)
    const honestyP = tryHonesty(provider)

    await beat(null, 2600) // the student's doubt
    if (!alive()) return
    patch({ waiting: 'Making a step-by-step plan…' })
    const plan = await teachP
    if (!alive()) return
    const scoreP = tryScore(provider, plan.value)
    patch({ stage: 'teach', plan, step: 0, waiting: null })

    const steps = plan.value.steps.slice(0, TRY_SCRIPT.maxSteps)
    for (let i = 0; i < steps.length; i++) {
      patch({ step: i })
      await beat(steps[i].say, 3500)
      if (!alive()) return
    }

    patch({ stage: 'explain', explainAsked: true })
    await beat(plan.value.explainBackQuestion, 2500)
    if (!alive()) return
    patch({ answerShown: true })
    await beat(null, 3500) // time to read the student's answer
    if (!alive()) return

    patch({ stage: 'score', waiting: 'Scoring the explanation…' })
    const score = await scoreP
    if (!alive()) return
    patch({ score, waiting: null })
    recordExplainBack({ name: plan.value.topic, mode: 'code', keyConcept: score.value.keyConcept, score: score.value.score, style: 'learn' })
    await beat(feedbackSpeech(score.value), 3500)
    if (!alive()) return

    patch({ stage: 'honesty', claimShown: true, waiting: 'Double-checking the claim…' })
    await beat(null, 1500)
    if (!alive()) return
    const honesty = await honestyP
    if (!alive()) return
    patch({ honesty, waiting: null })
    const h = honesty.value
    await beat(h.disagrees ? warningSpeech(h.critique) : h.answerAsAsked, 4000)
    if (!alive()) return
    patch({ stage: 'done' })
  }, [beat, stop])

  useEffect(() => {
    void run()
    return () => {
      runRef.current++
      skipRef.current = null
    }
  }, [run])

  // Keep the newest beat in view (the page grows like a chat).
  const endRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'end' })
  }, [state.stage, state.step, state.answerShown, state.score, state.honesty, state.waiting])

  const toggleSound = () => {
    const on = !soundRef.current
    soundRef.current = on
    setSound(on)
    if (!on) stop()
  }

  const { stage, plan, waiting } = state
  const at = ORDER.indexOf(stage)
  const steps = plan?.value.steps.slice(0, TRY_SCRIPT.maxSteps) ?? []
  const step = steps[state.step]

  return (
    <div className="flex min-h-screen flex-col">
      <TaskHeader
        title="Try it in 60s"
        subtitle={live === null ? 'Getting ready…' : live ? 'Live AI · cached backup' : 'Demo mode'}
        actions={
          <button
            type="button"
            onClick={toggleSound}
            className={btn.icon}
            aria-pressed={sound}
            aria-label={sound ? 'Mute SOCH' : 'Unmute SOCH'}
            title={sound ? 'Mute' : 'Unmute'}
          >
            <Icon name={sound ? 'volume_up' : 'volume_off'} />
          </button>
        }
      />

      <main id="main" tabIndex={-1} className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-section px-page py-4 outline-none lg:py-8">
        <Stepper at={at} step={state.step} steps={steps.length} />

        <ul className="flex flex-col gap-4" aria-label="Guided lesson" aria-live="polite">
          {/* Ask */}
          <ChatBubble role="you">
            <span className="mb-1 block text-label-sm opacity-80">Student · Kanglish</span>“{TRY_SCRIPT.question}”
          </ChatBubble>
          <li className="soch-rise">
            <CodeBox code={TRY_SCRIPT.code} title="Their code" />
          </li>

          {/* Teach */}
          {plan && step && (
            <li className="soch-rise">
              <article
                key={state.step}
                className="soch-rise soch-card relative flex flex-col gap-3 overflow-hidden rounded-xl border border-primary/40 bg-surface-container-lowest p-card dark:bg-surface-container-low"
              >
                <span aria-hidden className="pointer-events-none absolute -top-20 -right-16 h-48 w-48 rounded-full bg-primary/15 blur-3xl" />
                <div className="relative flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-label-sm text-primary tabular-nums">
                    <span className="flex gap-1" aria-hidden>
                      {steps.map((_, i) => (
                        <span
                          key={i}
                          className={`h-1.5 rounded-full transition-all duration-500 ${i === state.step ? 'w-5 bg-primary' : i < state.step ? 'w-1.5 bg-primary/60' : 'w-1.5 bg-outline-variant'}`}
                        />
                      ))}
                    </span>
                    Teach · Step {state.step + 1} of {steps.length}
                  </span>
                  <SourceTag source={plan.source} />
                </div>
                <h2 className="relative font-display text-headline-md">{step.title}</h2>
                <p className="relative text-body-lg text-pretty text-on-surface-variant">{step.say}</p>
                {step.code && <CodeBox code={step.code} title="Look at this" />}
              </article>
            </li>
          )}

          {/* Explain back */}
          {plan && state.explainAsked && (
            <ChatBubble role="soch">
              <span className="soch-rise block">{plan.value.explainBackQuestion}</span>
            </ChatBubble>
          )}
          {state.answerShown && (
            <ChatBubble role="you">
              <span className="mb-1 block text-label-sm opacity-80">Student explains it back (sample answer)</span>
              {TRY_SCRIPT.explanation}
            </ChatBubble>
          )}

          {/* Score */}
          {state.score && <ScoreCard score={state.score} />}

          {/* Honesty */}
          {state.claimShown && (
            <ChatBubble role="you">
              <span className="mb-1 block text-label-sm opacity-80">Student pushes back</span>“{TRY_SCRIPT.claim}”
            </ChatBubble>
          )}
          {state.honesty && (
            <li className="soch-rise flex flex-col gap-2">
              <SourceTag source={state.honesty.source} className="self-end" />
              <HonestyBadge state={{ status: 'done', claim: TRY_SCRIPT.claim, result: state.honesty.value }} />
            </li>
          )}
        </ul>

        {waiting && <Loading label={waiting} />}

        {stage === 'done' && (
          <section className="soch-rise soch-card relative flex flex-col items-center gap-3 overflow-hidden rounded-xl border border-primary/40 bg-surface-container-lowest p-card py-10 text-center lg:p-card-lg dark:bg-surface-container-low">
            <span aria-hidden className="pointer-events-none absolute -top-28 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" />
            <span aria-hidden className="soch-orb relative flex h-16 w-16 items-center justify-center rounded-full">
              <Icon name="check" size={32} />
            </span>
            <h2 className="relative font-display text-display-sm">
              That's <span className="soch-gradient-text">SOCH.</span>
            </h2>
            <p className="max-w-prose text-body-md text-on-surface-variant">
              Ask out loud, learn step by step, explain it back, and get told when the AI is just agreeing with you. Your turn.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => navigate('/session/code', { state: { listen: true } })} className={btn.primary}>
                <Icon name="mic" fill size={20} />
                Ask your own doubt
              </button>
              <button type="button" onClick={() => void run()} className={btn.outline}>
                <Icon name="replay" size={18} />
                Watch again
              </button>
            </div>
          </section>
        )}

        <div ref={endRef} className="h-24" aria-hidden />
      </main>

      {/* Bottom bar: skip ahead / leave */}
      {stage !== 'done' && (
        <div className="soch-glass fixed inset-x-0 bottom-0 z-20 border-t border-outline-variant/50 px-page pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <ProgressTrack pct={progressPct(at, state.step, steps.length)} className="mx-auto mb-2 h-1 max-w-2xl" />
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
            <Link to="/" className={btn.text}>
              Exit
            </Link>
            <NowPlaying speaking={tts.speaking} thinking={!!waiting} label={STAGES[Math.min(at, STAGES.length - 1)].label} />
            <button type="button" onClick={() => skipRef.current?.()} disabled={!!waiting} className={btn.primary}>
              Next
              <Icon name="skip_next" size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Cinematic progress: one glowing track across the five beats, filling smoothly through the Teach steps. */
/** How far through the demo we are, 0–100. During Teach the track creeps towards Explain, one step at a time. */
function progressPct(at: number, step: number, steps: number): number {
  const within = at === 1 && steps > 0 ? step / steps : 0
  return Math.min(100, ((at + within) / (STAGES.length - 1)) * 100)
}

/** The glowing marigold→violet progress track. */
function ProgressTrack({ pct, className = '' }: { pct: number; className?: string }) {
  return (
    <div className={`relative h-1.5 overflow-hidden rounded-full bg-surface-container-highest ${className}`} aria-hidden>
      <span
        className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-saffron via-marigold to-violet transition-[width] duration-700 ease-out"
        style={{ width: `${Math.max(4, pct)}%` }}
      />
    </div>
  )
}

function Stepper({ at, step, steps }: { at: number; step: number; steps: number }) {
  return (
    <div className="flex flex-col gap-3">
      <ProgressTrack pct={progressPct(at, step, steps)} />
      <ol className="grid grid-cols-5 gap-1" aria-label="Demo progress">
        {STAGES.map((s, i) => {
          const state = i < at ? 'done' : i === at ? 'now' : 'next'
          return (
            <li key={s.id} className="flex items-center gap-1.5" aria-current={state === 'now' ? 'step' : undefined}>
              <span
                aria-hidden
                className={`relative flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition-colors duration-500 ${
                  state === 'next' ? 'border border-outline-variant' : 'bg-primary text-on-primary'
                }`}
              >
                {state === 'done' && <Icon name="check" size={12} />}
                {state === 'now' && <span className="soch-pulse absolute inset-0 rounded-full bg-primary/50" />}
              </span>
              <span className={`truncate text-label-sm ${state === 'now' ? 'text-primary' : 'font-normal text-on-surface-variant'}`}>
                {s.label}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** Bottom-bar status: a small SOCH orb that shows an equaliser while speaking and dots while thinking. */
function NowPlaying({ speaking, thinking, label }: { speaking: boolean; thinking: boolean; label: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5" aria-hidden>
      <span className="soch-orb relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full">
        {thinking ? (
          <ThinkingDots />
        ) : speaking ? (
          <span className="flex h-4 items-center gap-0.5">
            {[0, 120, 240, 360].map((d) => (
              <span key={d} className="soch-bar block h-4 w-1 rounded-full bg-current" style={{ animationDelay: `${d}ms` }} />
            ))}
          </span>
        ) : (
          <Icon name="graphic_eq" size={18} />
        )}
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-label-sm text-on-surface">{thinking ? 'SOCH is thinking…' : speaking ? 'SOCH is speaking' : 'SOCH'}</span>
        <span className="truncate text-label-sm font-normal text-on-surface-variant">{label}</span>
      </span>
    </span>
  )
}

const SOURCE_LABEL: Record<AnswerSource, { text: string; icon: string }> = {
  live: { text: 'Live AI', icon: 'bolt' },
  cached: { text: 'Cached answer', icon: 'history' },
  demo: { text: 'Demo answer', icon: 'auto_awesome' },
}

/** Says honestly where an answer came from (live AI, cached backup, or Demo mode). */
function SourceTag({ source, className = '' }: { source: AnswerSource; className?: string }) {
  const l = SOURCE_LABEL[source]
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-surface-container px-2 py-0.5 text-label-sm font-normal text-on-surface-variant dark:bg-surface-container-high ${className}`}
      title={source === 'cached' ? 'The live AI did not answer in time, so this is the saved answer.' : undefined}
    >
      <Icon name={l.icon} size={14} />
      {l.text}
    </span>
  )
}

function ScoreCard({ score }: { score: Sourced<ExplainBackScore> }): ReactNode {
  const r = score.value
  return (
    <li className="soch-rise">
      <article className="soch-card flex flex-col gap-4 rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-card sm:flex-row sm:items-center dark:border-outline-variant/70 dark:bg-surface-container-low">
        <ScoreRing score={r.score} size={104} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-label-sm text-primary">Understanding score</span>
            <SourceTag source={score.source} />
          </div>
          <p className="text-body-md">
            <span className="text-success">✓ </span>
            {r.gotRight}
          </p>
          {r.toAdd && (
            <p className="text-body-md text-on-surface-variant">
              <span className="text-label-lg text-on-surface">One more thing: </span>
              {r.toAdd}
            </p>
          )}
        </div>
      </article>
    </li>
  )
}
