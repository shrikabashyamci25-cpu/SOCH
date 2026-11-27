import type { Language } from '../store/settings.ts'
import { LANGUAGE_OPTIONS } from '../voice/language.ts'

interface LanguageChipProps {
  value: Language
  onChange: (lang: Language) => void
}

export default function LanguageChip({ value, onChange }: LanguageChipProps) {
  return (
    <label className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white py-1 pr-2 pl-3 text-sm font-medium text-slate-700 shadow-sm focus-within:ring-2 focus-within:ring-indigo-300">
      <span aria-hidden>🗣️</span>
      <span className="sr-only">Speaking language</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as Language)}
        className="cursor-pointer bg-transparent focus:outline-none"
      >
        {LANGUAGE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
