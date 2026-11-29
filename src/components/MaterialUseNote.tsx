import type { MaterialUse } from '../features/useCoreLoop.ts'
import { Icon } from './ui.tsx'

/** Shows whether this lesson follows the student's course material. */
export default function MaterialUseNote({ use }: { use: MaterialUse }) {
  const text =
    use.kind === 'used'
      ? `Using your material: ${use.sources.join(', ')}`
      : use.kind === 'not-covered'
        ? "Your course material doesn't seem to cover this, so SOCH is answering generally."
        : "Demo mode can't use your course material (answers are scripted)."
  return (
    <p
      role="status"
      className={`inline-flex items-start gap-2 self-start rounded-xl px-4 py-1.5 text-label-sm ${
        use.kind === 'used' ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container-low text-on-surface-variant dark:bg-surface-container'
      }`}
    >
      <Icon name="menu_book" size={16} className="mt-px" />
      <span className="min-w-0">{text}</span>
    </p>
  )
}
