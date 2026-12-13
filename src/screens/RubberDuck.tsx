/**
 * /rubber-duck — the student explains their code / project / answer OUT LOUD (optional code paste).
 * SOCH listens, then asks 3–5 Socratic questions aimed at gaps in their reasoning ("what if the list
 * is empty?"), never the fix. At the end: a short spoken summary of the gaps found + a 1–5 score.
 * Every turn is logged to the pipeline log ("Under the hood").
 */
import { useEffect, useRef, useState } from 'react'
import ChatBubble from '../components/ChatBubble.tsx'
import CodeBox, { CodeInput } from '../components/CodeBox.tsx'
import CorrectedText from '../components/CorrectedText.tsx'
import HonestyBadge from '../components/HonestyBadge.tsx'
import type { HonestyState } from '../components/HonestyBadge.tsx'
import AttachNotes from '../components/AttachNotes.tsx'
import MicButton from '../components/MicButton.tsx'
import type { MicState } from '../components/MicButton.tsx'
import ScoreRing from '../components/ScoreRing.tsx'
import { TypeInsteadLink } from '../components/TaskLayout.tsx'
import Transcript from '../components/Transcript.tsx'
import TypeBox from '../components/TypeBox.tsx'
import UnderTheHood from '../components/UnderTheHood.tsx'
import { Banner, Icon, LoadingCard, PageHeader, Pill, btn, cardClass } from '../components/ui.tsx'
import VoiceErrorBanner, { isVoiceBlocked } from '../components/VoiceErrorBanner.tsx'
import { detectOpinion, runHonestyCheck, warningSpeech } from '../features/honesty.ts'
import { endRequest, logStep, traceLLM } from '../features/pipelineLog.ts'
import {
  DUCK_LINES,
  DUCK_MAX_QUESTIONS,
  DUCK_MIN_EXPLAIN_WORDS,
  DUCK_MIN_QUESTIONS,
  DUCK_SAMPLE,
  nextDuckQuestion,
  shortConceptName,
  summarizeDuck,
  summarySpeech,
} from '../features/rubberDuck.ts'
import type { DuckContext, DuckSummary, DuckTurn } from '../features/rubberDuck.ts'
import { LISTEN } from '../features/teach.ts'
import { beginTurn, heardFromTyping, heardFromVoice } from '../features/turnTrace.ts'
import { recordExplainBack } from '../features/mastery.ts'
import type { HeardInput } from '../features/turnTrace.ts'
import { useProvider } from '../llm/provider.ts'
import { attachedExcerpts, clearAttachments } from '../store/material.ts'
import type { ReplyLanguage } from '../llm/types.ts'
import { useSettings } from '../store/settings.ts'
import { detectSpeechLang, detectUserLang, judgeableForLang, recognitionLang, replyLanguage } from '../voice/language.ts'
import type { SpeechLang } from '../voice/language.ts'
import { correctTerms } from '../voice/termCorrection.ts'
import type { CorrectedToken, CorrectionResult } from '../voice/termCorrection.ts'
import { countWords, isUnclear, useSpeechRecognition } from '../voice/useSpeechRecognition.ts'
import type { RecognitionResult } from '../voice/useSpeechRecognition.ts'
import { useSpeechSynthesis } from '../voice/useSpeechSynthesis.ts'

type Stage =
  | { kind: 'explain' }
  | { kind: 'thinking'; label: string }
  /** Waiting for the answer to turns[index]. */
  | { kind: 'question'; index: number }
  | { kind: 'summary'; summary: DuckSummary }
  | { kind: 'error'; message: string }

interface ChatEntry {
  id: number
  role: 'you' | 'soch'
  text: string
  tokens?: CorrectedToken[]
  lang?: SpeechLang
}

/** "Just tell me the fix" — the duck doesn't. */
const WANTS_FIX = /\b(tell|give|show)\b.{0,20}\b(fix|answer|solution|code)\b|\bjust fix\b/i

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong.'
}

export default function RubberDuck() {
  const settings = useSettings()
  const provider = useProvider()
  // Like a new lesson: this tool starts with no notes attached.
  useEffect(() => clearAttachments(), [])
  const tts = useSpeechSynthesis(settings.voiceRate)

  const [stage, setStageState] = useState<Stage>({ kind: 'explain' })
  const stageRef = useRef<Stage>(stage)
  const setStage = (s: Stage) => {
    stageRef.current = s
    setStageState(s)
  }
  const [code, setCode] = useState('')
  const codeRef = useRef('')
  codeRef.current = code
  const explanationRef = useRef('')
  const [turns, setTurnsState] = useState<DuckTurn[]>([])
  const turnsRef = useRef<DuckTurn[]>([])
  const setTurns = (t: DuckTurn[]) => {
    turnsRef.current = t
    setTurnsState(t)
  }
  const [chat, setChat] = useState<ChatEntry[]>([])
  const [pending, setPending] = useState<{ id: number; result: CorrectionResult } | null>(null)
  const [typingOpen, setTypingOpen] = useState(false)
  const [honesty, setHonesty] = useState<HonestyState | null>(null)
  const [retry, setRetry] = useState<(() => void) | null>(null)

  const idRef = useRef(0)
  const runRef = useRef(0)
  const failsRef = useRef(0)
  const heardRef = useRef<HeardInput | null>(null)
  const langRef = useRef<ReplyLanguage>('en')
  const reply = (): ReplyLanguage => replyLanguage(settings.language, langRef.current)

  useEffect(
    () => () => {
      runRef.current++
    },
    [],
  )

  const rec = useSpeechRecognition({
    lang: recognitionLang(settings.language),
    onResult: onHeard,
    onSilence: () => void say(DUCK_LINES.silence),
  })

  // ---------------- helpers ----------------
  const isCurrent = (token: number) => token === runRef.current

  function addChat(entry: Omit<ChatEntry, 'id'>) {
    setChat((c) => [...c, { ...entry, id: ++idRef.current }])
  }

  function say(text: string): Promise<boolean> {
    const lang = detectSpeechLang(text, reply())
    addChat({ role: 'soch', text, lang })
    return tts.speak(text, lang)
  }

  function listen() {
    if (rec.supported) rec.start({ ...LISTEN.explain })
  }

  function waitingForStudent(): boolean {
    const k = stageRef.current.kind
    return k === 'explain' || k === 'question'
  }

  function context(): DuckContext {
    const explanation = explanationRef.current
    const code = codeRef.current.trim()
    // Attached notes only help a live AI (Demo questions are scripted).
    const material = provider.id === 'demo' ? '' : attachedExcerpts(`${explanation} ${code}`).excerpts
    return { explanation, code, turns: turnsRef.current, language: reply(), material }
  }

  // ---------------- voice / typed input ----------------
  function onHeard(r: RecognitionResult) {
    if (!waitingForStudent()) return
    heardRef.current = heardFromVoice(r)
    if (isUnclear(r)) return void onUnclear()
    failsRef.current = 0
    setPending({ id: ++idRef.current, result: correctTerms(r.transcript, 'code') })
  }

  async function onUnclear() {
    failsRef.current++
    const token = runRef.current
    if (failsRef.current < 2) {
      const finished = await say(DUCK_LINES.noisy)
      if (finished && isCurrent(token) && waitingForStudent()) listen()
      return
    }
    setTypingOpen(true)
    void say(DUCK_LINES.offerTyping)
  }

  function submitText(raw: string) {
    if (!raw.trim()) return
    heardRef.current = heardFromTyping(raw)
    failsRef.current = 0
    route(correctTerms(raw, 'code'))
  }

  function sendPending(text: string) {
    const p = pending
    setPending(null)
    route(p && text === p.result.text ? p.result : correctTerms(text, 'code'))
  }

  function route(input: CorrectionResult) {
    const text = input.text.trim()
    if (!text) return
    if (judgeableForLang(text)) langRef.current = detectUserLang(text)
    const s = stageRef.current
    addChat({ role: 'you', text, tokens: input.tokens })
    if (s.kind === 'explain') return void onExplanation(input)
    if (s.kind === 'question') return void onAnswer(input, s.index)
  }

  // ---------------- the duck ----------------
  async function onExplanation(input: CorrectionResult) {
    const token = runRef.current
    const joined = explanationRef.current ? `${explanationRef.current} ${input.text}` : input.text
    explanationRef.current = joined
    const req = beginTurn('Rubber duck · explained', heardRef.current, input)
    heardRef.current = null
    if (countWords(joined) < DUCK_MIN_EXPLAIN_WORDS) {
      logStep(req, 'command', 'Too short to question yet', { input: joined, output: DUCK_LINES.more, provider: 'Rubber duck rules', status: 'skipped' })
      endRequest(req)
      const finished = await say(DUCK_LINES.more)
      if (finished && isCurrent(token) && stageRef.current.kind === 'explain') listen()
      return
    }
    await askNext(req, input.text, token, DUCK_LINES.startQuestions)
  }

  async function onAnswer(input: CorrectionResult, index: number) {
    const token = runRef.current
    const req = beginTurn(`Rubber duck · answered Q${index + 1}`, heardRef.current, input)
    heardRef.current = null
    if (WANTS_FIX.test(input.text)) {
      logStep(req, 'command', 'Asked for the fix', { input: input.text, output: 'The duck never gives the fix: question repeated.', provider: 'Rubber duck rules', status: 'skipped' })
      endRequest(req)
      const q = turnsRef.current[index]
      const finished = await say(`${DUCK_LINES.noFix} ${q?.question ?? ''}`.trim())
      if (finished && isCurrent(token) && stageRef.current.kind === 'question') listen()
      return
    }
    setTurns(turnsRef.current.map((t, i) => (i === index ? { ...t, answer: input.text } : t)))
    await askNext(req, input.text, token)
  }

  /** Honesty check on a claim ("my code is correct, no?"), traced; logs "skipped" when there's no claim. */
  async function maybeHonesty(req: string, text: string, token: number): Promise<string | null> {
    if (!detectOpinion(text)) {
      logStep(req, 'honesty', 'Honesty check', { status: 'skipped', input: text, output: 'No opinion or claim in this turn.', provider: 'Opinion detector' })
      return null
    }
    setHonesty({ status: 'checking', claim: text })
    const ctx = `Student is explaining their own work.\n${explanationRef.current}${codeRef.current.trim() ? `\nCode:\n${codeRef.current.trim()}` : ''}`
    try {
      const r = await traceLLM(req, 'honesty', 'Honesty check (asked as-is vs. neutral)', provider, text, () => runHonestyCheck(provider, text, ctx, reply()), (v) =>
        v.disagrees ? `Flagged: ${v.critique}` : 'Both answers agree.',
      )
      if (!isCurrent(token)) return null
      setHonesty({ status: 'done', claim: text, result: r })
      return r.disagrees ? warningSpeech(r.critique) : null
    } catch (e) {
      if (isCurrent(token)) setHonesty({ status: 'error', claim: text, message: errorText(e) })
      return null
    }
  }

  async function askNext(req: string, said: string, token: number, lead?: string) {
    setStage({ kind: 'thinking', label: 'Thinking of a question…' })
    setRetry(null)
    try {
      const asked = turnsRef.current.length
      const [warning, next] = await Promise.all([
        maybeHonesty(req, said, token),
        asked >= DUCK_MAX_QUESTIONS
          ? Promise.resolve(null)
          : traceLLM(req, 'llm', 'AI answer · next Socratic question', provider, said, () => nextDuckQuestion(provider, context()), (r) =>
              `${r.value.question} [gap: ${r.value.gap}]${r.source === 'scripted' ? ' (scripted bank)' : ''}`,
            ),
      ])
      if (!isCurrent(token)) return
      if (!next || (next.value.done && asked >= DUCK_MIN_QUESTIONS)) {
        if (warning) await say(warning)
        return void finish(req, said, token)
      }
      logStep(req, 'score', 'Score', { status: 'skipped', output: `Scored at the end (after ${DUCK_MIN_QUESTIONS}–${DUCK_MAX_QUESTIONS} questions).`, provider: 'Rubber duck rules' })
      endRequest(req)
      setTurns([...turnsRef.current, { question: next.value.question, gap: next.value.gap, answer: '' }])
      setStage({ kind: 'question', index: asked })
      if (warning && !(await say(warning))) return
      if (lead && !(await say(lead))) return
      if (!isCurrent(token)) return
      const finished = await say(next.value.question)
      if (finished && isCurrent(token) && stageRef.current.kind === 'question') listen()
    } catch (e) {
      endRequest(req)
      if (!isCurrent(token)) return
      setRetry(() => () => void askNext(req, said, token, lead))
      setStage({ kind: 'error', message: errorText(e) })
      void say(DUCK_LINES.error)
    }
  }

  async function finish(req: string, said: string, token: number) {
    setStage({ kind: 'thinking', label: 'Summing up the gaps…' })
    setRetry(null)
    try {
      const r = await traceLLM(req, 'score', 'Score · gaps found (1–5)', provider, said, () => summarizeDuck(provider, context()), (v) =>
        `${v.value.score}/5 · ${v.value.summary}${v.source === 'scripted' ? ' (heuristic)' : ''}`,
      )
      endRequest(req)
      if (!isCurrent(token)) return
      setStage({ kind: 'summary', summary: r.value })
      // Mastery Map + Scheduler: each gap the duck probed is a concept. Closed gaps count as understood,
      // open ones as weak, so Commute Mode and the Scheduler bring the open ones back first.
      for (const g of r.value.gaps.slice(0, 5))
        recordExplainBack({
          name: shortConceptName(g.gap),
          mode: 'code',
          score: g.resolved ? Math.max(r.value.score, 4) : Math.min(r.value.score, 2),
          keyConcept: `Rubber duck gap: ${g.gap}`,
        })
      void say(summarySpeech(r.value))
    } catch (e) {
      endRequest(req)
      if (!isCurrent(token)) return
      setRetry(() => () => void finish(req, said, token))
      setStage({ kind: 'error', message: errorText(e) })
      void say(DUCK_LINES.error)
    }
  }

  function reset() {
    runRef.current++
    tts.stop()
    rec.abort()
    explanationRef.current = ''
    failsRef.current = 0
    heardRef.current = null
    setTurns([])
    setChat([])
    setPending(null)
    setHonesty(null)
    setRetry(null)
    setStage({ kind: 'explain' })
  }

  /** Demo helper: drop in the sample code and explanation. */
  function trySample() {
    setCode(DUCK_SAMPLE.code)
    codeRef.current = DUCK_SAMPLE.code
    submitText(DUCK_SAMPLE.explanation)
  }

  // ---------------- mic ----------------
  const busy = stage.kind === 'thinking'
  const ended = stage.kind === 'summary' || stage.kind === 'error'
  function onMicClick() {
    if (tts.speaking) tts.stop() // barge-in
    if (rec.listening) return rec.stop()
    if (busy || ended || !waitingForStudent()) return
    setPending(null)
    listen()
  }

  let micState: MicState = 'idle'
  if (!rec.supported) micState = 'disabled'
  else if (rec.listening) micState = 'listening'
  else if (tts.speaking) micState = 'speaking'
  else if (busy) micState = 'thinking'
  else if (ended) micState = 'disabled'

  let micLabel: string | undefined
  if (micState === 'listening') micLabel = "Listening… tap when you're done"
  else if (micState === 'idle') micLabel = stage.kind === 'explain' ? 'Tap and explain your code out loud' : 'Tap and answer out loud'
  else if (micState === 'disabled' && rec.supported) micLabel = stage.kind === 'summary' ? 'Done! Start over to explain something else' : 'Try again, or start over'

  const blocked = isVoiceBlocked(rec.supported, rec.error, rec.permission)
  const showTyping = (typingOpen || blocked) && !busy && !ended
  const isDemo = provider.id === 'demo'
  const questionIndex = stage.kind === 'question' ? stage.index : -1
  const current = questionIndex >= 0 ? turns[questionIndex] : null

  return (
    <div className="flex flex-col gap-section lg:gap-section-lg">
      <PageHeader
        title="Rubber Duck"
        subtitle="Explain your code or answer out loud. SOCH only asks questions until you find the gaps yourself."
        actions={
          <div className="flex items-center gap-2">
            <UnderTheHood />
            {(chat.length > 0 || stage.kind !== 'explain') && (
              <button type="button" onClick={reset} className={btn.tonal}>
                <Icon name="replay" size={18} />
                Start over
              </button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 items-start gap-section lg:grid-cols-12 lg:gap-section-lg">
        <aside className="flex flex-col gap-4 lg:col-span-5 lg:col-start-8 lg:row-start-1">
          {stage.kind === 'explain' && turns.length === 0 ? (
            <CodeInput value={code} onChange={setCode} sample={isDemo ? DUCK_SAMPLE.code : undefined} />
          ) : (
            code.trim() && <CodeBox code={code} title="Your code" />
          )}
          <AttachNotes
            isDemo={isDemo}
            hint="Upload your lecture notes or assignment PDF. SOCH asks about anything your explanation misses from them, without giving the fix."
          />
          {turns.length > 0 && (
            <div className={`${cardClass} flex flex-col gap-2 p-card`}>
              <span className="text-label-sm text-on-surface-variant">Gaps probed</span>
              <ul className="flex flex-wrap gap-2">
                {turns.map((t, i) => (
                  <li key={i}>
                    <Pill tone={i === questionIndex ? 'primary' : 'neutral'}>
                      Q{i + 1} · {t.gap}
                    </Pill>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>

        <section className="flex flex-col gap-4 lg:col-span-7 lg:col-start-1 lg:row-start-1">
          <VoiceErrorBanner supported={rec.supported} error={rec.error} permission={rec.permission} onDismiss={rec.clearError} />

          {stage.kind === 'explain' && (
            <article className={`${cardClass} flex flex-col gap-3 p-5`}>
              <span className="text-label-sm text-primary">SOCH · Rubber duck</span>
              <h2 className="font-display text-headline-md">Explain it to me, out loud</h2>
              <p className="text-body-md text-on-surface-variant">
                Walk through your code, project or answer step by step: what it does and why. I'll ask {DUCK_MIN_QUESTIONS}–{DUCK_MAX_QUESTIONS} questions.
                I won't give you the fix.
              </p>
              {isDemo && chat.length === 0 && (
                <button type="button" onClick={trySample} className={`${btn.outline} self-start`}>
                  <Icon name="play_arrow" size={18} />
                  Try the sample (find duplicates)
                </button>
              )}
            </article>
          )}

          {stage.kind === 'thinking' && <LoadingCard label={stage.label} lines={2} />}

          {current && (
            <article className={`${cardClass} flex flex-col gap-2 p-5`} aria-live="polite">
              <span className="text-label-sm text-primary">
                Question {questionIndex + 1} · up to {DUCK_MAX_QUESTIONS}
              </span>
              <p className="font-display text-headline-md text-pretty">{current.question}</p>
              <p className="text-body-md text-on-surface-variant">Answer out loud. Think it through: there's no hint coming.</p>
            </article>
          )}

          {stage.kind === 'summary' && <SummaryCard summary={stage.summary} onAgain={reset} />}

          {stage.kind === 'error' && (
            <Banner
              tone="error"
              icon="error"
              title={stage.message}
              action={
                retry && (
                  <button type="button" onClick={retry} className="min-h-11 shrink-0 rounded-full bg-error px-4 text-label-sm text-on-error">
                    Try again
                  </button>
                )
              }
            />
          )}

          {honesty && <HonestyBadge state={honesty} onDismiss={() => setHonesty(null)} />}

          <div className={`${cardClass} flex flex-col items-center gap-2 p-card`}>
            <Transcript
              listening={rec.listening}
              interim={rec.interim}
              pending={pending?.result ?? null}
              pendingId={pending?.id ?? 0}
              onSend={sendPending}
              onDiscard={() => setPending(null)}
            />
            <MicButton state={micState} onClick={onMicClick} label={micLabel} />
            {!showTyping && !busy && !ended && <TypeInsteadLink onClick={() => setTypingOpen(true)} />}
            {showTyping && <TypeBox placeholder={stage.kind === 'explain' ? 'Type your explanation…' : 'Type your answer…'} onSubmit={submitText} />}
          </div>

          {chat.length > 0 && (
            <ul className="flex flex-col gap-4" aria-label="Conversation">
              {chat.map((e) => (
                <ChatBubble key={e.id} role={e.role} onReplay={e.role === 'soch' ? () => void tts.speak(e.text, e.lang ?? 'en-IN', { interrupt: true }) : undefined}>
                  {e.tokens ? <CorrectedText tokens={e.tokens} /> : e.text}
                </ChatBubble>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

function SummaryCard({ summary, onAgain }: { summary: DuckSummary; onAgain: () => void }) {
  return (
    <article className={`${cardClass} flex flex-col gap-4 p-5`}>
      <div className="flex flex-wrap items-center gap-5">
        <ScoreRing score={summary.score} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-label-sm text-primary">Reasoning score</span>
          <p className="text-body-lg text-pretty">{summary.summary}</p>
        </div>
      </div>
      {summary.gaps.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Gaps found">
          {summary.gaps.map((g, i) => (
            <li key={i} className="flex items-center gap-2 text-body-md">
              <Icon name={g.resolved ? 'check_circle' : 'warning'} size={18} className={g.resolved ? 'text-success' : 'text-warning'} />
              <span className="min-w-0 flex-1">{g.gap}</span>
              <Pill tone={g.resolved ? 'success' : 'warning'}>{g.resolved ? 'You reasoned it out' : 'Still open'}</Pill>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={onAgain} className={`${btn.primary} self-start`}>
        <Icon name="mic" size={18} />
        Explain something else
      </button>
    </article>
  )
}
