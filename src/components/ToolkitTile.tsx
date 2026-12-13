/**
 * Glow tile for the Home toolkit (and similar grids): raised surface, 1px inner border, an accent radial
 * glow (--glow), a duotone icon in a rounded-square badge, title + one line. Hover lifts and tilts toward
 * the cursor (max 6°, mouse only, via --rx / --ry); press scales to 0.97. Motion is off under reduced motion.
 */
import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import { Link } from 'react-router-dom'

export type DuotoneName = 'duck' | 'code' | 'subject' | 'viva' | 'build' | 'commute' | 'lectures' | 'mastery' | 'history' | 'scheduler'

/** Duotone icons: a soft filled shape (30% of the accent) under a crisp stroke in the accent. */
export function Duotone({ name, size = 28 }: { name: DuotoneName; size?: number }) {
  const soft = { fill: 'currentColor', opacity: 0.3 }
  const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const body: Record<DuotoneName, ReactNode> = {
    duck: (
      <>
        <path {...soft} d="M4 15c0 3.3 3.1 6 8 6s8-2.4 8-5.5c0-1.6-.9-2.6-2.4-3.1L15 14H8.5C6.3 14 4 13.4 4 15z" />
        <path {...line} d="M4 15c0 3.3 3.1 6 8 6s8-2.4 8-5.5c0-1.6-.9-2.6-2.4-3.1" />
        <path {...line} d="M15 13.5V9a3.5 3.5 0 1 0-7 0c0 1.7.9 3 2 4" />
        <path {...line} d="M15 8.5h3.2c.6 0 .9.6.5 1l-1.2 1.2c-.4.4-1 .6-1.5.6H15" />
        <circle cx="12.4" cy="8.2" r="0.9" fill="currentColor" />
      </>
    ),
    code: (
      <>
        <rect {...soft} x="3" y="4" width="18" height="16" rx="3" />
        <path {...line} d="M9 9l-3 3 3 3M15 9l3 3-3 3M13 7.5l-2 9" />
      </>
    ),
    subject: (
      <>
        <path {...soft} d="M4 5.5C6.5 4.5 9.5 4.5 12 6v13c-2.5-1.5-5.5-1.5-8-.5z" />
        <path {...line} d="M12 6c2.5-1.5 5.5-1.5 8-.5v13c-2.5-1-5.5-1-8 .5M12 6C9.5 4.5 6.5 4.5 4 5.5v13c2.5-1 5.5-1 8 .5M12 6v13" />
      </>
    ),
    viva: (
      <>
        <circle {...soft} cx="9" cy="8" r="4" />
        <circle {...line} cx="9" cy="8" r="3.5" />
        <path {...line} d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5M17 6.5c1 .8 1.6 2 1.6 3.5S18 12.7 17 13.5M19.5 4.5c1.6 1.4 2.5 3.3 2.5 5.5s-.9 4.1-2.5 5.5" />
      </>
    ),
    build: (
      <>
        <rect {...soft} x="3.5" y="12.5" width="7.5" height="7.5" rx="1.5" />
        <rect {...line} x="3.5" y="12.5" width="7.5" height="7.5" rx="1.5" />
        <rect {...line} x="13" y="12.5" width="7.5" height="7.5" rx="1.5" />
        <rect {...line} x="8.25" y="3.5" width="7.5" height="7.5" rx="1.5" />
      </>
    ),
    commute: (
      <>
        <rect {...soft} x="4" y="5" width="13" height="12" rx="2.5" />
        <path {...line} d="M4 13h13M6.5 17v2M14.5 17v2M4 9h13M6.5 5h8" />
        <rect {...line} x="4" y="5" width="13" height="12" rx="2.5" />
        <circle cx="7" cy="15" r="0.9" fill="currentColor" />
        <circle cx="14" cy="15" r="0.9" fill="currentColor" />
        <path {...line} d="M18 9.5a3.5 3.5 0 0 1 3.5 3.5v1.2M18.6 14.2h2.9v3h-2.9z" />
      </>
    ),
    lectures: (
      <>
        <rect {...soft} x="3" y="4" width="18" height="11" rx="2" />
        <rect {...line} x="3" y="4" width="18" height="11" rx="2" />
        <path {...line} d="M12 15v3M8 21l4-3 4 3M7 8h6M7 11h9" />
      </>
    ),
    mastery: (
      <>
        <circle {...soft} cx="12" cy="12" r="3.5" />
        <circle {...line} cx="12" cy="12" r="3" />
        <circle {...line} cx="5" cy="6" r="2" />
        <circle {...line} cx="19" cy="6" r="2" />
        <circle {...line} cx="12" cy="20.5" r="1.8" />
        <path {...line} d="M6.6 7.3l3 2.6M17.4 7.3l-3 2.6M12 15v3.7" />
      </>
    ),
    history: (
      <>
        <circle {...soft} cx="12" cy="12" r="8" />
        <path {...line} d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 4.5V8h3.5M12 7.5V12l3 2" />
      </>
    ),
    scheduler: (
      <>
        <rect {...soft} x="3.5" y="5" width="17" height="15" rx="2.5" />
        <rect {...line} x="3.5" y="5" width="17" height="15" rx="2.5" />
        <path {...line} d="M3.5 10h17M8 3v4M16 3v4M8 14h2M14 14h2" />
      </>
    ),
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      {body[name]}
    </svg>
  )
}

interface ToolkitTileProps {
  to: string
  icon: DuotoneName
  title: string
  blurb: string
  /** Accent colour (a CSS colour or var), e.g. "var(--color-marigold)". */
  glow: string
  /** Larger art on wide tiles. */
  wide?: boolean
  testId?: string
}

/** Tilt toward the cursor (mouse only). */
function tilt(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  const x = (e.clientX - r.left) / r.width - 0.5
  const y = (e.clientY - r.top) / r.height - 0.5
  el.style.setProperty('--ry', `${(x * 12).toFixed(2)}deg`)
  el.style.setProperty('--rx', `${(-y * 12).toFixed(2)}deg`)
}

function untilt(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.setProperty('--rx', '0deg')
  e.currentTarget.style.setProperty('--ry', '0deg')
}

export default function ToolkitTile({ to, icon, title, blurb, glow, wide = false, testId }: ToolkitTileProps) {
  return (
    <Link
      to={to}
      data-testid={testId}
      onPointerMove={tilt}
      onPointerLeave={untilt}
      style={{ '--glow': glow } as CSSProperties}
      className={`soch-tile flex h-full rounded-xl p-4 lg:p-5 ${wide ? 'flex-row items-center gap-4' : 'flex-col gap-3'}`}
    >
      <span className={`soch-badge flex shrink-0 items-center justify-center rounded-lg ${wide ? 'h-16 w-16' : 'h-12 w-12'}`}>
        <Duotone name={icon} size={wide ? 38 : 28} />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="font-display text-title-lg">{title}</span>
        <span className="text-body-md text-on-surface-variant">{blurb}</span>
      </span>
    </Link>
  )
}
