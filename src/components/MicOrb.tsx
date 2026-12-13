/**
 * The marigold mic sphere used everywhere SOCH listens: breathes gently (1 → 1.04, 3 s) when idle; while
 * listening it shows three ripple rings and a circular 56-bar waveform (LiveWaveRing). Speaking shows ink
 * equaliser bars, thinking the morphing dots, disabled a muted grey sphere.
 * Pass `to` for a link (e.g. Home) or `onClick` for a button.
 */
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import LiveWaveRing from './LiveWaveRing.tsx'
import { Icon, ThinkingDots } from './ui.tsx'

export type OrbState = 'idle' | 'listening' | 'speaking' | 'thinking' | 'disabled'

interface MicOrbProps {
  size: number
  state: OrbState
  label: string
  onClick?: () => void
  to?: string
  /** Router state for `to`. */
  linkState?: unknown
  /** Replaces the default glyph for the state. */
  glyph?: ReactNode
  pressed?: boolean
  testId?: string
}

function SpeakingBars({ size }: { size: number }) {
  const h = Math.round(size * 0.32)
  return (
    <span className="flex items-center gap-1" style={{ height: h }} aria-hidden>
      {[0.7, 1, 0.6, 0.85].map((k, i) => (
        <span
          key={i}
          className="soch-bar block rounded-full bg-ink"
          style={{ width: Math.max(4, Math.round(size * 0.065)), height: h * k, animationDelay: `${i * 150}ms` }}
        />
      ))}
    </span>
  )
}

export function OrbGlyph({ state, size }: { state: OrbState; size: number }) {
  const icon = Math.round(size * 0.42)
  if (state === 'speaking') return <SpeakingBars size={size} />
  if (state === 'thinking') return <ThinkingDots className={size > 120 ? 'scale-[2]' : 'scale-150'} />
  if (state === 'listening') return <Icon name="stop" size={icon} fill />
  if (state === 'disabled') return <Icon name="mic_off" size={icon} />
  return <Icon name="mic" size={icon} fill />
}

export default function MicOrb({ size, state, label, onClick, to, linkState, glyph, pressed, testId }: MicOrbProps) {
  const listening = state === 'listening'
  const off = state === 'disabled'
  const reach = Math.round(size * 0.3)
  const box = size + reach * 2
  const cls = `relative z-10 flex items-center justify-center rounded-full focus-visible:outline-offset-8 ${
    off ? 'soch-orb-muted cursor-not-allowed' : `soch-orb ${state === 'thinking' ? 'cursor-wait' : ''}`
  }`
  const style = { width: size, height: size }
  const inner = glyph ?? <OrbGlyph state={state} size={size} />
  return (
    <div className="relative flex items-center justify-center" style={{ width: box, height: box }}>
      {!off && !listening && <span aria-hidden className="soch-orb-halo soch-breathe" style={{ inset: reach * 0.6 }} />}
      {listening && (
        <span aria-hidden className="absolute" style={style}>
          {[0, 600, 1200].map((d) => (
            <span key={d} className="soch-ripple" style={{ animationDelay: `${d}ms` }} />
          ))}
        </span>
      )}
      <LiveWaveRing active={listening} inner={size} reach={reach} />
      <span className={state === 'idle' ? 'soch-orb-breathe rounded-full' : 'rounded-full'}>
        {to && !off ? (
          <Link to={to} state={linkState} aria-label={label} className={cls} style={style} data-testid={testId}>
            {inner}
          </Link>
        ) : (
          <button
            type="button"
            onClick={onClick}
            disabled={off || state === 'thinking'}
            aria-label={label}
            aria-pressed={pressed ?? listening}
            className={cls}
            style={style}
            data-testid={testId}
          >
            {inner}
          </button>
        )}
      </span>
    </div>
  )
}
