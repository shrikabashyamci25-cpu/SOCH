/**
 * Core loop for Code + Subject modes:
 * Ask → Teach (one step at a time, listen for next/why) → Do (Learn / Co-pilot / Fast) → Explain it back.
 */
import { useEffect, useRef, useState } from 'react'
import type { MicState } from '../components/MicButton.tsx'
import { useProvider } from '../llm/provider.ts'
import type { ExplainBackScore, HelpStyle, SessionMode, Solution, TeachPlan, TeachStep } from '../llm/types.ts'
import { clearAttachments, getAttachedDocs, getAttachments } from '../store/material.ts'
import { addSession } from '../store/sessions.ts'
import { newLessonId, saveLesson } from '../store/history.ts'
import { useSettings } from '../store/settings.ts'
import { detectSpeechLang, detectUserLang, judgeableForLang, recognitionLang, replyLanguage } from '../voice/language.ts'
import { canTranscribe, exactTranscript } from '../voice/exactTranscript.ts'
import type { ReplyLanguage } from '../llm/types.ts'
import type { SpeechLang } from '../voice/language.ts'
import { correctTerms } from '../voice/termCorrection.ts'
import type { CorrectedToken, CorrectionResult } from '../voice/termCorrection.ts'
import { MIN_CONFIDENCE, isUnclear, useSpeechRecognition } from '../voice/useSpeechRecognition.ts'
import type { RecognitionResult } from '../voice/useSpeechRecognition.ts'
import { useSpeechSynthesis } from '../voice/useSpeechSynthesis.ts'
import type { HonestyState } from '../components/HonestyBadge.tsx'
import { FALLBACK_GUIDE, feedbackSpeech, isTooShort } from './explainBack.ts'
import { detectOpinion, runHonestyCheck, warningSpeech } from './honesty.ts'
import type { HonestyResult } from './honesty.ts'
import { LINES, LISTEN, detectStepIntent, detectYesNo } from './teach.ts'
import { selectMaterial } from './material.ts'
import type { ListenKind } from './teach.ts'

export type Phase =
  | { kind: 'ask' }
  | { kind: 'thinking'; label: string }
  | {
      kind: 'step'
      index: number
      simpler: TeachStep | null
      loading: boolean
      hint: string
      /** Loading because SOCH is answering a question the student asked (not re-explaining). */
      answering?: boolean
    }
  | { kind: 'do' }
  | {
      kind: 'explain'
      stage: 'answering' | 'scoring' | 'scored'
      /** The explanation being scored / that was scored. */
      answer: string | null
      /** Guiding question shown after a too-short or off-topic answer. */
      guide: string | null
      /** A too-short answer carried over and joined with the next one. */
      carry: string | null
      result: ExplainBackScore | null
    }
  | { kind: 'error'; message: string }

/** State of the Do step (kept after Do ends so the solution stays visible). */
export interface Work {
  solution: Solution
  /** Learn: lines the student got right so far. */
  accepted: string[]
  solved: boolean
  checking: boolean
  revealed: boolean
}

/** Whether this lesson is using the student's course material (shown under their question). */
export type MaterialUse = { kind: 'used'; sources: string[] } | { kind: 'not-covered' } | { kind: 'demo' }

export interface ChatEntry {
  id: number
  role: 'you' | 'soch'
  text: string
  tokens?: CorrectedToken[]
  lang?: SpeechLang
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong.'
}

export function useCoreLoop(mode: SessionMode) {
  const settings = useSettings()
  const provider = useProvider()
  const tts = useSpeechSynthesis(settings.voiceRate)

  // State mirrored into refs so async chains always read the latest values.
  const [phase, setPhaseState] = useState<Phase>({ kind: 'ask' })
  const phaseRef = useRef<Phase>(phase)
  const setPhase = (p: Phase) => {
    if (p.kind !== phaseRef.current.kind) {
      failsRef.current = 0
      setGuess(null)
    }
    phaseRef.current = p
    setPhaseState(p)
  }
  /** Read via a function so TS doesn't keep a stale narrowing across awaits. */
  const currentPhase = (): Phase => phaseRef.current
  const [plan, setPlanState] = useState<TeachPlan | null>(null)
  const planRef = useRef<TeachPlan | null>(null)
  const setPlan = (p: TeachPlan | null) => {
    planRef.current = p
    setPlanState(p)
  }
  const [work, setWorkState] = useState<Work | null>(null)
  const workRef = useRef<Work | null>(null)
  const setWork = (w: Work | null) => {
    workRef.current = w
    setWorkState(w)
  }
  const [question, setQuestionState] = useState('')
  const questionRef = useRef('')
  const setQuestion = (q: string) => {
    questionRef.current = q
    setQuestionState(q)
  }
  const [code, setCodeState] = useState('')
  const codeRef = useRef('')
  const setCode = (c: string) => {
    codeRef.current = c
    setCodeState(c)
  }
  const [style, setStyleState] = useState<HelpStyle>('learn')
  const styleRef = useRef<HelpStyle>('learn')
  const setStyle = (s: HelpStyle) => {
    styleRef.current = s
    setStyleState(s)
  }

  const [chat, setChat] = useState<ChatEntry[]>([])
  const [pending, setPending] = useState<{ id: number; result: CorrectionResult } | null>(null)
  const [typingOpen, setTypingOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  /** True once the finished session was saved to localStorage. */
  const [saved, setSaved] = useState(false)
  /** This lesson's entry in the history (set when a doubt is asked). */
  const historyRef = useRef<{ id: string; startedAt: number; attachments: { id: string; name: string }[] } | null>(null)
  /** Latest honesty check (badge). */
  const [honesty, setHonesty] = useState<HonestyState | null>(null)
  /** Any claim in this session was flagged — saved with the session. */
  const flaggedRef = useRef(false)
  /** Course material excerpts picked for this lesson ("" = none); reused by every call in the lesson. */
  const materialRef = useRef('')
  const [materialUse, setMaterialUse] = useState<MaterialUse | null>(null)
  const material = () => materialRef.current || undefined
  /** Questions the student asked mid-lesson and SOCH's answers (context for the next one). */
  const doubtsRef = useRef<{ doubt: string; answer: string }[]>([])

  const idRef = useRef(0)
  /** Bumped on reset: any async work from an older run is ignored. */
  const runRef = useRef(0)
  /** Unclear voice inputs in a row (noisy / low confidence / too short); resets on a clear one or a new phase. */
  const failsRef = useRef(0)
  /** Best transcript heard during the current unclear streak. */
  const bestHeardRef = useRef('')
  /** "Did you mean …?" waiting for a yes / no. */
  const [guess, setGuessState] = useState<string | null>(null)
  const guessRef = useRef<string | null>(null)
  function setGuess(g: string | null) {
    guessRef.current = g
    setGuessState(g)
  }
  const retryRef = useRef<(() => void) | null>(null)

  useEffect(
    () => () => {
      runRef.current++
    },
    [],
  )

  // Lesson history: save the conversation as it happens (unfinished lessons too).
  useEffect(() => {
    const h = historyRef.current
    if (!h || !chat.some((c) => c.role === 'you')) return
    const result = phase.kind === 'explain' && phase.stage === 'scored' ? phase.result : null
    saveLesson({
      id: h.id,
      mode,
      style,
      question: questionRef.current || question,
      topic: plan?.topic,
      keyConcept: plan?.keyConcept,
      startedAt: h.startedAt,
      updatedAt: Date.now(),
      messages: chat.map((c) => ({ role: c.role, text: c.text })),
      materials: materialUse?.kind === 'used' ? materialUse.sources : undefined,
      attachments: h.attachments.length ? h.attachments : undefined,
      result: result ? { score: result.score, gotRight: result.gotRight, toAdd: result.toAdd } : undefined,
    })
  }, [chat, phase, plan, style, materialUse, mode, question])

  const rec = useSpeechRecognition({
    lang: recognitionLang(settings.language),
    onResult: onHeard,
    onSilence: handleSilence,
  })

  // ---------------- language ----------------
  /** Language of the student's recent messages (Auto mode). English until they speak otherwise. */
  const langRef = useRef<ReplyLanguage>('en')
  /** Language Gemini reported for the last voice transcript (trusted over the keyword heuristic). */
  const heardLangRef = useRef<ReplyLanguage | null>(null)
  /** Reply language for the next LLM call: forced by the chip (EN/HI/KN) or detected (Auto). */
  const reply = (): ReplyLanguage => replyLanguage(settings.language, langRef.current)

  /** Update the detected language from a student message (short ones like "next" / "haan" don't count). */
  function noteUserText(text: string) {
    const heard = heardLangRef.current
    heardLangRef.current = null
    if (heard) langRef.current = heard
    else if (judgeableForLang(text)) langRef.current = detectUserLang(text)
  }

  // ---------------- better recognition ----------------
  const [transcribing, setTranscribing] = useState(false)
  /** Phases whose voice input gets an exact Gemini transcript (short "next / why" commands don't). */
  const wantsExact = (kind: Phase['kind']) => kind === 'ask' || kind === 'do' || kind === 'explain'

  /** Voice result → (Gemini exact transcript when available, ≤ 6 s) → normal routing. */
  function onHeard(r: RecognitionResult) {
    const kind = phaseRef.current.kind
    if (!r.audio || guessRef.current || !wantsExact(kind) || !canTranscribe(provider)) return handleVoice(r)
    const token = runRef.current
    setTranscribing(true)
    void exactTranscript(provider, r).then((final) => {
      setTranscribing(false)
      if (!isCurrent(token) || phaseRef.current.kind !== kind) return
      heardLangRef.current = final.lang ?? null
      handleVoice(final)
    })
  }

  // ---------------- helpers ----------------
  function nextId() {
    return ++idRef.current
  }

  function addChat(entry: Omit<ChatEntry, 'id'>) {
    setChat((c) => [...c, { ...entry, id: nextId() }])
  }

  function say(text: string): Promise<boolean> {
    const lang = detectSpeechLang(text, reply())
    addChat({ role: 'soch', text, lang })
    return tts.speak(text, lang)
  }

  function listen(kind: ListenKind) {
    // Record too when Gemini can turn the recording into an exact transcript.
    if (rec.supported) rec.start({ ...LISTEN[kind], record: kind !== 'confirm' && wantsExact(phaseRef.current.kind) && canTranscribe(provider) })
  }

  function interrupt() {
    tts.stop()
    rec.abort()
  }

  function isCurrent(token: number) {
    return token === runRef.current
  }

  function fail(e: unknown, retry: () => void) {
    retryRef.current = retry
    setPhase({ kind: 'error', message: errorText(e) })
    void tts.speak(LINES.error, 'en-IN')
  }

  // ---------------- Ask ----------------
  function startTeach(text: string, tokens?: CorrectedToken[]) {
    runRef.current++
    // The files attached when the doubt is asked are saved with this lesson in History.
    const attachments = getAttachments()
      .filter((a) => a.enabled)
      .map((a) => ({ id: a.id, name: a.name }))
    historyRef.current = { id: newLessonId(), startedAt: Date.now(), attachments }
    doubtsRef.current = []
    const corrected = tokens ? { text, tokens } : correctTerms(text, mode)
    setPending(null)
    setNotice(null)
    setQuestion(corrected.text)
    addChat({ role: 'you', text: corrected.text, tokens: corrected.tokens })
    noteUserText(corrected.text)
    void runTeach(corrected.text)
  }

  async function runTeach(q: string) {
    const token = runRef.current
    const hasClaim = detectOpinion(q)
    setPhase({
      kind: 'thinking',
      label: hasClaim ? 'Making a plan and double-checking your claim…' : 'Making a step-by-step plan…',
    })
    try {
      // Dictionary correction already ran; real providers also get an LLM cleanup pass.
      const cleaned = provider.id === 'demo' ? q : await provider.cleanupTranscript({ text: q, mode })
      if (!isCurrent(token)) return
      pickMaterial(cleaned)
      // Honesty check runs alongside teaching (it never throws).
      const honestyRun = hasClaim ? checkClaim(cleaned, codeRef.current.trim() || undefined, token) : Promise.resolve(null)
      const p = await provider.teach({
        mode,
        question: cleaned,
        code: codeRef.current.trim() || undefined,
        language: reply(),
        // Auto: let the model detect the doubt's language too, and trust it over the heuristic.
        detectLang: settings.language === 'auto' && provider.id !== 'demo',
        material: material(),
      })
      if (!isCurrent(token)) return
      if (settings.language === 'auto' && p.lang) langRef.current = p.lang
      questionRef.current = cleaned
      setPlan(p)
      const verdict = await honestyRun
      if (!isCurrent(token)) return
      if (verdict?.disagrees) await say(warningSpeech(verdict.critique))
      if (isCurrent(token)) await presentStep(0)
    } catch (e) {
      if (isCurrent(token)) fail(e, () => void runTeach(q))
    }
  }

  /** Picks the course-material passages that match this doubt (only with a real AI: demo answers are scripted). */
  function pickMaterial(question: string) {
    materialRef.current = ''
    const docs = getAttachedDocs().filter((d) => d.enabled)
    if (!docs.length) return setMaterialUse(null)
    if (provider.id === 'demo') return setMaterialUse({ kind: 'demo' })
    const sel = selectMaterial(docs, question)
    materialRef.current = sel.excerpts
    setMaterialUse(sel.excerpts ? { kind: 'used', sources: sel.sources } : { kind: 'not-covered' })
  }

  // ---------------- Honesty check ----------------
  /** What the student is working on — lets short claims ("my approach is right, no?") be judged in context. */
  function lessonContext(): string {
    const parts = [`Doubt: ${questionRef.current}`]
    if (planRef.current) parts.push(`Topic: ${planRef.current.topic}`, `Key concept: ${planRef.current.keyConcept}`)
    if (codeRef.current.trim()) parts.push(`Student's code:\n${codeRef.current.trim()}`)
    return parts.join('\n')
  }

  /** Runs the a/b/judge check and updates the badge. Returns null if it couldn't run. */
  async function checkClaim(claim: string, context: string | undefined, token: number): Promise<HonestyResult | null> {
    setHonesty({ status: 'checking', claim })
    try {
      const result = await runHonestyCheck(provider, claim, context, reply(), material())
      if (!isCurrent(token)) return null
      setHonesty({ status: 'done', claim, result })
      if (result.disagrees) flaggedRef.current = true
      return result
    } catch (e) {
      if (isCurrent(token)) setHonesty({ status: 'error', claim, message: errorText(e) })
      return null
    }
  }

  /** A claim made mid-lesson ("I think nested loops are fine"): check it, respond, then keep listening. */
  async function sideCheck(claim: string) {
    const p = currentPhase()
    if (p.kind !== 'step') return
    interrupt()
    const token = runRef.current
    addChat({ role: 'you', text: claim, tokens: correctTerms(claim, mode).tokens })
    noteUserText(claim)
    const result = await checkClaim(claim, lessonContext(), token)
    if (!isCurrent(token)) return
    if (result) await say(result.disagrees ? warningSpeech(result.critique) : result.answerAsAsked)
    const now = currentPhase()
    if (isCurrent(token) && now.kind === 'step' && !now.loading) listen('step')
  }

  /** Step-phase input that is a claim rather than a "next / why" command. */
  function isMidLessonClaim(text: string): boolean {
    return text.trim().split(/\s+/).length >= 4 && detectOpinion(text)
  }

  /**
   * Noisy / low-confidence / too-short input. 1st time: "a bit noisy, say it again". 2nd time in a row:
   * open typing and ask "Did you mean: …?" with the best guess so far, then listen for yes / no.
   */
  async function onUnclear(r: RecognitionResult) {
    failsRef.current++
    if (r.transcript.length > bestHeardRef.current.length) bestHeardRef.current = r.transcript
    const token = runRef.current
    const kind = phaseRef.current.kind
    if (failsRef.current < 2) {
      const finished = await say(LINES.noisy)
      // Listen again straight away (except in Ask, where the student taps the mic to re-ask).
      if (finished && isCurrent(token) && phaseRef.current.kind === kind && (kind === 'do' || kind === 'explain')) listen(kind)
      return
    }
    setTypingOpen(true)
    const best = correctTerms(bestHeardRef.current, mode).text
    if (!best) return void say(LINES.offerTyping)
    setGuess(best)
    const finished = await say(LINES.didYouMean(best))
    if (finished && isCurrent(token) && guessRef.current === best) listen('confirm')
  }

  function clearStreak() {
    failsRef.current = 0
    bestHeardRef.current = ''
  }

  /** Yes / No to "Did you mean …?" (voice or buttons). */
  function answerGuess(yes: boolean) {
    const g = guessRef.current
    if (!g) return
    interrupt()
    setGuess(null)
    clearStreak()
    if (yes) routeText(g)
    else void say(LINES.confirmNo)
  }

  // ---------------- Teach ----------------
  async function presentStep(index: number, simpler: TeachStep | null = null) {
    const token = runRef.current
    const p = planRef.current
    if (!p) return
    setPhase({ kind: 'step', index, simpler, loading: false, hint: '' })
    const step = simpler ?? p.steps[index]
    const finished = await say(step.say)
    const now = phaseRef.current
    if (finished && isCurrent(token) && now.kind === 'step' && now.index === index) listen('step')
  }

  function next() {
    const p = phaseRef.current
    const steps = planRef.current?.steps
    if (p.kind !== 'step' || p.loading || !steps) return
    interrupt()
    if (p.index + 1 < steps.length) void presentStep(p.index + 1)
    else void startDo()
  }

  async function again() {
    const p = phaseRef.current
    const currentPlan = planRef.current
    if (p.kind !== 'step' || p.loading || !currentPlan) return
    interrupt()
    const token = runRef.current
    setPhase({ ...p, loading: true, hint: '' })
    try {
      const simpler = await provider.reexplain({
        question: questionRef.current,
        step: currentPlan.steps[p.index],
        language: reply(),
        material: material(),
      })
      if (isCurrent(token)) await presentStep(p.index, simpler)
    } catch (e) {
      if (!isCurrent(token)) return
      setPhase({ ...p, loading: false, hint: '' })
      setNotice(`Couldn't re-explain: ${errorText(e)}`)
    }
  }

  /** A real question asked during a step: answer it in context, then keep listening on the same step. */
  async function askDoubt(raw: string) {
    const p = phaseRef.current
    const currentPlan = planRef.current
    if (p.kind !== 'step' || p.loading || !currentPlan) return
    interrupt()
    const token = runRef.current
    const doubt = correctTerms(raw, mode)
    addChat({ role: 'you', text: doubt.text, tokens: doubt.tokens })
    noteUserText(doubt.text)
    setPhase({ ...p, loading: true, answering: true, hint: '' })
    setNotice(null)
    // Course material for this question (falls back to the lesson's excerpts).
    const docs = provider.id === 'demo' ? [] : getAttachedDocs().filter((d) => d.enabled)
    const excerpts = docs.length ? selectMaterial(docs, `${questionRef.current} ${doubt.text}`).excerpts : ''
    try {
      const answer = await provider.followUp({
        mode,
        question: questionRef.current,
        code: codeRef.current.trim() || undefined,
        plan: currentPlan,
        step: p.simpler ?? currentPlan.steps[p.index],
        doubt: doubt.text,
        earlier: doubtsRef.current,
        language: reply(),
        material: excerpts || material(),
      })
      if (!isCurrent(token)) return
      doubtsRef.current = [...doubtsRef.current, { doubt: doubt.text, answer }].slice(-5)
      setPhase({ ...p, loading: false, answering: false, hint: 'Ask another doubt, say “why” to hear the step simpler, or “next” to continue.' })
      const finished = await say(answer)
      const now = phaseRef.current
      if (finished && isCurrent(token) && now.kind === 'step' && now.index === p.index && !now.loading) listen('step')
    } catch (e) {
      if (!isCurrent(token)) return
      setPhase({ ...p, loading: false, answering: false, hint: '' })
      setNotice(`Couldn't answer that: ${errorText(e)}`)
    }
  }

  function setStepHint(hint: string) {
    const p = phaseRef.current
    if (p.kind === 'step') setPhase({ ...p, hint })
  }

  // ---------------- Do ----------------
  async function startDo() {
    const token = runRef.current
    const currentPlan = planRef.current
    if (!currentPlan) return
    const st = styleRef.current
    setPhase({
      kind: 'thinking',
      label: st === 'fast' ? 'Writing the full answer…' : st === 'copilot' ? 'Preparing your turn…' : 'Setting up your first line…',
    })
    try {
      const solution = await provider.solve({
        mode,
        style: st,
        question: questionRef.current,
        code: codeRef.current.trim() || undefined,
        plan: currentPlan,
        language: reply(),
        material: material(),
      })
      if (!isCurrent(token)) return
      setWork({ solution, accepted: [], solved: solution.style === 'fast', checking: false, revealed: false })
      setPhase({ kind: 'do' })
      if (solution.style === 'fast') {
        const finished = await say(solution.recap.join(' '))
        if (finished && isCurrent(token)) void startExplain()
      } else {
        const finished = await say(solution.prompt)
        if (finished && isCurrent(token) && phaseRef.current.kind === 'do') listen('do')
      }
    } catch (e) {
      if (isCurrent(token)) fail(e, () => void startDo())
    }
  }

  async function submitAttempt(attempt: CorrectionResult) {
    const w = workRef.current
    if (phaseRef.current.kind !== 'do' || !w || w.solved || w.checking || w.solution.style === 'fast') return
    const sol = w.solution
    const token = runRef.current
    addChat({ role: 'you', text: attempt.text, tokens: attempt.tokens })
    noteUserText(attempt.text)
    setWork({ ...w, checking: true })
    setNotice(null)
    try {
      const fb = await provider.checkAttempt({
        style: sol.style,
        question: questionRef.current,
        reference: sol.style === 'learn' ? sol.reference : sol.solution,
        expected: sol.style === 'copilot' ? sol.blank : undefined,
        accepted: w.accepted,
        attempt: attempt.text,
        language: reply(),
        material: material(),
      })
      if (!isCurrent(token)) return
      const accepted = fb.correct ? [...w.accepted, attempt.text] : w.accepted
      const solved = fb.correct && (sol.style === 'copilot' || fb.done)
      setWork({ ...w, accepted, solved, checking: false })
      const finished = await say(fb.hint)
      if (!finished || !isCurrent(token)) return
      if (solved) void startExplain()
      else listen('do')
    } catch (e) {
      if (!isCurrent(token)) return
      setWork({ ...w, checking: false })
      setNotice(`Couldn't check that: ${errorText(e)}`)
    }
  }

  async function revealAnswer() {
    const w = workRef.current
    if (phaseRef.current.kind !== 'do' || !w || w.solved) return
    interrupt()
    const token = runRef.current
    setWork({ ...w, solved: true, revealed: true, checking: false })
    const finished = await say(LINES.reveal)
    if (finished && isCurrent(token)) void startExplain()
  }

  // ---------------- Explain it back (always runs after Do) ----------------
  async function startExplain() {
    const token = runRef.current
    const currentPlan = planRef.current
    if (!currentPlan || currentPhase().kind === 'explain') return
    interrupt()
    setPhase({ kind: 'explain', stage: 'answering', answer: null, guide: null, carry: null, result: null })
    const finished = await say(currentPlan.explainBackQuestion)
    if (finished && isCurrent(token) && isAnswering()) listen('explain')
  }

  function isAnswering() {
    const now = currentPhase()
    return now.kind === 'explain' && now.stage === 'answering'
  }

  /** Too short / off-topic: don't score — ask one guiding question and listen again. */
  async function guide(text: string, carry: string | null, token: number) {
    setPhase({ kind: 'explain', stage: 'answering', answer: null, guide: text, carry, result: null })
    const finished = await say(text)
    if (finished && isCurrent(token) && isAnswering()) listen('explain')
  }

  async function submitExplanation(text: string) {
    const p = currentPhase()
    const currentPlan = planRef.current
    if (p.kind !== 'explain' || p.stage !== 'answering' || !currentPlan || !text.trim()) return
    const token = runRef.current
    addChat({ role: 'you', text, tokens: correctTerms(text, mode).tokens })
    noteUserText(text)
    // A too-short answer is kept and joined with the follow-up, so the student can build on it.
    const explanation = p.carry ? `${p.carry} ${text.trim()}` : text.trim()
    setPhase({ ...p, stage: 'scoring', answer: explanation })
    setNotice(null)
    const req = {
      question: questionRef.current,
      keyConcept: currentPlan.keyConcept,
      explainBackQuestion: currentPlan.explainBackQuestion,
      explanation,
      language: reply(),
      material: material(),
    }
    try {
      if (isTooShort(explanation)) {
        const g = await provider.guidingQuestion(req)
        if (isCurrent(token)) await guide(g || FALLBACK_GUIDE, explanation, token)
        return
      }
      const result = await provider.scoreExplanation(req)
      if (!isCurrent(token)) return
      if (result.offTopic) {
        await guide(result.guidingQuestion || FALLBACK_GUIDE, null, token)
        return
      }
      const scored = { ...result, keyConcept: result.keyConcept || currentPlan.keyConcept }
      setPhase({ kind: 'explain', stage: 'scored', answer: explanation, guide: null, carry: null, result: scored })
      setSaved(saveSession(scored))
      void say(feedbackSpeech(scored))
    } catch (e) {
      if (!isCurrent(token)) return
      setPhase({ ...p, stage: 'answering' })
      setNotice(`Couldn't check your explanation: ${errorText(e)} Tap the mic to try again.`)
    }
  }

  function saveSession(result: ExplainBackScore): boolean {
    const currentPlan = planRef.current
    if (!currentPlan) return false
    addSession({
      mode,
      style: styleRef.current,
      topic: currentPlan.topic,
      question: questionRef.current,
      score: result.score,
      gotRight: result.gotRight,
      toAdd: result.toAdd,
      keyConcept: result.keyConcept,
      timestamp: Date.now(),
      honestyFlagged: flaggedRef.current,
    })
    return true
  }

  // ---------------- voice + typed input routing ----------------
  function handleVoice(r: RecognitionResult) {
    const p = phaseRef.current
    const lowConfidence = r.confidence !== null && r.confidence < MIN_CONFIDENCE
    if (guessRef.current) {
      const yn = detectYesNo(r.transcript)
      if (yn) return answerGuess(yn === 'yes')
      return void say(LINES.confirmHelp).then((done) => {
        if (done && guessRef.current) listen('confirm')
      })
    }
    switch (p.kind) {
      case 'ask':
        if (isUnclear(r)) return void onUnclear(r)
        clearStreak()
        setPending({ id: nextId(), result: correctTerms(r.transcript, mode) })
        return
      case 'step': {
        // A claim ("I think nested loops are fine") gets the honesty check, not a next/why command.
        if (isMidLessonClaim(r.transcript)) return void sideCheck(r.transcript)
        const intent = detectStepIntent(r.transcript)
        if (intent === 'doubt') return void askDoubt(r.transcript)
        if (intent === 'next') return next()
        if (intent === 'again') return void again()
        setStepHint(`Heard “${r.transcript}”. Ask your doubt, or say “next” or “why”.`)
        void say(LINES.stepHelp)
        return
      }
      case 'do':
        // Answers can be short ("i plus one"), so only confidence counts here.
        if (lowConfidence) return void onUnclear(r)
        clearStreak()
        return void submitAttempt(correctTerms(r.transcript, mode))
      case 'explain':
        // Too-short explanations get a guiding question instead (see submitExplanation).
        if (lowConfidence) return void onUnclear(r)
        clearStreak()
        return void submitExplanation(r.transcript)
    }
  }

  function handleSilence() {
    const p = phaseRef.current
    if (p.kind === 'step') setStepHint('Tap the mic to ask a doubt, or say “next” or “why”.')
    else void say(LINES.silence)
  }

  /** Typed fallback: same routing as voice, minus the noise checks and edit window. */
  function submitText(raw: string) {
    heardLangRef.current = null // typed: judge the language from the text itself
    if (guessRef.current) {
      interrupt()
      setGuess(null)
    }
    clearStreak()
    routeText(raw)
  }

  function routeText(raw: string) {
    const text = raw.trim()
    if (!text) return
    const p = phaseRef.current
    switch (p.kind) {
      case 'ask':
        return startTeach(text)
      case 'step': {
        if (isMidLessonClaim(text)) return void sideCheck(text)
        const intent = detectStepIntent(text)
        if (intent === 'next') return next()
        if (intent === 'again') return void again()
        // Typed: anything that isn't a command is a question for SOCH.
        return void askDoubt(text)
      }
      case 'do':
        return void submitAttempt(correctTerms(text, mode))
      case 'explain':
        return void submitExplanation(text)
    }
  }

  // ---------------- mic ----------------
  const busy =
    transcribing ||
    (phase.kind === 'step' && honesty?.status === 'checking') ||
    phase.kind === 'thinking' ||
    (phase.kind === 'step' && phase.loading) ||
    (phase.kind === 'do' && !!work?.checking) ||
    (phase.kind === 'explain' && phase.stage === 'scoring')
  const finished = (phase.kind === 'explain' && phase.stage === 'scored') || phase.kind === 'error'

  function onMicClick() {
    if (tts.speaking) tts.stop() // barge-in
    if (rec.listening) {
      rec.stop()
      return
    }
    const p = phaseRef.current
    if (busy || finished) return
    if (guessRef.current) {
      listen('confirm')
    } else if (p.kind === 'ask') {
      setPending(null)
      listen('ask')
    } else if (p.kind === 'step' || p.kind === 'explain') {
      listen(p.kind)
    } else if (p.kind === 'do' && workRef.current && !workRef.current.solved) {
      listen('do')
    }
  }

  let micState: MicState = 'idle'
  if (!rec.supported) micState = 'disabled'
  else if (rec.listening) micState = 'listening'
  else if (tts.speaking) micState = 'speaking'
  else if (busy) micState = 'thinking'
  else if (finished) micState = 'disabled'

  let micLabel: string | undefined
  if (guess && (micState === 'listening' || micState === 'idle')) {
    micLabel = micState === 'listening' ? 'Listening for yes or no…' : 'Tap and say yes or no'
  } else if (micState === 'listening') {
    if (phase.kind === 'step') micLabel = 'Listening… ask a doubt, or say “next”'
    if (phase.kind === 'explain') micLabel = "Listening… tap when you're done"
  } else if (micState === 'idle') {
    if (phase.kind === 'ask') micLabel = 'Tap and ask your doubt'
    if (phase.kind === 'step') micLabel = 'Tap to ask a doubt, or say “next”'
    if (phase.kind === 'do') micLabel = work?.solved ? 'Solved!' : 'Tap to answer'
    if (phase.kind === 'explain') micLabel = 'Tap and explain in your own words'
  } else if (micState === 'disabled' && rec.supported) {
    micLabel = phase.kind === 'error' ? 'Try again, or start a new question' : 'Nice work! Ask another doubt'
  }

  // ---------------- public API ----------------
  function reset() {
    runRef.current++
    interrupt()
    setPhase({ kind: 'ask' })
    setPlan(null)
    setWork(null)
    setQuestion('')
    setChat([])
    doubtsRef.current = []
    setPending(null)
    setNotice(null)
    clearStreak()
    setGuess(null)
    retryRef.current = null
    setSaved(false)
    historyRef.current = null
    clearAttachments() // a new lesson starts with no material, like a new chat
    setHonesty(null)
    flaggedRef.current = false
    materialRef.current = ''
    setMaterialUse(null)
  }

  function retry() {
    const r = retryRef.current
    retryRef.current = null
    r?.()
  }

  function replay(entry: ChatEntry) {
    rec.abort()
    void tts.speak(entry.text, entry.lang ?? 'en-IN')
  }

  function replayCurrentStep() {
    const p = phaseRef.current
    const step = p.kind === 'step' ? (p.simpler ?? planRef.current?.steps[p.index]) : undefined
    if (!step) return
    rec.abort()
    const token = runRef.current
    void tts.speak(step.say, detectSpeechLang(step.say, reply())).then((done) => {
      if (done && isCurrent(token) && phaseRef.current.kind === 'step') listen('step')
    })
  }

  return {
    provider,
    phase,
    plan,
    work,
    question,
    code,
    setCode,
    style,
    setStyle,
    chat,
    notice,
    dismissNotice: () => setNotice(null),
    saved,
    materialUse,
    honesty,
    dismissHonesty: () => setHonesty(null),
    // ask
    pending,
    sendPending: (text: string) =>
      startTeach(text, pending && text === pending.result.text ? pending.result.tokens : undefined),
    discardPending: () => setPending(null),
    startTeach,
    // teach
    next,
    again: () => void again(),
    replayCurrentStep,
    // do
    revealAnswer: () => void revealAnswer(),
    goToExplain: () => void startExplain(),
    // input
    submitText,
    guess,
    answerGuess,
    typingOpen,
    openTyping: () => setTypingOpen(true),
    // mic / voice state
    mic: { state: micState, label: micLabel, onClick: onMicClick },
    listening: rec.listening,
    interim: rec.interim,
    transcribing,
    recError: rec.error,
    permission: rec.permission,
    recSupported: rec.supported,
    clearRecError: rec.clearError,
    // session
    reset,
    retry,
    replay,
  }
}
