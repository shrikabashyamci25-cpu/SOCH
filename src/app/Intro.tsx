/**
 * Intro splash, once per browser session (sessionStorage "soch-intro-seen"):
 * a marigold dot pops and grows into the glossy orb, three ripple rings, "SOCH" rises letter by letter,
 * then "ಯೋಚಿಸು · सोचो · think". At 1.7 s it scales up and fades (0.5 s), then calls onDone.
 * Tap / Esc / Enter skips. Reduced motion: plain fades, done in 0.9 s.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'

const SEEN_KEY = 'soch-intro-seen'
const LETTERS = ['S', 'O', 'C', 'H']

function seen(): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1'
  } catch {
    return false
  }
}

function markSeen() {
  try {
    sessionStorage.setItem(SEEN_KEY, '1')
  } catch {
    // storage blocked: the intro may show again, that's fine
  }
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function Intro({ onDone }: { onDone: () => void }) {
  const [skip] = useState(seen)
  const [leaving, setLeaving] = useState(false)
  const doneRef = useRef(false)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  const calm = reduced()

  const finish = () => {
    if (doneRef.current) return
    doneRef.current = true
    markSeen()
    onDoneRef.current()
  }

  // Already seen this session: hand over before the first paint.
  useLayoutEffect(() => {
    if (skip) finish()
  }, [skip])

  useEffect(() => {
    if (skip) return
    const leaveAt = calm ? 600 : 1700
    const total = calm ? 900 : 2200
    const t1 = window.setTimeout(() => setLeaving(true), leaveAt)
    const t2 = window.setTimeout(finish, total)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') finish()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.removeEventListener('keydown', onKey)
    }
  }, [skip, calm])

  if (skip) return null

  const anim = (css: string): CSSProperties => (calm ? { animation: 'soch-intro-fade 0.4s ease backwards' } : { animation: css })

  return (
    <div
      role="dialog"
      aria-label="SOCH: think out loud"
      data-testid="intro"
      onClick={finish}
      className="fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center gap-7"
      style={{
        background: 'radial-gradient(60rem 40rem at 50% 40%, #1d1840, #0a0814 70%)',
        animation: leaving ? `soch-intro-out ${calm ? 0.3 : 0.5}s var(--ease-out-soft) forwards` : undefined,
      }}
    >
      <div className="relative flex items-center justify-center" style={{ width: 128, height: 128 }} aria-hidden>
        {!calm &&
          [450, 650, 850].map((d) => (
            <span key={d} className="soch-ripple" style={{ animationDelay: `${d}ms`, animationIterationCount: 1, animationDuration: '1.4s' }} />
          ))}
        <span
          className="soch-orb block rounded-full"
          style={{ width: 128, height: 128, ...anim('soch-intro-dot 0.7s var(--ease-spring) backwards') }}
        />
      </div>
      <h1 className="flex font-display text-[56px] leading-none font-bold tracking-[-2px] text-[#f1edfa]" aria-label="SOCH">
        {LETTERS.map((l, i) => (
          <span key={l} aria-hidden style={anim(`soch-intro-letter 0.5s var(--ease-out-soft) ${700 + i * 60}ms backwards`)}>
            {l}
          </span>
        ))}
      </h1>
      <p className="font-indic text-title-lg text-[#a9a1c4]" style={anim('soch-intro-fade 0.5s ease 1050ms backwards')}>
        <span lang="kn">ಯೋಚಿಸು</span> · <span lang="hi">सोचो</span> · think
      </p>
    </div>
  )
}
