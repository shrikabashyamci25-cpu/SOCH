import type { MicPermission, RecognitionError } from '../voice/useSpeechRecognition.ts'
import { Banner } from './ui.tsx'

const ERROR_TEXT: Record<RecognitionError, { title: string; body: string }> = {
  'not-allowed': {
    title: 'Microphone access is off',
    body: 'Click the 🔒 icon in the address bar, allow Microphone, then try again. You can type meanwhile.',
  },
  unsupported: {
    title: 'Voice input not available',
    body: "Speech recognition isn't available in this browser. Please use Google Chrome — or type below.",
  },
  'audio-capture': { title: 'No microphone found', body: 'Plug one in, or type below.' },
  network: { title: 'Offline', body: 'Speech recognition needs an internet connection (Chrome processes audio online).' },
  other: { title: 'Microphone problem', body: 'Something went wrong with the microphone. Please try again.' },
}

interface VoiceErrorBannerProps {
  supported: boolean
  error: RecognitionError | null
  permission: MicPermission
  onDismiss: () => void
}

/** Returns true when voice input can't be used at all (caller should show typing). */
export function isVoiceBlocked(supported: boolean, error: RecognitionError | null, permission: MicPermission): boolean {
  return !supported || error === 'not-allowed' || permission === 'denied'
}

export default function VoiceErrorBanner({ supported, error, permission, onDismiss }: VoiceErrorBannerProps) {
  const blocked = error === 'not-allowed' || permission === 'denied'
  const key: RecognitionError | null = !supported ? 'unsupported' : blocked ? 'not-allowed' : error
  if (!key) return null
  const t = ERROR_TEXT[key]
  return (
    <Banner
      tone="error"
      icon="mic_off"
      title={t.title}
      action={
        error && !blocked && supported ? (
          <button type="button" onClick={onDismiss} className="min-h-11 shrink-0 rounded-full bg-error px-4 text-label-sm text-on-error">
            Dismiss
          </button>
        ) : undefined
      }
    >
      <p>{t.body}</p>
    </Banner>
  )
}
