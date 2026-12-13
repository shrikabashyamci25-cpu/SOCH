import { Link } from 'react-router-dom'
import { FEATURES } from '../app/features.ts'
import type { FeatureId } from '../app/features.ts'
import { Icon, PageHeader, Pill, btn } from './ui.tsx'

/** Placeholder page for a tool that isn't built yet (see app/features.ts). */
export default function ComingSoon({ feature }: { feature: FeatureId }) {
  const f = FEATURES[feature]
  return (
    <div className="flex flex-col gap-section lg:gap-section-lg">
      <PageHeader title={f.label} subtitle={f.blurb} />
      <section className="flex flex-col items-center gap-4 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-card text-center lg:p-card-lg dark:bg-surface-container-low">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
          <Icon name={f.icon} size={28} />
        </span>
        <Pill tone="neutral">Coming soon</Pill>
        <p className="max-w-prose text-body-md text-on-surface-variant">
          We're still building {f.label}. Meanwhile, ask a doubt out loud and explain it back. That's where the learning happens.
        </p>
        <Link to="/" className={btn.tonal}>
          <Icon name="arrow_back" size={18} />
          Back to Home
        </Link>
      </section>
    </div>
  )
}
