/**
 * COMMUTE MODE (/commute): audio-only, eyes-free revision for the bus or metro.
 * Takes the Scheduler's next commute session (getNextSession({ type: 'commute' }): due / weakest concepts
 * first), then for each concept: SOCH asks one question out loud → the student answers by voice →
 * SOCH scores it, says the feedback and moves on by itself. Works with the global voice commands
 * (next · repeat · slower / faster · stop) and three big buttons. One huge orb; little to read.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import LiveWaveRing from '../components/LiveWaveRing.tsx'
import NotesToConcepts from '../components/NotesToConcepts.tsx'
import { TaskHeader } from '../components/TaskLayout.tsx'
import TypeBox from '../components/TypeBox.tsx'
import UnderTheHood from '../components/UnderTheHood.tsx'
import { Icon, ThinkingDots, btn } from '../components/ui.tsx'
import { COMMUTE_LINES, commuteQuestion, commuteScore } from '../features/commute.ts'
import type { CommuteQuestion } from '../features/commute.ts'
import { feedbackSpeech, isTooShort } from '../features/explainBack.ts'
import { recordExplainBack } from '../features/mastery.ts'
import { beginRequest, endRequest, logStep } from '../features/pipelineLog.ts'
import { sttEngineName } from '../features/turnTrace.ts'
import type { ReplyLanguage } from '../llm/types.ts'
import { getNextSession } from '../store/repo.ts'
import type { MasteryEntry, PlannedSession } from '../store/repo.ts'
import { getSettings, useSettings } from '../store/settings.ts'
import { detectSpeechLang, detectUserLang, judgeableForLang, recognitionLang, replyLanguage } from '../voice/language.ts'
import { useVoiceCommandEvent } from '../voice/commands.ts'
import StatusPill from '../voice/StatusPill.tsx'
import { VoiceError, getVoiceStatus, listen, setTypedInput, speak, stopAll } from '../voice/voice.ts'
import type { ListenResult } from '../voice/voice.ts'

type Step = 'asking' | 'listening' | 'scoring' | 'feedback'
type Stage =
  | { kind: 'start' }
  | { kind: 'empty' }
  | { kind: 'run'; index: number; step: Step }
  | { kind: 'paused'; index: number; reason: string }
  | { kind: 'done' }

interface ConceptResult {
  score: number | null
  question: string
  answer: string
  feedback: string
}

/** What a concept's loop ended with. */
type Outcome = 'scored' | 'next' | 'stop' | 'silence' | 'no-voice'
/** A button or voice command the loop should act on. */
type Action = 'next' | 'repeat' | 'stop'

const STEP_LABEL: Record<Step, string> = {
  asking: 'SOCH is asking…',
  listening: 'Listening… answer out loud',
  scoring: 'Checking your answer…',
  feedback: 'Feedback',
}

/** Wait for an ongoing voice reply (e.g. the "okay, slower" confirmation) so listening doesn't cut it off. */
async function speechDone(maxMs = 6000) {
  const end = Date.now() + maxMs
  while (getVoiceStatus().speaking && Date.now() < end) await new Promise((r) => window.setTimeout(r, 120))
}

/** Keep the phone screen on while revising (Chrome Android); ignored where unsupported. */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on) return
    let lock: { release(): Promise<void> } | null = null
    let cancelled = false
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } }
    nav.wakeLock
      ?.request('screen')
      .then((l) => {
        if (cancelled) void l.release().catch(() => {})
        else lock = l
      })
      .catch(() => {})
    return () => {
      cancelled = true
      void lock?.release().catch(() => {})
    }
  }, [on])
}

export default function CommuteMode() {
  const settings = useSettings()
  const [plan, setPlan] = useState<PlannedSession | null>(() => getNextSession({ type: 'commute' }))
  const concepts: MasteryEntry[] = useMemo(() => plan?.concepts ?? [], [plan])
  const [stage, setStage] = useState<Stage>(() => (concepts.length ? { kind: 'start' } : { kind: 'empty' }))
  const [results, setResults] = useState<(ConceptResult | undefined)[]>([])
  const [question, setQuestion] = useState('')
  const [interim, setInterim] = useState('')
  const [typed, setTyped] = useState<{ reason: string; resolve: (t: string | null) => void } | null>(null)

  const stageRef = useRef(stage)
  stageRef.current = stage
  const runRef = useRef(0)
  const actionRef = useRef<Action | null>(null)
  const langRef = useRef<ReplyLanguage>('en')
  const questionsRef = useRef(new Map<string, Promise<CommuteQuestion>>())
  const resultsRef = useRef<(ConceptResult | undefined)[]>([])

  const running = stage.kind === 'run'
  useWakeLock(running)

  // Typed input is the last fallback of listen() (no mic, or Sarvam heard it but failed to transcribe).
  useEffect(
    () =>
      setTypedInput(
        ({ reason, signal }) =>
          new Promise<string | null>((resolve) => {
            const done = (t: string | null) => {
              setTyped(null)
              resolve(t)
            }
            signal.addEventListener('abort', () => done(null), { once: true })
            setTyped({ reason, resolve: done })
          }),
      ),
    [],
  )

  // Leaving the screen stops everything.
  useEffect(
    () => () => {
      runRef.current++
      stopAll()
    },
    [],
  )

  // Global voice commands: claim next / repeat / stop while a session runs (the loop reads result.command).
  const claim = () => stageRef.current.kind === 'run'
  useVoiceCommandEvent('next', claim)
  useVoiceCommandEvent('repeat', claim)
  useVoiceCommandEvent('stop', () => {
    if (stageRef.current.kind !== 'run') return false
    actionRef.current = 'stop'
    return true
  })

  const alive = (token: number) => token === runRef.current
  const take = (): Action | null => {
    const a = actionRef.current
    actionRef.current = null
    return a
  }

  const lang = () => langRef.current
  const say = (text: string) => speak(text, { lang: detectSpeechLang(text, lang()) })

  function setResult(i: number, r: ConceptResult) {
    resultsRef.current = [...resultsRef.current]
    resultsRef.current[i] = r
    setResults(resultsRef.current)
  }

  function questionFor(i: number, req: string): Promise<CommuteQuestion> {
    const c = concepts[i]
    let p = questionsRef.current.get(c.id)
    if (!p) {
      p = commuteQuestion(c, lang(), req)
      questionsRef.current.set(c.id, p)
    }
    return p
  }

  /** One concept: ask → listen (commands, silence, too short) → score → feedback. */
  async function conceptLoop(i: number, token: number): Promise<Outcome> {
    const c = concepts[i]
    const req = beginRequest(`Commute · ${c.name}`)
    try {
      setStage({ kind: 'run', index: i, step: 'asking' })
      setQuestion('')
      const q = await questionFor(i, req)
      // Fetch the next question while this one is answered.
      if (i + 1 < concepts.length) void questionFor(i + 1, req).catch(() => {})
      if (!alive(token)) return 'stop'
      setQuestion(q.question)

      let speakQuestion = true
      let carry = ''
      let nudged = false
      for (let turn = 0; turn < 10; turn++) {
        // A button / command pressed while the question was loading or being spoken.
        let act = take()
        if (!alive(token)) return 'stop'
        if (act === 'stop' || act === 'next') return act
        if (act === 'repeat') speakQuestion = true
        if (speakQuestion) {
          setStage({ kind: 'run', index: i, step: 'asking' })
          await say(q.question)
          speakQuestion = false
          act = take()
          if (!alive(token)) return 'stop'
          if (act === 'stop' || act === 'next') return act
          if (act === 'repeat') {
            speakQuestion = true
            continue
          }
        }

        setStage({ kind: 'run', index: i, step: 'listening' })
        setInterim('')
        let r: ListenResult
        try {
          r = await listen({
            lang: recognitionLang(getSettings().language),
            continuous: true,
            silenceMs: 8000,
            maxMs: 60_000,
            onInterim: setInterim,
            typedPrompt: 'Type your answer',
          })
        } catch (e) {
          act = take()
          if (!alive(token)) return 'stop'
          if (act === 'stop' || act === 'next') return act
          if (act === 'repeat') {
            speakQuestion = true
            continue
          }
          if (e instanceof VoiceError && e.kind === 'aborted') return 'stop'
          return 'no-voice'
        } finally {
          setInterim('')
        }
        if (!alive(token)) return 'stop'
        logStep(req, 'stt', 'Transcript', {
          input: '(speech)',
          output: r.transcript || '(silence)',
          provider: sttEngineName(r),
          ms: r.ms,
          status: r.fellBack ? 'fallback' : r.transcript ? 'ok' : 'skipped',
          error: r.error,
        })

        if (r.command) {
          logStep(req, 'command', 'Voice command', { input: r.transcript, output: r.command, provider: 'Global voice commands' })
          take()
          if (r.command === 'global.stop') return 'stop'
          if (r.command === 'global.next') return 'next'
          // repeat / slower / faster / language: let the confirmation finish, then ask again.
          await speechDone()
          speakQuestion = true
          continue
        }
        act = take()
        if (act === 'stop' || act === 'next') return act
        if (act === 'repeat') {
          speakQuestion = true
          continue
        }
        if (!r.transcript.trim()) {
          await say(COMMUTE_LINES.silence)
          return 'silence'
        }

        if (judgeableForLang(r.transcript)) langRef.current = replyLanguage(getSettings().language, detectUserLang(r.transcript))
        const answer = `${carry} ${r.transcript}`.trim()
        if (isTooShort(answer) && !nudged) {
          nudged = true
          carry = answer
          logStep(req, 'score', 'Score', { status: 'skipped', input: answer, output: 'Under 10 words: not scored, asked for more.', provider: 'Explain-back rules' })
          await say(COMMUTE_LINES.more)
          continue
        }

        setStage({ kind: 'run', index: i, step: 'scoring' })
        const s = await commuteScore(c, q, answer, lang(), req)
        if (!alive(token)) return 'stop'
        if (s.offTopic && !nudged) {
          nudged = true
          carry = ''
          await say(s.guidingQuestion || COMMUTE_LINES.more)
          continue
        }
        const scored = { ...s, score: s.offTopic ? 1 : s.score }
        const feedback = feedbackSpeech(scored)
        setResult(i, { score: scored.score, question: q.question, answer, feedback })
        recordExplainBack({ name: c.name, mode: c.mode, keyConcept: scored.keyConcept || c.keyConcept, score: scored.score, at: Date.now() })
        if (actionRef.current === 'stop') return 'scored' // stopped while scoring: keep the score, pause quietly
        setStage({ kind: 'run', index: i, step: 'feedback' })
        await say(feedback)
        // "next" during feedback just moves on (that happens anyway); "stop" pauses before the next concept.
        if (take() === 'stop') actionRef.current = 'stop'
        return 'scored'
      }
      return 'next'
    } finally {
      endRequest(req)
    }
  }

  async function run(from: number, intro: boolean) {
    stopAll()
    const token = ++runRef.current
    actionRef.current = null
    if (intro) {
      setStage({ kind: 'run', index: from, step: 'asking' })
      await say(COMMUTE_LINES.intro(concepts.length, concepts.map((c) => c.name)))
      if (!alive(token)) return
      if (take() === 'stop') return setStage({ kind: 'paused', index: from, reason: COMMUTE_LINES.stopped })
    }
    for (let i = from; i < concepts.length; i++) {
      if (i > from && actionRef.current === 'stop') {
        actionRef.current = null
        return setStage({ kind: 'paused', index: i, reason: COMMUTE_LINES.stopped })
      }
      const out = await conceptLoop(i, token)
      if (!alive(token)) return
      if (out === 'stop') {
        stopAll()
        setStage({ kind: 'paused', index: i, reason: COMMUTE_LINES.stopped })
        return
      }
      if (out === 'silence') return setStage({ kind: 'paused', index: i, reason: COMMUTE_LINES.silence })
      if (out === 'no-voice')
        return setStage({ kind: 'paused', index: i, reason: 'No microphone or speech recognition here. Try Chrome, or allow the mic.' })
      if (out === 'next' && !resultsRef.current[i]) {
        setResult(i, { score: null, question, answer: '', feedback: 'Skipped' })
        await say(COMMUTE_LINES.skipped)
        if (!alive(token)) return
      }
    }
    setStage({ kind: 'done' })
    const scores = resultsRef.current.map((r) => r?.score).filter((n): n is number => typeof n === 'number')
    const avg = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null
    void say(COMMUTE_LINES.done(scores.length, avg))
  }

  function begin() {
    langRef.current = replyLanguage(settings.language, 'en')
    resultsRef.current = []
    setResults([])
    void run(0, true)
  }

  /** Buttons: act now (barge-in) and let the loop pick the action up. */
  function act(a: Action) {
    if (stage.kind !== 'run') return
    actionRef.current = a
    stopAll()
  }

  function newRide() {
    runRef.current++
    stopAll()
    questionsRef.current.clear()
    const next = getNextSession({ type: 'commute' })
    setPlan(next)
    resultsRef.current = []
    setResults([])
    setStage(next?.concepts.length ? { kind: 'start' } : { kind: 'empty' })
  }

  const index = stage.kind === 'run' || stage.kind === 'paused' ? stage.index : -1
  const current = index >= 0 ? concepts[index] : null
  const step = stage.kind === 'run' ? stage.step : null
  const orbIcon = step === 'listening' ? 'mic' : step === 'scoring' ? null : stage.kind === 'run' ? 'graphic_eq' : stage.kind === 'done' ? 'replay' : 'play_arrow'

  function onOrb() {
    if (stage.kind === 'start') return begin()
    if (stage.kind === 'paused') return void run(stage.index, false)
    if (stage.kind === 'done') return newRide()
    if (step === 'asking' || step === 'feedback') {
      // Barge-in: stop talking; the loop goes straight to listening.
      stopAll()
    }
  }

  const orbLabel =
    stage.kind === 'start'
      ? 'Start commute session'
      : stage.kind === 'paused'
        ? 'Resume'
        : stage.kind === 'done'
          ? 'New ride'
          : step === 'asking' || step === 'feedback'
            ? 'Stop speaking and answer'
            : STEP_LABEL[step ?? 'asking']

  return (
    <div className="flex min-h-screen flex-col">
      <TaskHeader title="Commute Mode" subtitle="Audio only · eyes free" actions={<UnderTheHood compact />} />

      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-md flex-1 flex-col items-center gap-6 px-page pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center outline-none"
      >
        <StatusPill />

        {stage.kind === 'empty' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4">
            <Icon name="directions_bus" size={56} className="text-primary" />
            <h2 className="font-display text-headline-md">Nothing to revise yet</h2>
            <p className="text-body-lg text-on-surface-variant">{COMMUTE_LINES.empty}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/session/subject" className={btn.primary}>
                <Icon name="mic" size={18} fill />
                Ask a doubt
              </Link>
              <Link to="/lectures" className={btn.outline}>
                Capture a lecture
              </Link>
            </div>
            <NotesToConcepts onAdded={newRide} className="w-full text-left" />
          </div>
        ) : (
          <>
            {/* Progress: one dot per concept */}
            <ol className="flex items-center gap-2" aria-label="Concepts in this ride">
              {concepts.map((c, i) => {
                const r = results[i]
                const tone =
                  r?.score == null
                    ? i === index
                      ? 'bg-primary'
                      : r
                        ? 'bg-outline'
                        : 'bg-outline-variant'
                    : r.score >= 4
                      ? 'bg-success'
                      : r.score === 3
                        ? 'bg-warning'
                        : 'bg-error'
                return (
                  <li
                    key={c.id}
                    className={`h-2.5 rounded-full transition-all ${tone} ${i === index ? 'w-8' : 'w-2.5'}`}
                    aria-label={`${c.name}: ${r?.score != null ? `${r.score} out of 5` : r ? 'skipped' : i === index ? 'now' : 'to do'}`}
                  />
                )
              })}
            </ol>

            <div className="flex min-h-28 flex-col items-center justify-center gap-2">
              <span className="text-label-lg tracking-widest text-primary uppercase">
                {stage.kind === 'start'
                  ? `${concepts.length} concept${concepts.length === 1 ? '' : 's'} · ~${plan?.minutes ?? 15} min`
                  : stage.kind === 'done'
                    ? 'Ride complete'
                    : `${index + 1} of ${concepts.length}`}
              </span>
              <h2 className="font-display text-display-sm text-balance">
                {stage.kind === 'start' ? 'Ready when you are' : stage.kind === 'done' ? 'Well done!' : current?.name}
              </h2>
              {question && (stage.kind === 'run' || stage.kind === 'paused') && (
                <p className="text-body-lg text-pretty text-on-surface-variant">{question}</p>
              )}
            </div>

            {/* The orb */}
            <div className="relative flex items-center justify-center" style={{ width: 260, height: 260 }}>
              {stage.kind !== 'run' && <span aria-hidden className="soch-orb-halo soch-breathe" style={{ inset: 0 }} />}
              <LiveWaveRing active={step === 'listening'} inner={176} reach={42} />
              <button
                type="button"
                onClick={onOrb}
                disabled={step === 'listening' || step === 'scoring'}
                aria-label={orbLabel}
                className="soch-orb relative z-10 flex items-center justify-center rounded-full focus-visible:outline-offset-8 disabled:cursor-default"
                style={{ width: 176, height: 176 }}
              >
                {orbIcon ? <Icon name={orbIcon} size={72} fill /> : <ThinkingDots className="scale-[2]" />}
              </button>
            </div>
            <p className="min-h-7 text-title-md text-primary" aria-live="polite">
              {stage.kind === 'paused' ? stage.reason : stage.kind === 'run' ? STEP_LABEL[stage.step] : stage.kind === 'start' ? 'Tap to start' : 'Tap for a new ride'}
            </p>
            {interim && <p className="w-full rounded-lg bg-surface-container-low px-4 py-3 text-body-lg dark:bg-surface-container">“{interim}”</p>}
            {stage.kind === 'run' && step === 'feedback' && results[index]?.feedback && (
              <p className="text-body-lg text-pretty">{results[index]?.feedback}</p>
            )}

            {typed && (
              <div className="flex w-full flex-col gap-2">
                <p className="text-body-md text-on-surface-variant">{typed.reason || 'Type your answer'}</p>
                <TypeBox placeholder="Type your answer…" onSubmit={(t) => typed.resolve(t)} />
              </div>
            )}

            {/* Big controls (same as saying next / repeat / stop) */}
            {stage.kind === 'run' && (
              <div className="mt-auto grid w-full grid-cols-3 gap-3">
                <BigButton icon="replay" label="Repeat" onClick={() => act('repeat')} />
                <BigButton icon="skip_next" label="Next" onClick={() => act('next')} />
                <BigButton icon="stop" label="Stop" onClick={() => act('stop')} />
              </div>
            )}
            {stage.kind === 'start' && (
              <ul className="mt-auto flex w-full flex-col gap-2 text-left" aria-label="Today's concepts">
                {concepts.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 rounded-lg bg-surface-container-low px-4 py-3 dark:bg-surface-container">
                    <span className="text-title-md">{c.name}</span>
                    <span className="text-label-sm text-on-surface-variant">{c.mastery === null ? 'new' : `${c.mastery.toFixed(1)}/5`}</span>
                  </li>
                ))}
                <li className="pt-1 text-center text-label-sm text-on-surface-variant">Say “next”, “repeat”, “slower” or “stop” any time.</li>
                <li className="flex justify-center pt-2">
                  <NotesToConcepts compact onAdded={newRide} />
                </li>
              </ul>
            )}
            {stage.kind === 'done' && (
              <ul className="mt-auto flex w-full flex-col gap-2 text-left" aria-label="Scores">
                {concepts.map((c, i) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 rounded-lg bg-surface-container-low px-4 py-3 dark:bg-surface-container">
                    <span className="text-title-md">{c.name}</span>
                    <span className="text-title-md tabular-nums">{results[i]?.score != null ? `${results[i]?.score}/5` : 'skipped'}</span>
                  </li>
                ))}
                <li className="flex justify-center pt-2">
                  <Link to="/mastery" className={btn.outline}>
                    <Icon name="hub" size={18} />
                    See Mastery Map
                  </Link>
                </li>
              </ul>
            )}
          </>
        )}
      </main>
    </div>
  )
}

function BigButton({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border border-outline-variant/60 bg-surface-container-lowest text-title-md active:scale-95 dark:bg-surface-container-low"
    >
      <Icon name={icon} size={30} />
      {label}
    </button>
  )
}
