import LiveWaveRing from './LiveWaveRing.tsx'
import { Icon, ThinkingDots } from './ui.tsx'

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

const SIZE = 88

function SpeakingBars() {
  return (
    <span className="flex h-8 items-center gap-1" aria-hidden>
      {[
        ['h-6', 0],
        ['h-8', 150],
        ['h-5', 300],
        ['h-7', 450],
      ].map(([h, delay]) => (
        <span key={delay} className={`soch-bar block w-1.5 rounded-full bg-current ${h}`} style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  )
}

function Glyph({ state }: { state: MicState }) {
  if (state === 'speaking') return <SpeakingBars />
  if (state === 'thinking') return <ThinkingDots className="scale-150" />
  if (state === 'listening') return <Icon name="stop" size={36} fill />
  if (state === 'disabled') return <Icon name="mic_off" size={34} />
  return <Icon name="mic" size={38} fill />
}

/** Round hero mic (the orb): breathing glow when idle, a live voice ring while listening, equaliser while SOCH speaks. */
export default function MicButton({ state, onClick, label }: MicButtonProps) {
  const caption = label ?? LABELS[state]
  const off = state === 'disabled'
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative flex items-center justify-center" style={{ width: SIZE, height: SIZE }}>
        {!off && state === 'idle' && <span className="soch-orb-halo soch-breathe" aria-hidden />}
        <LiveWaveRing active={state === 'listening'} inner={SIZE} reach={26} />
        <button
          type="button"
          onClick={onClick}
          disabled={off || state === 'thinking'}
          aria-label={caption}
          aria-pressed={state === 'listening'}
          className={`relative z-10 flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary ${
            off
              ? 'cursor-not-allowed bg-surface-container-high text-on-surface-variant'
              : `soch-orb ${state === 'thinking' ? 'cursor-wait saturate-50' : ''}`
          }`}
          style={{ width: SIZE, height: SIZE }}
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
