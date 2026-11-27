import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { updateSettings, useSettings } from '../store/settings.ts'
import { detectSpeechLang, recognitionLang } from '../voice/language.ts'
import type { SpeechLang } from '../voice/language.ts'
import { correctTerms } from '../voice/termCorrection.ts'
import type { CorrectedToken, CorrectionMode, CorrectionResult } from '../voice/termCorrection.ts'
import { isUnclear, useSpeechRecognition } from '../voice/useSpeechRecognition.ts'
import type { RecognitionError, RecognitionResult } from '../voice/useSpeechRecognition.ts'
import { useSpeechSynthesis } from '../voice/useSpeechSynthesis.ts'
import CorrectedText from './CorrectedText.tsx'
import LanguageChip from './LanguageChip.tsx'
import MicButton from './MicButton.tsx'
import type { MicState } from './MicButton.tsx'
import Transcript from './Transcript.tsx'

type LogEntry =
  | { id: number; who: 'you'; tokens: CorrectedToken[]; meta?: string }
  | { id: number; who: 'soch'; text: string; lang: SpeechLang }

const MSG_NOISY = "Sorry, it's a bit noisy. Can you say that again, closer to the mic?"
const MSG_OFFER_TYPING = "I'm still having trouble hearing you. You can type your question instead."
const MSG_SILENCE = "Take your time. Tap the mic when you're ready."

const ERROR_TEXT: Record<RecognitionError, string> = {
  'not-allowed': 'Microphone access is blocked. Click the 🔒 icon in the address bar, allow Microphone, then try again. You can type meanwhile.',
  unsupported: "Speech recognition isn't available in this browser. Please use Google Chrome — or type below.",
  'audio-capture': 'No microphone found. Plug one in, or type below.',
  network: 'Speech recognition needs an internet connection (Chrome processes audio online).',
  other: 'Something went wrong with the microphone. Please try again.',
}

interface VoiceTestPanelProps {
  correctionMode: CorrectionMode
}

/** Temporary dev panel: speak → transcript (3s edit window) → SOCH repeats it back. */
export default function VoiceTestPanel({ correctionMode }: VoiceTestPanelProps) {
  const settings = useSettings()
  const tts = useSpeechSynthesis(settings.voiceRate)

  const [pending, setPending] = useState<{ id: number; result: CorrectionResult } | null>(null)
  const [log, setLog] = useState<LogEntry[]>([])
  const [failCount, setFailCount] = useState(0)
  const [typingOpen, setTypingOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const idRef = useRef(0)
  const nextId = () => ++idRef.current

  const say = (text: string) => {
    const lang = detectSpeechLang(text, settings.language)
    setLog((l) => [...l, { id: nextId(), who: 'soch', text, lang }])
    void tts.speak(text, lang)
  }

  const handleResult = (r: RecognitionResult) => {
    const conf = r.confidence === null ? 'n/a' : r.confidence.toFixed(2)
    if (isUnclear(r)) {
      const fails = failCount + 1
      setFailCount(fails)
      setLog((l) => [
        ...l,
        { id: nextId(), who: 'you', tokens: [{ text: r.transcript }], meta: `unclear · ${r.wordCount} words · confidence ${conf}` },
      ])
      if (fails >= 2) {
        setTypingOpen(true)
        say(MSG_OFFER_TYPING)
      } else {
        say(MSG_NOISY)
      }
      return
    }
    setFailCount(0)
    setPending({ id: nextId(), result: correctTerms(r.transcript, correctionMode) })
  }

  const rec = useSpeechRecognition({
    lang: recognitionLang(settings.language),
    onResult: handleResult,
    onSilence: () => say(MSG_SILENCE),
  })

  const send = (text: string, tokens?: CorrectedToken[]) => {
    const finalTokens = tokens ?? correctTerms(text, correctionMode).tokens
    setPending(null)
    setLog((l) => [...l, { id: nextId(), who: 'you', tokens: finalTokens }])
    say(`You said: ${finalTokens.map((t) => t.text).join(' ')}`)
  }

  const onMicClick = () => {
    if (tts.speaking) tts.stop() // barge-in
    if (rec.listening) {
      rec.stop()
      return
    }
    setPending(null)
    rec.start()
  }

  const onTypedSubmit = (e: FormEvent) => {
    e.preventDefault()
    const text = typed.trim()
    if (!text) return
    setTyped('')
    send(text)
  }

  const micState: MicState = !rec.supported
    ? 'disabled'
    : rec.listening
      ? 'listening'
      : tts.speaking
        ? 'speaking'
        : 'idle'

  const blocked = rec.error === 'not-allowed' || rec.permission === 'denied'
  const errorKey: RecognitionError | null = !rec.supported ? 'unsupported' : blocked ? 'not-allowed' : rec.error
  const showTyping = typingOpen || !rec.supported || blocked

  const listenLang = recognitionLang(settings.language)
  const voice = tts.voiceFor(listenLang)

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <LanguageChip value={settings.language} onChange={(language) => updateSettings({ language })} />
        <label className="inline-flex items-center gap-2 text-sm text-slate-600">
          Voice speed
          <input
            type="range"
            min={0.6}
            max={1.6}
            step={0.1}
            value={settings.voiceRate}
            onChange={(e) => updateSettings({ voiceRate: Number(e.target.value) })}
            className="accent-indigo-600"
          />
          <span className="w-8 tabular-nums">{settings.voiceRate.toFixed(1)}×</span>
        </label>
      </div>
      <p className="-mt-4 text-xs text-slate-500">
        Listening in <strong>{listenLang}</strong> · Voice:{' '}
        {voice.voice ? `${voice.voice.name} (${voice.voice.lang})` : 'browser default'}
        {voice.fellBack && <span className="text-amber-700"> — no {listenLang} voice installed, using a fallback</span>}
      </p>

      {errorKey && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <span>{ERROR_TEXT[errorKey]}</span>
          {rec.error && rec.error !== 'not-allowed' && (
            <button type="button" onClick={rec.clearError} className="font-medium hover:underline">
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Mic */}
      <div className="flex flex-col items-center gap-4 py-4">
        <MicButton state={micState} onClick={onMicClick} />
        {!showTyping && (
          <button type="button" onClick={() => setTypingOpen(true)} className="text-xs text-slate-500 hover:underline">
            Type instead
          </button>
        )}
      </div>

      <Transcript
        listening={rec.listening}
        interim={rec.interim}
        pending={pending?.result ?? null}
        pendingId={pending?.id ?? 0}
        onSend={(text) => send(text, text === pending?.result.text ? pending.result.tokens : undefined)}
        onDiscard={() => setPending(null)}
      />

      {showTyping && (
        <form onSubmit={onTypedSubmit} className="flex gap-2">
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Type your doubt…"
            className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 focus:border-indigo-400 focus:outline-none"
          />
          <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            Send
          </button>
        </form>
      )}

      {/* Log */}
      {log.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Conversation</h2>
            <button type="button" onClick={() => setLog([])} className="text-xs text-slate-500 hover:underline">
              Clear
            </button>
          </div>
          <ul className="space-y-2">
            {log.map((e) =>
              e.who === 'you' ? (
                <li key={e.id} className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2 text-white">
                  <CorrectedText tokens={e.tokens} />
                  {e.meta && <div className="mt-1 text-xs text-indigo-200">{e.meta}</div>}
                </li>
              ) : (
                <li key={e.id} className="flex max-w-[85%] items-start gap-2 rounded-2xl rounded-bl-sm bg-white px-4 py-2 shadow-sm">
                  <span className="flex-1">{e.text}</span>
                  <button
                    type="button"
                    onClick={() => void tts.speak(e.text, e.lang)}
                    className="text-slate-400 hover:text-indigo-600"
                    aria-label="Play again"
                    title="Play again"
                  >
                    🔊
                  </button>
                </li>
              ),
            )}
          </ul>
        </div>
      )}
    </div>
  )
}
