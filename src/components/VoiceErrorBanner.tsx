import type { MicPermission, RecognitionError } from '../voice/useSpeechRecognition.ts'

const ERROR_TEXT: Record<RecognitionError, string> = {
  'not-allowed':
    'Microphone access is blocked. Click the 🔒 icon in the address bar, allow Microphone, then try again. You can type meanwhile.',
  unsupported: "Speech recognition isn't available in this browser. Please use Google Chrome — or type below.",
  'audio-capture': 'No microphone found. Plug one in, or type below.',
  network: 'Speech recognition needs an internet connection (Chrome processes audio online).',
  other: 'Something went wrong with the microphone. Please try again.',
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
  return (
    <div role="alert" className="flex items-start justify-between gap-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
      <span>{ERROR_TEXT[key]}</span>
      {error && !blocked && supported && (
        <button type="button" onClick={onDismiss} className="font-medium hover:underline">
          Dismiss
        </button>
      )}
    </div>
  )
}
