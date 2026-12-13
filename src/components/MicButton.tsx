import MicOrb from './MicOrb.tsx'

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

/** Round hero mic (the orb): breathing when idle, ripples + live waveform while listening, ink equaliser while SOCH speaks. */
export default function MicButton({ state, onClick, label }: MicButtonProps) {
  const caption = label ?? LABELS[state]
  const off = state === 'disabled'
  return (
    <div className="-my-5 flex flex-col items-center">
      <MicOrb size={SIZE} state={state} label={caption} onClick={onClick} testId="mic-button" />
      <p className={`-mt-4 text-center text-label-sm ${off ? 'text-on-surface-variant' : 'text-primary'}`} aria-live="polite">
        {caption}
      </p>
    </div>
  )
}
