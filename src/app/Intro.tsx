import { useCallback, useEffect, useRef, useState } from 'react'
import logoUrl from '../assets/logo.svg'
import { Icon } from '../components/ui.tsx'

const FEATURES = [
  { icon: 'mic', title: 'Learn by speaking', body: "Step-by-step teaching. Interrupt anytime with “wait, why?”" },
  { icon: 'psychology', title: 'Explain it back', body: 'You explain out loud; SOCH scores your understanding.' },
  { icon: 'fact_check', title: 'Honesty check', body: 'Warns you when the AI is just agreeing with you.' },
  { icon: 'record_voice_over', title: 'Viva ready', body: 'Practise explaining your own project.' },
]

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/**
 * Full-screen intro shown once per page load (App keeps it closed while navigating inside the app).
 * Items rise in one by one; after ~5 s (2.5 s with reduced motion) it fades into the dashboard.
 * Skip button, tap anywhere, or Esc / Enter / Space to continue.
 */
export default function Intro({ onDone }: { onDone: () => void }) {
  const reduced = useRef(prefersReducedMotion()).current
  const [leaving, setLeaving] = useState(false)
  const leavingRef = useRef(false)
  const skipRef = useRef<HTMLButtonElement>(null)

  const finish = useCallback(() => {
    if (leavingRef.current) return
    leavingRef.current = true
    setLeaving(true)
    window.setTimeout(onDone, reduced ? 150 : 500)
  }, [onDone, reduced])

  useEffect(() => {
    skipRef.current?.focus({ preventScroll: true })
    const t = window.setTimeout(finish, reduced ? 2500 : 5000)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        finish()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('keydown', onKey)
    }
  }, [finish, reduced])

  // Staggered entrance: block i rises after i × 160 ms.
  const delay = (i: number) => ({ animationDelay: `${(reduced ? 60 : 160) * i}ms` })

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="intro-title"
      onClick={finish}
      className={`fixed inset-0 z-[70] flex cursor-pointer flex-col overflow-y-auto bg-surface ${leaving ? 'soch-intro-leave' : ''}`}
    >
      {/* Soft brand glow behind the logo */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[55vh] bg-[radial-gradient(ellipse_at_top,var(--color-primary-container),transparent_70%)] opacity-70"
      />
      <button
        ref={skipRef}
        type="button"
        data-intro-skip
        onClick={(e) => {
          e.stopPropagation()
          finish()
        }}
        className="absolute top-3 right-3 z-10 inline-flex min-h-11 items-center gap-1 rounded-full px-4 text-label-lg text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface sm:top-5 sm:right-5"
      >
        Skip
        <Icon name="arrow_forward" size={18} />
      </button>

      <div className="relative mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-4 px-4 pt-12 pb-6 text-center sm:gap-8 sm:px-5 sm:py-16">
        <div className="soch-intro-item" style={delay(0)}>
          <div className="flex flex-col items-center gap-2 sm:gap-3">
            <img src={logoUrl} alt="" width={96} height={96} className="h-16 w-16 drop-shadow-sm sm:h-24 sm:w-24" />
            <h1 id="intro-title" className="font-display text-[40px] leading-none font-bold tracking-tight sm:text-[64px]">
              SOCH
            </h1>
            <p className="font-display text-headline-md text-primary sm:text-headline-lg">Say it. Understand it.</p>
          </div>
        </div>

        <p className="soch-intro-item max-w-xl text-body-lg text-pretty text-on-surface-variant" style={delay(1)}>
          A voice-first AI tutor for Indian students. Ask out loud in English, Hindi, or Kannada.
        </p>

        <ul className="grid w-full grid-cols-1 gap-2 text-left sm:grid-cols-2 sm:gap-3 lg:grid-cols-4">
          {FEATURES.map((f, i) => (
            <li key={f.title} className="soch-intro-item" style={delay(2 + i)}>
              <div className="flex h-full items-start gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 py-2.5 sm:p-4 lg:flex-col dark:bg-surface-container-low">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary-container">
                  <Icon name={f.icon} size={22} />
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-title-md">{f.title}</span>
                  <span className="text-body-md text-on-surface-variant">{f.body}</span>
                </span>
              </div>
            </li>
          ))}
        </ul>

        <p className="soch-intro-item text-label-lg tracking-wide text-secondary" style={delay(6)}>
          Coding · Any subject · Projects
        </p>
        <p className="soch-intro-item text-label-sm text-on-surface-variant" style={delay(7)}>
          Tap anywhere to continue
        </p>
      </div>
    </div>
  )
}
