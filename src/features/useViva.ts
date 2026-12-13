/**
 * Viva mode: document → 4–6 key parts → one spoken examiner question per part → score each →
 * one "why?" follow-up when the score is 3 → Viva readiness map.
 */
import { useEffect, useRef, useState } from 'react'
import type { MicState } from '../components/MicButton.tsx'
import { useProvider } from '../llm/provider.ts'
import type { VivaPlan } from '../llm/types.ts'
import { useSettings } from '../store/settings.ts'
import { detectSpeechLang, detectUserLang, judgeableForLang, recognitionLang, replyLanguage } from '../voice/language.ts'
import { canTranscribe, exactTranscript } from '../voice/exactTranscript.ts'
import type { ReplyLanguage } from '../llm/types.ts'
import { isUnclear, useSpeechRecognition } from '../voice/useSpeechRecognition.ts'
import type { RecognitionResult } from '../voice/useSpeechRecognition.ts'
import { useSpeechSynthesis } from '../voice/useSpeechSynthesis.ts'
import { LINES, LISTEN, detectYesNo } from './teach.ts'
import { summarySpeech } from './viva.ts'
import type { Attempt, PartResult } from './viva.ts'

export type QuestionStage = 'asking' | 'answering' | 'scoring' | 'feedback'

export type VivaPhase =
  | { kind: 'input' }
  | { kind: 'extracting' }
  | { kind: 'question'; index: number; followUp: boolean; stage: QuestionStage }
  | { kind: 'map' }
  | { kind: 'error'; message: string }

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong.'
}

export function useViva() {
  const settings = useSettings()
  const provider = useProvider()
  const tts = useSpeechSynthesis(settings.voiceRate)

  const [phase, setPhaseState] = useState<VivaPhase>({ kind: 'input' })
  const phaseRef = useRef<VivaPhase>(phase)
  const setPhase = (p: VivaPhase) => {
    phaseRef.current = p
    setPhaseState(p)
  }
  const currentPhase = (): VivaPhase => phaseRef.current

  const [plan, setPlanState] = useState<VivaPlan | null>(null)
  const planRef = useRef<VivaPlan | null>(null)
  const setPlan = (p: VivaPlan | null) => {
    planRef.current = p
    setPlanState(p)
  }
  /** Results by part index. */
  const [results, setResultsState] = useState<PartResult[]>([])
  const resultsRef = useRef<PartResult[]>([])
  const setResults = (r: PartResult[]) => {
    resultsRef.current = r
    setResultsState(r)
  }
  /** Follow-up question waiting to be asked for the current part. */
  const followUpRef = useRef<string>('')
  const [notice, setNotice] = useState<string | null>(null)
  const [typingOpen, setTypingOpen] = useState(false)
  const retryRef = useRef<(() => void) | null>(null)
  /** Unclear voice answers in a row; after 2 we offer typing. */
  const failsRef = useRef(0)
  /** Best answer heard during the current unclear streak, and the open "Did you mean …?". */
  const bestHeardRef = useRef('')
  const [guess, setGuessState] = useState<string | null>(null)
  const guessRef = useRef<string | null>(null)
  function setGuess(g: string | null) {
    guessRef.current = g
    setGuessState(g)
  }
  function clearStreak() {
    failsRef.current = 0
    bestHeardRef.current = ''
  }
  const runRef = useRef(0)

  useEffect(
    () => () => {
      runRef.current++
    },
    [],
  )

  const rec = useSpeechRecognition({
    lang: recognitionLang(settings.language),
    onResult: onHeard,
    onSilence: () => void speak(LINES.silence),
  })

  /** Language of the student's answers (Auto); the examiner starts in English. */
  const langRef = useRef<ReplyLanguage>('en')
  /** Language Gemini reported for the last voice answer (trusted over the keyword heuristic). */
  const heardLangRef = useRef<ReplyLanguage | null>(null)
  const reply = (): ReplyLanguage => replyLanguage(settings.language, langRef.current)
  const [transcribing, setTranscribing] = useState(false)

  /** Voice answer → (Gemini exact transcript when available, ≤ 6 s) → normal handling. */
  function onHeard(r: RecognitionResult) {
    const p = currentPhase()
    const answering = p.kind === 'question' && p.stage === 'answering'
    if (!r.audio || guessRef.current || !answering || !canTranscribe(provider)) return handleVoice(r)
    const token = runRef.current
    setTranscribing(true)
    void exactTranscript(provider, r).then((final) => {
      setTranscribing(false)
      if (!isCurrent(token)) return
      heardLangRef.current = final.lang ?? null
      handleVoice(final)
    })
  }

  const isCurrent = (token: number) => token === runRef.current

  function speak(text: string): Promise<boolean> {
    return tts.speak(text, detectSpeechLang(text, reply()))
  }

  function interrupt() {
    tts.stop()
    rec.abort()
  }

  /** The question text for the current part (main question or follow-up). */
  function questionFor(index: number, followUp: boolean): string {
    return followUp ? followUpRef.current : (planRef.current?.parts[index]?.question ?? '')
  }

  // ---------------- flow ----------------
  async function start(document: string) {
    runRef.current++
    const token = runRef.current
    interrupt()
    setNotice(null)
    setResults([])
    retryRef.current = () => void start(document)
    setPhase({ kind: 'extracting' })
    try {
      const p = await provider.vivaExtract({ document, language: reply() })
      if (!isCurrent(token)) return
      setPlan(p)
      const names = p.parts.map((x) => x.name).join(', ')
      setPhase({ kind: 'question', index: 0, followUp: false, stage: 'asking' })
      const finished = await speak(
        `${p.project}. I'll ask you ${p.parts.length} questions, one at a time, about: ${names}. Answer out loud, like in your real viva.`,
      )
      if (finished && isCurrent(token)) await ask(0, false)
    } catch (e) {
      if (isCurrent(token)) setPhase({ kind: 'error', message: errorText(e) })
    }
  }

  async function ask(index: number, followUp: boolean) {
    const token = runRef.current
    interrupt()
    clearStreak()
    setGuess(null)
    setPhase({ kind: 'question', index, followUp, stage: 'asking' })
    const q = questionFor(index, followUp)
    const finished = await speak(followUp ? `Follow-up question. ${q}` : `Question ${index + 1}. ${q}`)
    if (!isCurrent(token)) return
    setPhase({ kind: 'question', index, followUp, stage: 'answering' })
    if (finished) listen()
  }

  function listen() {
    if (!rec.supported) return
    // Answers: continuous, up to 60 s, recorded for an exact Gemini transcript when available.
    rec.start(guessRef.current ? LISTEN.confirm : { ...LISTEN.explain, record: canTranscribe(provider) })
  }

  /** Yes / No to "Did you mean …?" (voice or buttons). */
  function answerGuess(yes: boolean) {
    const g = guessRef.current
    if (!g) return
    interrupt()
    setGuess(null)
    clearStreak()
    if (yes) return void submitAnswer(g)
    const token = runRef.current
    void speak(LINES.confirmNo.replace('say it', 'answer')).then((finished) => {
      if (finished && isCurrent(token)) listen()
    })
  }

  async function submitAnswer(raw: string) {
    const p = currentPhase()
    const currentPlan = planRef.current
    const answer = raw.trim()
    if (p.kind !== 'question' || p.stage !== 'answering' || !currentPlan || !answer) return
    const token = runRef.current
    const part = currentPlan.parts[p.index]
    const question = questionFor(p.index, p.followUp)
    const previous = resultsRef.current[p.index]
    setPhase({ ...p, stage: 'scoring' })
    setNotice(null)
    const heard = heardLangRef.current
    heardLangRef.current = null
    if (heard) langRef.current = heard
    else if (judgeableForLang(answer)) langRef.current = detectUserLang(answer)
    try {
      const s = await provider.vivaScore({
        project: currentPlan.project,
        part,
        question,
        answer,
        isFollowUp: p.followUp,
        previousAnswer: p.followUp ? previous?.first.answer : undefined,
        language: reply(),
      })
      if (!isCurrent(token)) return
      const attempt: Attempt = { question, answer, score: s.score, feedback: s.feedback }
      const next = [...resultsRef.current]
      next[p.index] = p.followUp && previous
        ? { ...previous, followUp: attempt, revise: s.revise || previous.revise }
        : { part, first: attempt, revise: s.revise }
      setResults(next)
      setPhase({ ...p, stage: 'feedback' })

      // Exactly one "why?" follow-up, only when the first answer scored 3.
      const wantsFollowUp = !p.followUp && s.score === 3 && s.followUp.trim() !== ''
      followUpRef.current = wantsFollowUp ? s.followUp : ''
      const finished = await speak(`${s.score} out of 5. ${s.feedback}`)
      if (finished && isCurrent(token)) await advance()
    } catch (e) {
      if (!isCurrent(token)) return
      setPhase({ ...p, stage: 'answering' })
      setNotice(`Couldn't score that answer: ${errorText(e)} Tap the mic to answer again.`)
    }
  }

  /** After feedback: follow-up, next part, or the readiness map. */
  async function advance() {
    const p = currentPhase()
    const currentPlan = planRef.current
    if (p.kind !== 'question' || !currentPlan) return
    if (!p.followUp && followUpRef.current) return ask(p.index, true)
    if (p.index + 1 < currentPlan.parts.length) return ask(p.index + 1, false)
    return finish()
  }

  async function finish() {
    interrupt()
    setPhase({ kind: 'map' })
    await speak(summarySpeech(resultsRef.current))
  }

  function repeatQuestion() {
    const p = currentPhase()
    if (p.kind !== 'question' || p.stage === 'scoring') return
    tts.stop() // the student asked: replace whatever is playing
    void ask(p.index, p.followUp)
  }

  function handleVoice(r: RecognitionResult) {
    const p = currentPhase()
    if (p.kind !== 'question' || p.stage !== 'answering') return
    const token = runRef.current
    if (guessRef.current) {
      const yn = detectYesNo(r.transcript)
      if (yn) return answerGuess(yn === 'yes')
      void speak(LINES.confirmHelp).then((finished) => {
        if (finished && isCurrent(token) && guessRef.current) listen()
      })
      return
    }
    if (isUnclear(r)) {
      failsRef.current++
      if (r.transcript.length > bestHeardRef.current.length) bestHeardRef.current = r.transcript
      if (failsRef.current >= 2) {
        // Second unclear answer in a row: offer typing and confirm the best guess.
        setTypingOpen(true)
        const best = bestHeardRef.current.trim()
        if (!best) return void speak(LINES.offerTyping)
        setGuess(best)
        void speak(LINES.didYouMean(best)).then((finished) => {
          if (finished && isCurrent(token) && guessRef.current === best) listen()
        })
      } else {
        void speak(LINES.noisy).then((finished) => {
          const now = currentPhase()
          if (finished && isCurrent(token) && now.kind === 'question' && now.stage === 'answering') listen()
        })
      }
      return
    }
    clearStreak()
    void submitAnswer(r.transcript)
  }

  // ---------------- mic ----------------
  const busy = transcribing || phase.kind === 'extracting' || (phase.kind === 'question' && phase.stage === 'scoring')
  const canAnswer = phase.kind === 'question' && (phase.stage === 'answering' || phase.stage === 'asking')

  function onMicClick() {
    if (tts.speaking) tts.stop() // barge-in
    if (rec.listening) {
      rec.stop()
      return
    }
    const p = currentPhase()
    if (p.kind !== 'question' || busy) return
    if (p.stage === 'asking') setPhase({ ...p, stage: 'answering' })
    if (p.stage === 'asking' || p.stage === 'answering') listen()
  }

  let micState: MicState = 'idle'
  if (!rec.supported) micState = 'disabled'
  else if (rec.listening) micState = 'listening'
  else if (tts.speaking) micState = 'speaking'
  else if (busy) micState = 'thinking'
  else if (!canAnswer) micState = 'disabled'

  let micLabel: string | undefined
  if (guess && micState === 'listening') micLabel = 'Listening for yes or no…'
  else if (guess && micState === 'idle') micLabel = 'Tap and say yes or no'
  else if (micState === 'listening') micLabel = "Answering… tap when you're done"
  else if (micState === 'speaking') micLabel = 'Examiner is speaking — tap to answer now'
  else if (micState === 'idle') micLabel = 'Tap and answer out loud'
  else if (micState === 'disabled' && rec.supported) micLabel = phase.kind === 'map' ? 'Viva practice complete' : ' '

  function reset() {
    runRef.current++
    interrupt()
    setPhase({ kind: 'input' })
    setPlan(null)
    setResults([])
    setNotice(null)
    followUpRef.current = ''
  }

  /** Same parts again (e.g. after revising). */
  function practiceAgain() {
    const currentPlan = planRef.current
    if (!currentPlan) return
    runRef.current++
    setResults([])
    followUpRef.current = ''
    void ask(0, false)
  }

  return {
    provider,
    phase,
    plan,
    results,
    notice,
    dismissNotice: () => setNotice(null),
    currentQuestion: phase.kind === 'question' ? questionFor(phase.index, phase.followUp) : '',
    start: (doc: string) => void start(doc),
    submitText: (text: string) => {
      heardLangRef.current = null
      if (guessRef.current) {
        interrupt()
        setGuess(null)
      }
      clearStreak()
      const p = currentPhase()
      if (p.kind === 'question' && p.stage === 'asking') {
        interrupt() // typed while the examiner was still speaking
        setPhase({ ...p, stage: 'answering' })
      }
      void submitAnswer(text)
    },
    guess,
    answerGuess,
    repeatQuestion,
    next: () => {
      interrupt()
      void advance()
    },
    practiceAgain,
    reset,
    retry: () => retryRef.current?.(),
    typingOpen,
    openTyping: () => setTypingOpen(true),
    mic: { state: micState, label: micLabel, onClick: onMicClick },
    listening: rec.listening,
    interim: rec.interim,
    transcribing,
    recError: rec.error,
    permission: rec.permission,
    recSupported: rec.supported,
    clearRecError: rec.clearError,
  }
}
