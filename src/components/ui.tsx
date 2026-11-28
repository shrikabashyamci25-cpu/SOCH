/* Shared design-system pieces: icon, class recipes, card. */
import type { CSSProperties, ReactNode } from 'react'

interface IconProps {
  name: string
  size?: number
  fill?: boolean
  className?: string
}

/**
 * Material Symbols Outlined icon (decorative).
 * Note: Google's icon stylesheet sets `display` on the icon class, so put show/hide utilities on a wrapper, not here.
 */
export function Icon({ name, size = 20, fill = false, className = '' }: IconProps) {
  const style: CSSProperties = { fontSize: size }
  if (fill) style.fontVariationSettings = "'FILL' 1"
  return (
    <span className={`material-symbols-outlined ${className}`} style={style} aria-hidden>
      {name}
    </span>
  )
}

const BTN = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full text-label-lg transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50'

export const btn = {
  primary: `${BTN} px-5 bg-primary text-on-primary hover:opacity-95 active:scale-[0.98]`,
  tonal: `${BTN} px-5 bg-primary-container text-on-primary-container hover:opacity-90`,
  secondary: `${BTN} px-5 bg-secondary-container text-on-secondary-container hover:opacity-90`,
  outline: `${BTN} px-5 border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low`,
  text: `${BTN} px-3 text-primary hover:bg-primary-container/40`,
  danger: `${BTN} px-5 bg-error text-on-error hover:opacity-95`,
  icon: 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-primary hover:bg-primary-container/40 disabled:opacity-50',
}

export const input =
  'w-full min-h-11 rounded-lg border border-outline-variant bg-surface-container-low px-4 text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25'

export const cardClass = 'rounded-xl border border-outline-variant/40 bg-surface-container-lowest dark:bg-surface-container-low'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`${cardClass} p-5 ${className}`}>{children}</div>
}

/** Small status / info pill. */
export function Pill({ children, tone = 'neutral', className = '' }: { children: ReactNode; tone?: Tone; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-label-sm ${TONE[tone]} ${className}`}>{children}</span>
  )
}

export type Tone = 'neutral' | 'primary' | 'secondary' | 'success' | 'warning' | 'error'

export const TONE: Record<Tone, string> = {
  neutral: 'bg-surface-container-low text-on-surface dark:bg-surface-container',
  primary: 'bg-primary-container text-on-primary-container',
  secondary: 'bg-secondary-container text-on-secondary-container',
  success: 'bg-success-container text-on-success-container',
  warning: 'bg-warning-container text-on-warning-container',
  error: 'bg-error-container text-on-error-container',
}

/** Score 4–5 success, 3 warning, 1–2 error. */
export function scoreTone(score: number): Tone {
  if (score >= 4) return 'success'
  if (score === 3) return 'warning'
  return 'error'
}

/** Inline banner: icon + text + optional action. */
export function Banner({
  tone,
  icon,
  title,
  children,
  action,
  role = 'alert',
}: {
  tone: Tone
  icon: string
  title?: string
  children?: ReactNode
  action?: ReactNode
  role?: 'alert' | 'status' | 'region'
}) {
  return (
    <div role={role} className={`flex items-start justify-between gap-3 rounded-lg p-4 ${TONE[tone]}`}>
      <div className="flex min-w-0 items-start gap-2">
        <Icon name={icon} className="mt-0.5" />
        <div className="min-w-0 text-body-md">
          {title && <p className="text-title-md">{title}</p>}
          {children}
        </div>
      </div>
      {action}
    </div>
  )
}
