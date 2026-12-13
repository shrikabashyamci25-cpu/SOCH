import { Link } from 'react-router-dom'
import { FEATURES } from '../app/features.ts'
import type { FeatureId } from '../app/features.ts'
import { EmptyArt } from './Illustrations.tsx'
import type { ArtName } from './Illustrations.tsx'
import { EmptyState, Icon, PageHeader, btn } from './ui.tsx'

const ART: Partial<Record<FeatureId, ArtName>> = {
  mastery: 'mastery',
  scheduler: 'scheduler',
  lectures: 'lectures',
  rubberDuck: 'rubberDuck',
  commute: 'commute',
  viva: 'viva',
  history: 'history',
}

/** Placeholder page for a tool that isn't built yet (see app/features.ts). */
export default function ComingSoon({ feature }: { feature: FeatureId }) {
  const f = FEATURES[feature]
  return (
    <div className="flex flex-col gap-section lg:gap-section-lg">
      <PageHeader title={f.label} subtitle={f.blurb} />
      <EmptyState
        art={<EmptyArt name={ART[feature] ?? 'lamp'} />}
        title="Being built, quietly"
        action={
          <>
            <Link to="/" className={btn.primary}>
              <Icon name="mic" size={18} fill />
              Ask a doubt
            </Link>
            <Link to="/tools" className={btn.outline}>
              All tools
            </Link>
          </>
        }
      >
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-secondary-container px-3 py-1 text-label-sm text-on-secondary-container">
          <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden />
          Coming soon
        </span>
        <p>
          We're still building {f.label}. Meanwhile, ask a doubt out loud and explain it back. That's where the learning happens.
        </p>
      </EmptyState>
    </div>
  )
}
