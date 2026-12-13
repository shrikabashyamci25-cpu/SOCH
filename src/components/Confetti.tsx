/**
 * A one-shot burst of 44 CSS confetti particles (no JS animation loop). Starts after a 900 ms delay
 * (once the score has landed) and falls for 1.7 s. Place inside a `relative` container.
 * Renders nothing under prefers-reduced-motion.
 */
import { useMemo } from 'react'
import type { CSSProperties } from 'react'

const COLOURS = ['var(--color-marigold)', 'var(--color-violet)', 'var(--color-mint)', 'var(--color-sky)', 'var(--color-coral)']
const COUNT = 44

export default function Confetti() {
  const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const bits = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => ({
        '--x': `${((i * 37) % 100) + (i % 3) * 0.7}%`,
        '--dx': `${((i * 53) % 120) - 60}px`,
        '--r': `${((i * 97) % 720) - 360}deg`,
        '--d': `${(i * 23) % 400}ms`,
        '--c': COLOURS[i % COLOURS.length],
      })),
    [],
  )
  if (reduced) return null
  return (
    <span className="soch-confetti" aria-hidden data-testid="confetti">
      {bits.map((style, i) => (
        <i key={i} style={style as CSSProperties} />
      ))}
    </span>
  )
}
