/**
 * "Build a project" (under Code): the student describes a project by voice, SOCH builds it one file
 * at a time and explains each step while the project panel shows the code and a live preview.
 * Ask → Build steps (next / why / any doubt) → Done (download, keep asking doubts).
 */
import { useEffect, useRef, useState } from 'react'
import type { MicState } from '../components/MicButton.tsx'
import { useProvider } from '../llm/provider.ts'
import { attachedExcerpts } from '../store/material.ts'
import type { BuildPlan, BuildStep, ReplyLanguage, TeachPlan } from '../llm/types.ts'
import { useSettings } from '../store/settings.ts'
import { canTranscribe, exactTranscript } from '../voice/exactTranscript.ts'
import { detectSpeechLang, detectUserLang, judgeableForLang, recognitionLang, replyLanguage } from '../voice/language.ts'
import { correctTerms } from '../voice/termCorrection.ts'
import type { CorrectionResult } from '../voice/termCorrection.ts'
import { isUnclear, useSpeechRecognition } from '../voice/useSpeechRecognition.ts'
import type { RecognitionResult } from '../voice/useSpeechRecognition.ts'
import { useSpeechSynthesis } from '../voice/useSpeechSynthesis.ts'
import { LINES, LISTEN, detectStepIntent } from './teach.ts'
import { looksLikeUiProject, prepareDesign, stitchPrompt, withDesign } from './stitch.ts'
import type { Design } from './stitch.ts'
import type { ChatEntry } from './useCoreLoop.ts'

export type BuildPhase =
  | { kind: 'ask' }
  /** Optional: the student designs the UI in Google Stitch and pastes its code (or skips). */
  | { kind: 'design'; prompt: string; error: string }
  | { kind: 'thinking' }
  | {
      kind: 'step'
      index: number
      simpler: string | null
      loading: boolean
      answering: boolean
      hint: string
    }
  | { kind: 'done'; loading: boolean; hint: string }
  | { kind: 'error'; message: string }

type ListenKind = 'ask' | 'step'

export const BUILD_LINES = {
  done: (project: string) => `Done! Your ${project} is ready. Download it and try it yourself, or ask me anything about how it works.`,
  stepHelp: 'Ask me any doubt about this step, say why to hear it simpler, or say next to continue.',
  design:
    'Want a professional design? Copy this prompt into Google Stitch, then paste the code Stitch gives you here, and I will make it work. Or say skip, and I will design it myself.',
  designHelp: 'Paste your Stitch code in the box, or say skip and I will design it myself.',
}

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong.'
}

/** The build plan in the shape the shared follow-up / re-explain prompts expect. */
function asTeachPlan(p: BuildPlan): TeachPlan {
  return {
    topic: p.project,
    keyConcept: p.summary,
    steps: p.steps.map((s) => ({
      title: `${s.title} (${s.file})`,
      say: s.say,
      code: s.code,
    })),
    explainBackQuestion: '',
  }
}

export function useBuilder() {
  const settings = useSettings()
  const provider = useProvider()
  const tts = useSpeechSynthesis(settings.voiceRate)

  const [phase, setPhaseState] = useState<BuildPhase>({ kind: 'ask' })
  const phaseRef = useRef<BuildPhase>(phase)
  const setPhase = (p: BuildPhase) => {
    if (p.kind !== phaseRef.current.kind) failsRef.current = 0
    phaseRef.current = p
    setPhaseState(p)
  }
  const [plan, setPlanState] = useState<BuildPlan | null>(null)
  const planRef = useRef<BuildPlan | null>(null)
  const setPlan = (p: BuildPlan | null) => {
    planRef.current = p
    setPlanState(p)
  }
  const requestRef = useRef('')
  const [chat, setChat] = useState<ChatEntry[]>([])
  const [notice, setNotice] = useState<string | null>(null)
  const [pending, setPending] = useState<{
    id: number
    result: CorrectionResult
  } | null>(null)
  const [typingOpen, setTypingOpen] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const doubtsRef = useRef<{ doubt: string; answer: string }[]>([])
  const idRef = useRef(0)
  const runRef = useRef(0)
  const failsRef = useRef(0)
  const retryRef = useRef<(() => void) | null>(null)
  const isCurrent = (token: number) => token === runRef.current

  useEffect(
    () => () => {
      runRef.current++
    },
    [],
  )

  const rec = useSpeechRecognition({
    lang: recognitionLang(settings.language),
    onResult: onHeard,
    onSilence: handleSilence,
  })

  // ---------- language (same rules as the tutor) ----------
  const langRef = useRef<ReplyLanguage>('en')
  const heardLangRef = useRef<ReplyLanguage | null>(null)
  const reply = (): ReplyLanguage => replyLanguage(settings.language, langRef.current)
  function noteUserText(text: string) {
    const heard = heardLangRef.current
    heardLangRef.current = null
    if (heard) langRef.current = heard
    else if (judgeableForLang(text)) langRef.current = detectUserLang(text)
  }

  function addChat(entry: Omit<ChatEntry, 'id'>) {
    setChat((c) => [...c, { ...entry, id: ++idRef.current }])
  }

  /** Speak (and caption in the chat, unless it's step narration already shown on the step card). */
  function say(text: string, caption = true): Promise<boolean> {
    const lang = detectSpeechLang(text, reply())
    if (caption) addChat({ role: 'soch', text, lang })
    return tts.speak(text, lang)
  }

  function listen(kind: ListenKind) {
    if (rec.supported)
      rec.start({
        ...LISTEN[kind],
        record: kind === 'ask' && canTranscribe(provider),
      })
  }

  function interrupt() {
    tts.stop()
    rec.abort()
  }

  const currentStep = (): BuildStep | undefined => {
    const p = phaseRef.current
    return p.kind === 'step' ? planRef.current?.steps[p.index] : undefined
  }

  // ---------- ask → plan ----------
  function startBuild(text: string) {
    const request = text.trim()
    if (!request) return
    runRef.current++
    setPending(null)
    setNotice(null)
    requestRef.current = request
    doubtsRef.current = []
    const corrected = correctTerms(request, 'code')
    addChat({ role: 'you', text: corrected.text, tokens: corrected.tokens })
    noteUserText(corrected.text)
    requestRef.current = corrected.text
    // Live AI + a project with a screen: offer to design it in Stitch first (demo mode builds its sample).
    if (provider.id !== 'demo' && looksLikeUiProject(corrected.text)) return void offerDesign(corrected.text)
    void runBuild(corrected.text)
  }

  async function offerDesign(request: string) {
    const token = runRef.current
    setPhase({ kind: 'design', prompt: stitchPrompt(request), error: '' })
    const finished = await say(BUILD_LINES.design)
    if (finished && isCurrent(token) && phaseRef.current.kind === 'design') listen('step')
  }

  /** The student pasted their Stitch code. */
  function useDesign(code: string) {
    const p = phaseRef.current
    if (p.kind !== 'design') return
    interrupt()
    const r = prepareDesign(code)
    if (!r.ok) {
      setPhase({ ...p, error: r.error })
      void say(r.error, false)
      return
    }
    const lines = r.design.original.split('\n').length
    addChat({ role: 'you', text: `Here's my Stitch design (${lines} lines of HTML).` })
    void runBuild(requestRef.current, r.design)
  }

  function skipDesign() {
    if (phaseRef.current.kind !== 'design') return
    interrupt()
    addChat({ role: 'you', text: 'Skip Stitch, you design it.' })
    void runBuild(requestRef.current)
  }

  /** Excerpts from the student's attached notes / spec that match this text (live AI only: Demo is scripted). */
  function notesFor(text: string): string | undefined {
    if (provider.id === 'demo') return undefined
    return attachedExcerpts(text).excerpts || undefined
  }

  async function runBuild(request: string, design?: Design) {
    const token = runRef.current
    setPhase({ kind: 'thinking' })
    try {
      const material = notesFor(request)
      const raw = await provider.build({
        request,
        language: reply(),
        detectLang: settings.language === 'auto' && provider.id !== 'demo',
        ...(material ? { material } : {}),
        ...(design ? { design: design.skeleton } : {}),
      })
      if (!isCurrent(token)) return
      const p = design ? withDesign(raw, design) : raw
      if (settings.language === 'auto' && p.lang) langRef.current = p.lang
      setPlan(p)
      const intro = `${p.summary} We'll build it in ${p.steps.length} steps.`
      if (p.note) setNotice(p.note)
      const finished = await say(intro)
      if (finished && isCurrent(token)) void presentStep(0)
      else if (isCurrent(token))
        setPhase({
          kind: 'step',
          index: 0,
          simpler: null,
          loading: false,
          answering: false,
          hint: '',
        })
    } catch (e) {
      if (!isCurrent(token)) return
      retryRef.current = () => void runBuild(request, design)
      setPhase({ kind: 'error', message: errorText(e) })
      void tts.speak(LINES.error, 'en-IN')
    }
  }

  // ---------- steps ----------
  async function presentStep(index: number, simpler: string | null = null) {
    const token = runRef.current
    const p = planRef.current
    if (!p) return
    setPhase({
      kind: 'step',
      index,
      simpler,
      loading: false,
      answering: false,
      hint: '',
    })
    const step = p.steps[index]
    const finished = await say(simpler ?? `${step.say} ${step.todo}`, false)
    const now = phaseRef.current
    if (finished && isCurrent(token) && now.kind === 'step' && now.index === index) listen('step')
  }

  function next() {
    const p = phaseRef.current
    const steps = planRef.current?.steps
    if (p.kind !== 'step' || p.loading || !steps) return
    interrupt()
    if (p.index + 1 < steps.length) void presentStep(p.index + 1)
    else void finish()
  }

  function back() {
    const p = phaseRef.current
    if (p.kind !== 'step' || p.loading || p.index === 0) return
    interrupt()
    void presentStep(p.index - 1)
  }

  async function finish() {
    const p = planRef.current
    if (!p) return
    const token = runRef.current
    setPhase({ kind: 'done', loading: false, hint: '' })
    await say(BUILD_LINES.done(p.project))
    if (isCurrent(token) && phaseRef.current.kind === 'done') listen('step')
  }

  async function again() {
    const p = phaseRef.current
    const bp = planRef.current
    const step = currentStep()
    if (p.kind !== 'step' || p.loading || !bp || !step) return
    interrupt()
    const token = runRef.current
    setPhase({ ...p, loading: true, answering: false, hint: '' })
    try {
      const simpler = await provider.reexplain({
        question: requestRef.current,
        step: { title: step.title, say: step.say, code: step.code },
        language: reply(),
      })
      if (isCurrent(token)) await presentStep(p.index, simpler.say)
    } catch (e) {
      if (!isCurrent(token)) return
      setPhase({ ...p, loading: false })
      setNotice(`Couldn't re-explain: ${errorText(e)}`)
    }
  }

  /** A question during a step or after the build: answered in the context of the project. */
  async function askDoubt(raw: string) {
    const p = phaseRef.current
    const bp = planRef.current
    if (!bp || (p.kind !== 'step' && p.kind !== 'done') || p.loading) return
    interrupt()
    const token = runRef.current
    const doubt = correctTerms(raw, 'code')
    addChat({ role: 'you', text: doubt.text, tokens: doubt.tokens })
    noteUserText(doubt.text)
    setPhase(p.kind === 'step' ? { ...p, loading: true, answering: true, hint: '' } : { ...p, loading: true, hint: '' })
    setNotice(null)
    const index = p.kind === 'step' ? p.index : bp.steps.length - 1
    const step = bp.steps[index]
    try {
      const answer = await provider.followUp({
        mode: 'code',
        question: requestRef.current,
        plan: asTeachPlan(bp),
        step: {
          title: `${step.title} (${step.file})`,
          say: step.say,
          code: step.code,
        },
        doubt: doubt.text,
        earlier: doubtsRef.current,
        language: reply(),
        material: notesFor(`${requestRef.current} ${doubt.text}`),
      })
      if (!isCurrent(token)) return
      doubtsRef.current = [...doubtsRef.current, { doubt: doubt.text, answer }].slice(-5)
      const hint =
        p.kind === 'step' ? 'Ask another doubt, say “why” to hear the step simpler, or “next” to continue.' : 'Ask another doubt any time.'
      setPhase(p.kind === 'step' ? { ...p, loading: false, answering: false, hint } : { ...p, loading: false, hint })
      const finished = await say(answer)
      const now = phaseRef.current
      if (finished && isCurrent(token) && now.kind === p.kind && !('loading' in now && now.loading)) listen('step')
    } catch (e) {
      if (!isCurrent(token)) return
      setPhase(p.kind === 'step' ? { ...p, loading: false, answering: false } : { ...p, loading: false })
      setNotice(`Couldn't answer that: ${errorText(e)}`)
    }
  }

  function setHint(hint: string) {
    const p = phaseRef.current
    if (p.kind === 'step' || p.kind === 'done') setPhase({ ...p, hint })
  }

  // ---------- voice + typed routing ----------
  function onHeard(r: RecognitionResult) {
    if (!r.audio || phaseRef.current.kind !== 'ask' || !canTranscribe(provider)) return handleVoice(r)
    const token = runRef.current
    setTranscribing(true)
    void exactTranscript(provider, r).then((final) => {
      setTranscribing(false)
      if (!isCurrent(token) || phaseRef.current.kind !== 'ask') return
      heardLangRef.current = final.lang ?? null
      handleVoice(final)
    })
  }

  async function onUnclear() {
    failsRef.current++
    if (failsRef.current >= 2) setTypingOpen(true)
    await say(failsRef.current >= 2 ? LINES.offerTyping : LINES.noisy)
  }

  function handleVoice(r: RecognitionResult) {
    const p = phaseRef.current
    if (p.kind === 'ask') {
      if (isUnclear(r)) return void onUnclear()
      failsRef.current = 0
      setPending({
        id: ++idRef.current,
        result: correctTerms(r.transcript, 'code'),
      })
      return
    }
    routeCommand(r.transcript, true)
  }

  /** Step / done input: a question is answered; "next" / "why" are commands. */
  function routeCommand(text: string, spoken: boolean) {
    const p = phaseRef.current
    if (p.kind === 'design') {
      if (/<[a-z!][\s\S]*>/i.test(text)) return useDesign(text)
      if (/\b(skip|no|nope|nahi|beda|illa|you (do|design|make) it|design it yourself|without stitch)\b/i.test(text)) return skipDesign()
      setPhase({ ...p, error: '' })
      void say(BUILD_LINES.designHelp, false)
      return
    }
    const intent = detectStepIntent(text)
    if (p.kind === 'done') {
      if (intent === 'doubt' || !spoken || text.trim().split(/\s+/).length >= 3) return void askDoubt(text)
      return setHint('Ask any doubt about your project, or start a new one.')
    }
    if (p.kind !== 'step') return
    if (intent === 'doubt') return void askDoubt(text)
    if (intent === 'next') return next()
    if (intent === 'again') return void again()
    if (!spoken) return void askDoubt(text)
    setHint(`Heard “${text}”. Ask your doubt, or say “next” or “why”.`)
    void say(BUILD_LINES.stepHelp)
  }

  function handleSilence() {
    const p = phaseRef.current
    if (p.kind === 'step' || p.kind === 'done') setHint('Tap the mic to ask a doubt, or say “next”.')
    else void say(LINES.silence)
  }

  function submitText(raw: string) {
    const text = raw.trim()
    if (!text) return
    heardLangRef.current = null
    failsRef.current = 0
    if (phaseRef.current.kind === 'ask') return startBuild(text)
    routeCommand(text, false)
  }

  // ---------- mic ----------
  const loading = (phase.kind === 'step' || phase.kind === 'done') && phase.loading
  const busy = transcribing || phase.kind === 'thinking' || loading

  function onMicClick() {
    if (tts.speaking) tts.stop() // barge-in
    if (rec.listening) return rec.stop()
    const p = phaseRef.current
    if (busy || p.kind === 'error') return
    if (p.kind === 'ask') {
      setPending(null)
      listen('ask')
    } else listen('step')
  }

  let micState: MicState = 'idle'
  if (!rec.supported) micState = 'disabled'
  else if (rec.listening) micState = 'listening'
  else if (tts.speaking) micState = 'speaking'
  else if (busy) micState = 'thinking'
  else if (phase.kind === 'error') micState = 'disabled'

  let micLabel: string | undefined
  if (micState === 'listening')
    micLabel =
      phase.kind === 'ask'
        ? 'Listening… describe your project'
        : phase.kind === 'design'
          ? 'Listening… say “skip” to let SOCH design it'
          : 'Listening… ask a doubt, or say “next”'
  else if (micState === 'idle') {
    if (phase.kind === 'ask') micLabel = 'Tap and say what you want to build'
    if (phase.kind === 'step') micLabel = 'Tap to ask a doubt, or say “next”'
    if (phase.kind === 'done') micLabel = 'Tap to ask about your project'
    if (phase.kind === 'design') micLabel = 'Paste your Stitch code, or tap and say “skip”'
  }

  function reset() {
    runRef.current++
    interrupt()
    setPhase({ kind: 'ask' })
    setPlan(null)
    setChat([])
    setPending(null)
    setNotice(null)
    doubtsRef.current = []
    requestRef.current = ''
    retryRef.current = null
  }

  function replayStep() {
    const p = phaseRef.current
    const step = currentStep()
    if (p.kind !== 'step' || !step) return
    rec.abort()
    const token = runRef.current
    const text = p.simpler ?? `${step.say} ${step.todo}`
    void tts.speak(text, detectSpeechLang(text, reply()), { interrupt: true }).then((done) => {
      if (done && isCurrent(token) && phaseRef.current.kind === 'step') listen('step')
    })
  }

  return {
    provider,
    phase,
    plan,
    chat,
    notice,
    dismissNotice: () => setNotice(null),
    pending,
    sendPending: (text: string) => startBuild(text),
    discardPending: () => setPending(null),
    startBuild,
    useDesign,
    skipDesign,
    next,
    back,
    again: () => void again(),
    goToStep: (i: number) => {
      interrupt()
      void presentStep(i)
    },
    replayStep,
    replay: (e: ChatEntry) => {
      rec.abort()
      void tts.speak(e.text, e.lang ?? 'en-IN', { interrupt: true })
    },
    submitText,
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
    reset,
    retry: () => {
      const r = retryRef.current
      retryRef.current = null
      r?.()
    },
  }
}
