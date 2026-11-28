import type { HelpStyle } from '../llm/types.ts'

interface ModeSwitchProps {
  value: HelpStyle
  onChange: (style: HelpStyle) => void
  disabled?: boolean
}

const OPTIONS: { value: HelpStyle; label: string; icon: string; hint: string }[] = [
  { value: 'learn', label: 'Learn', icon: '🧠', hint: 'You build the answer; SOCH only gives hints' },
  { value: 'copilot', label: 'Co-pilot', icon: '🤝', hint: 'SOCH solves it but leaves one key line for you' },
  { value: 'fast', label: 'Fast', icon: '⚡', hint: 'Full answer plus a quick spoken recap' },
]

/** Help style for the Do step. */
export default function ModeSwitch({ value, onChange, disabled }: ModeSwitchProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Help style"
      className={`inline-flex rounded-full border border-slate-200 bg-white p-1 shadow-sm ${disabled ? 'opacity-60' : ''}`}
    >
      {OPTIONS.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.hint}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`rounded-full px-3 py-1 text-sm font-medium transition disabled:cursor-not-allowed ${
              active ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span aria-hidden>{o.icon}</span> {o.label}
          </button>
        )
      })}
    </div>
  )
}
