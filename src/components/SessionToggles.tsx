/* Session switches next to the help style: "Do it for me" and Strict mode (see features/strictMode.ts, doItForMe.ts). */
import { Icon } from './ui.tsx'

interface SwitchChipProps {
  on: boolean
  onChange: (on: boolean) => void
  icon: string
  label: string
  hint: string
  disabled?: boolean
  /** Strict uses the error palette when on, so it reads as a rule, not a feature. */
  tone?: 'primary' | 'error'
}

function SwitchChip({ on, onChange, icon, label, hint, disabled, tone = 'primary' }: SwitchChipProps) {
  const onClass = tone === 'error' ? 'bg-error-container text-on-error-container border-error/40' : 'bg-primary-container text-on-primary-container border-primary/40'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      title={hint}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-label-sm transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
        on ? onClass : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-on-surface dark:bg-surface-container-low'
      }`}
    >
      <Icon name={icon} size={16} fill={on} />
      {label}
      <span className="sr-only">{on ? ' (on)' : ' (off)'}</span>
    </button>
  )
}

interface SessionTogglesProps {
  strict: boolean
  onStrict: (on: boolean) => void
  doItForMe: boolean
  onDoItForMe: (on: boolean) => void
  /** True once a lesson has started: switches only change before asking. */
  locked?: boolean
}

export default function SessionToggles({ strict, onStrict, doItForMe, onDoItForMe, locked }: SessionTogglesProps) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Session options">
      <SwitchChip
        on={doItForMe}
        onChange={onDoItForMe}
        icon="bolt"
        label="Do it for me"
        hint={strict ? 'Off in strict mode' : 'SOCH does the whole task, walks you through how to do it yourself, then asks one scored question'}
        disabled={locked || strict}
      />
      <SwitchChip
        on={strict}
        onChange={onStrict}
        icon="lock"
        label="Strict"
        tone="error"
        hint="No Fast mode, no code until you explain your approach out loud, hints cost points, answers are timed"
        disabled={locked}
      />
    </div>
  )
}
