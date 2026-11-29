import { useGeminiRetrying } from '../llm/geminiResilience.ts'
import { Spinner } from './ui.tsx'

/** Small "SOCH is thinking…" while Gemini is busy and SOCH is retrying or trying another model. */
export default function RetryStatus() {
  const retrying = useGeminiRetrying()
  if (!retrying) return null
  return (
    <p
      role="status"
      className="inline-flex items-center gap-2 self-start rounded-full bg-surface-container-low px-4 py-1.5 text-label-sm text-on-surface-variant dark:bg-surface-container"
    >
      <Spinner size={14} className="text-primary" />
      SOCH is thinking…
    </p>
  )
}
