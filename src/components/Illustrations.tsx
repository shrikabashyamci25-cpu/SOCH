/* Small hand-drawn-style SVG illustrations for mode cards, the study toolkit and empty states.
   Line art in currentColor with one marigold and one violet accent, so they follow the theme. */
import type { ReactNode } from 'react'

export type ArtName =
  | 'code'
  | 'subject'
  | 'viva'
  | 'build'
  | 'rubberDuck'
  | 'commute'
  | 'lectures'
  | 'mastery'
  | 'scheduler'
  | 'history'
  | 'lamp'

const M = 'var(--color-marigold)'
const V = 'var(--color-violet)'

const ART: Record<ArtName, ReactNode> = {
  code: (
    <>
      <rect x="6" y="9" width="36" height="28" rx="5" fill={V} fillOpacity=".16" />
      <path d="M17 18l-5 5 5 5M31 18l5 5-5 5" />
      <path d="M26 15l-4 16" stroke={M} />
      <path d="M14 42h12" strokeOpacity=".5" />
      <circle cx="38" cy="10" r="3" fill={M} stroke="none" />
    </>
  ),
  subject: (
    <>
      <path d="M24 13c-5-3-11-3-16-1v25c5-2 11-2 16 1 5-3 11-3 16-1V12c-5-2-11-2-16 1z" fill={V} fillOpacity=".16" />
      <path d="M24 13v25" />
      <path d="M11 24c2-4 4-4 6 0s4 4 6 0" stroke={M} />
      <circle cx="31" cy="22" r="3.5" stroke={M} />
      <path d="M28 30h7" strokeOpacity=".5" />
    </>
  ),
  viva: (
    <>
      <rect x="17" y="6" width="12" height="20" rx="6" fill={M} fillOpacity=".9" stroke="none" />
      <path d="M12 21a11 11 0 0 0 22 0M23 32v7M17 40h12" />
      <path d="M34 9h7a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3h-3l-3 3v-3" fill={V} fillOpacity=".22" />
      <path d="M38 13.5h2" stroke={M} />
    </>
  ),
  build: (
    <>
      <rect x="6" y="8" width="36" height="28" rx="5" fill={V} fillOpacity=".16" />
      <path d="M6 15h36" />
      <circle cx="11" cy="11.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="11.5" r="1" fill="currentColor" stroke="none" />
      <rect x="11" y="20" width="12" height="10" rx="2" fill={M} fillOpacity=".85" stroke="none" />
      <path d="M28 21h9M28 26h6" strokeOpacity=".6" />
      <path d="M30 42l4-4 4 4" stroke={M} />
    </>
  ),
  rubberDuck: (
    <>
      <path
        d="M9 30c0 6 5 10 14 10s15-4 15-11c0-3-2-5-5-5h-3a7 7 0 1 0-13-1c-4 0-8 2-8 7z"
        fill={M}
        fillOpacity=".9"
        stroke="none"
      />
      <path d="M17 23a7 7 0 1 1 13-1" />
      <circle cx="24" cy="16" r="1.3" fill="var(--color-ink)" stroke="none" />
      <path d="M30 17l5 1-5 2" fill={M} />
      <path d="M33 5h8a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3h-2l-3 3v-3" fill={V} fillOpacity=".25" />
    </>
  ),
  commute: (
    <>
      <rect x="9" y="9" width="26" height="26" rx="6" fill={V} fillOpacity=".16" />
      <path d="M9 22h26M14 35v4M30 35v4" />
      <rect x="13" y="13" width="18" height="6" rx="1.5" fill={M} fillOpacity=".85" stroke="none" />
      <circle cx="15" cy="29" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="29" cy="29" r="1.5" fill="currentColor" stroke="none" />
      <path d="M39 16c2 2 2 6 0 8M42 13c4 4 4 10 0 14" stroke={M} />
    </>
  ),
  lectures: (
    <>
      <rect x="5" y="7" width="38" height="25" rx="4" fill={V} fillOpacity=".16" />
      <path d="M11 15h14M11 21h10" strokeOpacity=".6" />
      <circle cx="33" cy="19" r="5" fill={M} stroke="none" />
      <path d="M17 32l-4 9M31 32l4 9M24 32v6" />
    </>
  ),
  mastery: (
    <>
      <path d="M14 14l10 10M34 12L24 24M24 24v13M24 24l-13 8" strokeOpacity=".55" />
      <circle cx="24" cy="24" r="5" fill={M} stroke="none" />
      <circle cx="13" cy="13" r="4" fill={V} fillOpacity=".35" />
      <circle cx="35" cy="11" r="4" fill={V} fillOpacity=".35" />
      <circle cx="24" cy="39" r="4" />
      <circle cx="10" cy="33" r="3.5" fill={M} fillOpacity=".5" />
    </>
  ),
  scheduler: (
    <>
      <rect x="6" y="10" width="30" height="28" rx="5" fill={V} fillOpacity=".16" />
      <path d="M6 18h30M14 6v7M28 6v7" />
      <circle cx="35" cy="34" r="8" fill={M} stroke="none" />
      <path d="M35 30v4l2.5 2" stroke="var(--color-ink)" />
    </>
  ),
  history: (
    <>
      <path d="M12 8h20l6 6v26a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2z" fill={V} fillOpacity=".16" />
      <path d="M32 8v6h6" />
      <path d="M16 20h14M16 26h16M16 32h9" strokeOpacity=".6" />
      <circle cx="36" cy="36" r="7" fill={M} stroke="none" />
      <path d="M33 36l2 2 4-4" stroke="var(--color-ink)" />
    </>
  ),
  lamp: (
    <>
      <path d="M15 20h18l-5-12h-8z" fill={M} fillOpacity=".9" stroke="none" />
      <path d="M24 20v14M16 40h16M24 34l-6 6M24 34l6 6" />
      <path d="M12 26l-4 3M36 26l4 3M24 24v0" stroke={M} strokeOpacity=".7" />
      <circle cx="38" cy="9" r="4" fill={V} fillOpacity=".35" />
    </>
  ),
}

/** One illustration, drawn at `size` px (decorative). */
export function Art({ name, size = 48, className = '' }: { name: ArtName; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      {ART[name]}
    </svg>
  )
}

/** Illustration on a soft glowing tile, used at the top of cards. */
export function ArtTile({ name, size = 56, className = '' }: { name: ArtName; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={`relative inline-flex shrink-0 items-center justify-center rounded-lg border border-outline-variant/60 bg-surface-container-low text-on-surface dark:bg-surface-container ${className}`}
      style={{ width: size, height: size }}
    >
      <Art name={name} size={Math.round(size * 0.72)} />
    </span>
  )
}

/** Big empty-state illustration with a halo. */
export function EmptyArt({ name }: { name: ArtName }) {
  return (
    <span className="relative inline-flex h-28 w-28 items-center justify-center rounded-full border border-outline-variant/60 bg-surface-container-low text-on-surface dark:bg-surface-container">
      <span aria-hidden className="absolute inset-3 rounded-full border border-dashed border-primary/30" />
      <Art name={name} size={64} />
    </span>
  )
}
