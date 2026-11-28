import type { Language } from '../store/settings.ts'
import { LANGUAGE_OPTIONS } from '../voice/language.ts'
import { Icon } from './ui.tsx'

interface LanguageChipProps {
  value: Language
  onChange: (lang: Language) => void
  /** Show short labels (Auto / EN / ಕನ್ನಡ / हिंदी) — for top bars. */
  compact?: boolean
}

export default function LanguageChip({ value, onChange, compact = false }: LanguageChipProps) {
  return (
    <label className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-outline-variant/60 bg-surface-container-low pr-3 pl-3 text-label-sm focus-within:ring-2 focus-within:ring-primary/30 dark:bg-surface-container">
      <Icon name="translate" size={16} className="text-primary" />
      <span className="sr-only">Speaking language</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as Language)}
        className="cursor-pointer bg-transparent text-on-surface focus:outline-none [&>option]:bg-surface-container-lowest"
      >
        {LANGUAGE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {compact ? o.short : o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
