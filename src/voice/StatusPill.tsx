/**
 * Small pill showing which voice engine and which AI engine are active, e.g. "🎙 Sarvam · ✨ Gemini".
 * Before anything happened it shows what would be used; after a call it shows what actually was
 * (with a warning tone when that call had to fall back). Shown on Home, Session and Commute Mode.
 */
import { useSettings } from '../store/settings.ts'
import { useServerStatus } from '../llm/serverHealth.ts'
import { ASK_PROVIDER_LABEL, expectedAskProvider, useLastAsk } from '../llm/ask.ts'
import { Icon, TONE } from '../components/ui.tsx'
import { useSarvamStatus } from './sarvam.ts'
import { VOICE_ENGINE_LABEL, expectedListenEngine, expectedSpeakEngine, useVoiceStatus } from './voice.ts'
import type { VoiceEngine } from './voice.ts'

export interface StatusPillProps {
  /** Hide the AI half (voice-only screens). */
  voiceOnly?: boolean
  className?: string
}

export default function StatusPill({ voiceOnly = false, className = '' }: StatusPillProps) {
  // Subscriptions so the pill re-renders when health checks, settings or calls change what's active.
  useSarvamStatus()
  useServerStatus()
  useSettings()
  const voice = useVoiceStatus()
  const recorded = useLastAsk()
  // A call made with no AI set up at all (Demo mode) isn't a failure: show the expected "Demo" instead.
  const lastAsk = recorded && !(recorded.offline && !recorded.attempts.length) ? recorded : null

  const speakEngine: VoiceEngine = voice.lastSpeak?.engine ?? expectedSpeakEngine()
  const listenEngine: VoiceEngine = voice.lastListen?.engine ?? expectedListenEngine()
  const voiceFellBack = !!(voice.lastSpeak?.fellBack || voice.lastListen?.fellBack)
  const voiceLabel =
    speakEngine === listenEngine || listenEngine === 'none'
      ? VOICE_ENGINE_LABEL[speakEngine]
      : `${VOICE_ENGINE_LABEL[speakEngine]} / ${VOICE_ENGINE_LABEL[listenEngine]}`

  const expected = expectedAskProvider()
  const aiLabel = lastAsk ? ASK_PROVIDER_LABEL[lastAsk.provider] : expected.label === 'Connecting…' ? expected.label : ASK_PROVIDER_LABEL[expected.id]
  const aiTrouble = !!lastAsk && (lastAsk.fellBack || lastAsk.offline)

  const tone = voiceFellBack || (!voiceOnly && aiTrouble) ? TONE.warning : TONE.neutral
  const title = [
    `Voice: ${VOICE_ENGINE_LABEL[speakEngine]} speaks, ${VOICE_ENGINE_LABEL[listenEngine]} listens`,
    voice.lastSpeak ? `last speech ${voice.lastSpeak.ms} ms${voice.lastSpeak.fellBack ? ' (fell back)' : ''}` : '',
    voiceOnly ? '' : `AI: ${lastAsk ? `${lastAsk.label}${lastAsk.model ? ` (${lastAsk.model})` : ''}, ${lastAsk.ms} ms` : expected.label}`,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <span
      role="status"
      aria-live="polite"
      title={title}
      className={`inline-flex min-h-8 items-center gap-2 rounded-full px-3 py-1 text-label-sm ${tone} ${className}`}
    >
      <span className="inline-flex items-center gap-1">
        <Icon name={voice.speaking ? 'graphic_eq' : voice.listening ? 'mic' : 'record_voice_over'} size={16} />
        <span className="sr-only">Voice:</span>
        {voiceLabel}
      </span>
      {!voiceOnly && (
        <>
          <span aria-hidden="true" className="opacity-50">
            ·
          </span>
          <span className="inline-flex items-center gap-1">
            <Icon name="auto_awesome" size={16} />
            <span className="sr-only">AI:</span>
            {aiLabel}
          </span>
        </>
      )}
    </span>
  )
}
