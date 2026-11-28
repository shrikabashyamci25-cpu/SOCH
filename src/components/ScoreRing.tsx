import { useEffect, useState } from 'react'

interface ScoreRingProps {
  score: number
  max?: number
  size?: number
}

function strokeClass(score: number): string {
  if (score >= 4) return 'stroke-success'
  if (score === 3) return 'stroke-warning'
  return 'stroke-error'
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/** Animated ring that fills to score/max while the number counts up. */
export default function ScoreRing({ score, max = 5, size = 132 }: ScoreRingProps) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? score : 0))

  useEffect(() => {
    if (prefersReducedMotion()) return
    const duration = 1100
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      setShown(eased * score)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [score])

  const stroke = Math.max(6, Math.round(size / 11))
  const r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r
  const offset = circumference * (1 - shown / max)

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Score ${score} out of ${max}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-surface-container-high" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={strokeClass(score)}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center" aria-hidden>
        <span className="font-display tabular-nums" style={{ fontSize: Math.round(size / 4.2), fontWeight: 600 }}>
          {Math.round(shown)}/{max}
        </span>
      </div>
    </div>
  )
}
