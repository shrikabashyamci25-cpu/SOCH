import { useEffect, useState } from 'react'

interface ScoreRingProps {
  score: number
  max?: number
  size?: number
}

function color(score: number): string {
  if (score >= 4) return '#059669' // emerald-600
  if (score === 3) return '#d97706' // amber-600
  return '#e11d48' // rose-600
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

  const stroke = 12
  const r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r
  const offset = circumference * (1 - shown / max)

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Score ${score} out of ${max}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e2e8f0" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color(score)}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
        <span className="text-4xl font-bold tabular-nums" style={{ color: color(score) }}>
          {Math.round(shown)}
        </span>
        <span className="text-xs font-medium text-slate-500">out of {max}</span>
      </div>
    </div>
  )
}
