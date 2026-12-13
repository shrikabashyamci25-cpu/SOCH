/* Shared design-system pieces: icon, class recipes, card. */
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'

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
  primary: `${BTN} soch-btn-solid px-5 bg-primary text-on-primary`,
  tonal: `${BTN} soch-btn-soft px-5 bg-primary-container text-on-primary-container hover:opacity-90`,
  secondary: `${BTN} soch-btn-soft px-5 bg-secondary-container text-on-secondary-container hover:opacity-90`,
  outline: `${BTN} soch-btn-soft px-5 border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low`,
  text: `${BTN} px-3 text-primary hover:bg-primary-container/40`,
  danger: `${BTN} soch-btn-solid soch-btn-danger px-5 bg-error text-on-error`,
  icon: 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-primary hover:bg-primary-container/40 disabled:opacity-50',
}

export const input =
  'w-full min-h-11 rounded-lg border border-outline-variant bg-surface-container-low px-4 text-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25'

export const cardClass = 'rounded-xl soch-card border border-outline-variant/40 bg-surface-container-lowest dark:bg-surface-container-low'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`${cardClass} p-card ${className}`}>{children}</div>
}

/** Title block at the top of every non-task page (History, Progress, Settings, Tools…). */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-display text-headline-lg text-balance">{title}</h1>
        {subtitle && <p className="max-w-prose text-body-md text-pretty text-on-surface-variant">{subtitle}</p>}
      </div>
      {actions}
    </div>
  )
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

/**
 * Arrow-key support for a role="radiogroup" of buttons (ARIA pattern): Left/Up and Right/Down move
 * and select, Home/End jump. Pair with tabIndex={active ? 0 : -1} so Tab enters the group once.
 */
export function radioGroupKeys<T>(values: readonly T[], current: T, onChange: (v: T) => void) {
  return (e: KeyboardEvent<HTMLElement>) => {
    const i = values.indexOf(current)
    let next = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % values.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + values.length) % values.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = values.length - 1
    if (next < 0) return
    e.preventDefault()
    onChange(values[next])
    const radios = e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')
    radios[next]?.focus()
  }
}

/** Small spinner (decorative; pair it with text). Stops spinning under reduced motion. */
export function Spinner({ size = 20, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={`soch-spin inline-block shrink-0 rounded-full border-2 border-current border-r-transparent ${className}`}
      style={{ width: size, height: size }}
    />
  )
}

/** Inline loading line, announced to screen readers. */
export function Loading({ label, className = '' }: { label: string; className?: string }) {
  return (
    <p role="status" className={`inline-flex items-center gap-2 text-body-md text-on-surface-variant ${className}`}>
      <Spinner size={18} className="text-primary" />
      {label}
    </p>
  )
}

/** Loading card with skeleton lines — for waits on the AI (plans, documents). */
export function LoadingCard({ label, lines = 3 }: { label: string; lines?: number }) {
  return (
    <div
      role="status"
      aria-busy
      className={`${cardClass} flex flex-col gap-4 p-5`}
    >
      <p className="flex items-center gap-3 text-body-md text-on-surface-variant">
        <Spinner className="text-primary" />
        {label}
      </p>
      <div className="flex flex-col gap-2" aria-hidden>
        <span className="h-5 w-2/3 animate-pulse rounded-full bg-surface-container-high" />
        {Array.from({ length: lines }, (_, i) => (
          <span key={i} className={`h-3 animate-pulse rounded-full bg-surface-container ${i === lines - 1 ? 'w-1/2' : 'w-full'}`} />
        ))}
      </div>
    </div>
  )
}
