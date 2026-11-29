import { Icon } from './ui.tsx'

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

function SpeakingBars() {
  return (
    <span className="flex h-8 items-center gap-1" aria-hidden>
      {[
        ['h-6', 0],
        ['h-8', 150],
        ['h-5', 300],
        ['h-7', 450],
      ].map(([h, delay]) => (
        <span key={delay} className={`soch-bar block w-1.5 rounded-full bg-on-primary ${h}`} style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  )
}

function Glyph({ state }: { state: MicState }) {
  if (state === 'speaking') return <SpeakingBars />
  if (state === 'thinking') return <Icon name="hourglass_top" size={36} className="animate-pulse" />
  if (state === 'listening') return <Icon name="stop" size={38} fill />
  if (state === 'disabled') return <Icon name="mic_off" size={36} />
  return <Icon name="mic" size={38} fill />
}

/** Big round hero mic: pulse rings while listening, equaliser while SOCH speaks. */
export default function MicButton({ state, onClick, label }: MicButtonProps) {
  const caption = label ?? LABELS[state]
  const off = state === 'disabled'
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative flex items-center justify-center">
        {state === 'listening' && (
          <>
            <span className="soch-pulse absolute h-[88px] w-[88px] rounded-full bg-primary/30" aria-hidden />
            <span className="soch-pulse-late absolute h-[88px] w-[88px] rounded-full bg-primary/20" aria-hidden />
          </>
        )}
        <button
          type="button"
          onClick={onClick}
          disabled={off || state === 'thinking'}
          aria-label={caption}
          aria-pressed={state === 'listening'}
          className={`relative z-10 flex h-[88px] w-[88px] items-center justify-center rounded-full transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary active:scale-95 ${
            off
              ? 'cursor-not-allowed bg-surface-container-high text-on-surface-variant'
              : state === 'thinking'
                ? 'cursor-wait bg-primary/70 text-on-primary'
                : `soch-neon-ring bg-primary text-on-primary ${state === 'idle' ? 'ring-8 ring-primary-container/50' : ''}`
          }`}
        >
          <Glyph state={state} />
        </button>
      </div>
      <p className={`text-center text-label-sm ${off ? 'text-on-surface-variant' : 'text-primary'}`} aria-live="polite">
        {caption}
      </p>
    </div>
  )
}
