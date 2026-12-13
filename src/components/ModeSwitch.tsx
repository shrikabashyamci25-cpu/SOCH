import type { HelpStyle } from '../llm/types.ts'
import { radioGroupKeys } from './ui.tsx'

interface ModeSwitchProps {
  value: HelpStyle
  onChange: (style: HelpStyle) => void
  disabled?: boolean
}

const OPTIONS: { value: HelpStyle; label: string; hint: string }[] = [
  { value: 'learn', label: 'Learn', hint: 'You build the answer; SOCH only gives hints' },
  { value: 'copilot', label: 'Co-pilot', hint: 'SOCH solves it but leaves one key line for you' },
  { value: 'fast', label: 'Fast', hint: 'Full answer plus a quick spoken recap' },
]

/** Help style for the Do step: segmented Learn / Co-pilot / Fast. */
export default function ModeSwitch({ value, onChange, disabled }: ModeSwitchProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Help style"
      aria-disabled={disabled || undefined}
      onKeyDown={disabled ? undefined : radioGroupKeys(OPTIONS.map((o) => o.value), value, onChange)}
      className={`grid grid-cols-3 gap-1 rounded-full bg-surface-container-low p-1 dark:bg-surface-container ${disabled ? 'opacity-60' : ''}`}
    >
      {OPTIONS.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            title={o.hint}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`min-h-10 rounded-full px-2 text-label-sm transition-colors duration-150 disabled:cursor-not-allowed lg:px-4 ${
              active ? 'soch-selected bg-primary text-on-primary' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
