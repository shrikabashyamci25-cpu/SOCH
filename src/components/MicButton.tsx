export type MicState = 'idle' | 'listening' | 'speaking' | 'thinking' | 'disabled'

interface MicButtonProps {
  state: MicState
  onClick: () => void
  /** Overrides the default caption under the button. */
  label?: string
}

const LABELS: Record<MicState, string> = {
  idle: 'Tap to speak',
  listening: 'Listening… tap to stop',
  speaking: 'SOCH is speaking — tap to interrupt',
  thinking: 'SOCH is thinking…',
  disabled: 'Voice not available',
}

const COLORS: Record<MicState, string> = {
  idle: 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-200',
  listening: 'bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-200',
  speaking: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-200',
  thinking: 'bg-indigo-300 text-white cursor-wait',
  disabled: 'bg-slate-300 text-slate-500 cursor-not-allowed',
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-9 w-9" fill="currentColor" aria-hidden>
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  )
}

function SpeakingBars() {
  return (
    <span className="flex h-10 items-center gap-1" aria-hidden>
      {[0, 150, 300, 450].map((delay) => (
        <span key={delay} className="soch-bar block h-8 w-1.5 rounded-full bg-white" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  )
}

function ThinkingDots() {
  return (
    <span className="flex gap-1.5" aria-hidden>
      {[0, 200, 400].map((delay) => (
        <span key={delay} className="block h-2.5 w-2.5 animate-bounce rounded-full bg-white" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  )
}

function Icon({ state }: { state: MicState }) {
  if (state === 'listening') return <StopIcon />
  if (state === 'speaking') return <SpeakingBars />
  if (state === 'thinking') return <ThinkingDots />
  return <MicIcon />
}

export default function MicButton({ state, onClick, label }: MicButtonProps) {
  const caption = label ?? LABELS[state]
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative">
        {state === 'listening' && (
          <span className="absolute inset-0 animate-ping rounded-full bg-rose-400 opacity-60" aria-hidden />
        )}
        <button
          type="button"
          onClick={onClick}
          disabled={state === 'disabled' || state === 'thinking'}
          aria-label={caption}
          aria-pressed={state === 'listening'}
          className={`relative flex h-20 w-20 items-center justify-center rounded-full transition focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300 sm:h-24 sm:w-24 ${COLORS[state]}`}
        >
          <Icon state={state} />
        </button>
      </div>
      <p className="text-sm font-medium text-slate-600" aria-live="polite">
        {caption}
      </p>
    </div>
  )
}
