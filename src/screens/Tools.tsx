import { Link } from 'react-router-dom'
import { FEATURES, TOOL_ORDER } from '../app/features.ts'
import { Icon, PageHeader, Pill } from '../components/ui.tsx'

/** /tools — every tool beyond the Home modes (the sidebar shows the same list on desktop). */
export default function Tools() {
  return (
    <div className="flex flex-col gap-section lg:gap-section-lg">
      <PageHeader title="Tools" subtitle="More ways to learn with your voice." />
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TOOL_ORDER.map((id) => {
          const f = FEATURES[id]
          return (
            <li key={id}>
              <Link
                to={f.path}
                className="soch-card flex h-full items-start gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 dark:bg-surface-container-low"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container text-primary dark:bg-surface-container-high">
                  <Icon name={f.icon} size={22} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-center gap-2 text-title-md">
                    {f.label}
                    {f.status === 'soon' && <Pill className="px-2 py-0">Soon</Pill>}
                  </span>
                  <span className="text-body-md text-on-surface-variant">{f.blurb}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
