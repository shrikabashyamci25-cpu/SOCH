import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Link, useNavigate } from 'react-router-dom'
import MicOrb from '../components/MicOrb.tsx'
import ToolkitTile from '../components/ToolkitTile.tsx'
import type { DuotoneName } from '../components/ToolkitTile.tsx'
import { Icon } from '../components/ui.tsx'
import { useStreakDays } from '../features/gamification.ts'
import { providerBadge, useProvider } from '../llm/provider.ts'
import { useSettings } from '../store/settings.ts'
import StatusPill from '../voice/StatusPill.tsx'
import { recognitionLang } from '../voice/language.ts'
import { isUnclear, useSpeechRecognition } from '../voice/useSpeechRecognition.ts'

interface Tool {
  to: string
  icon: DuotoneName
  title: string
  blurb: string
  glow: string
  /** Grid span classes (2 columns on phones, 4 on desktop). */
  span: string
  wide?: boolean
}

const TOOLS: Tool[] = [
  { to: '/rubber-duck', icon: 'duck', title: 'Rubber Duck', blurb: 'Explain your bug out loud. SOCH only asks questions.', glow: 'var(--color-marigold)', span: 'col-span-2', wide: true },
  { to: '/session/code', icon: 'code', title: 'Code', blurb: 'Python and C doubts.', glow: 'var(--color-marigold)', span: '' },
  { to: '/session/subject', icon: 'subject', title: 'Subject', blurb: 'Maths, physics, electrical…', glow: 'var(--color-sky)', span: '' },
  { to: '/viva', icon: 'viva', title: 'Viva', blurb: 'Practise explaining your project.', glow: 'var(--color-violet)', span: '' },
  { to: '/build', icon: 'build', title: 'Build a project', blurb: 'A website, step by step.', glow: 'var(--color-mint)', span: '' },
  { to: '/commute', icon: 'commute', title: 'Commute', blurb: 'Hands-free revision for the bus or metro.', glow: 'var(--color-sky)', span: 'col-span-2', wide: true },
  { to: '/lectures', icon: 'lectures', title: 'Lectures', blurb: 'Turn a class into explain-back questions.', glow: 'var(--color-coral)', span: 'col-span-1 lg:col-span-2' },
  { to: '/mastery', icon: 'mastery', title: 'Mastery map', blurb: 'What you can explain, and what’s shaky.', glow: 'var(--color-mint)', span: 'col-span-1 lg:col-span-2' },
]

const GREETINGS: { text: string; lang: string }[] = [
  { text: 'Ask anything', lang: 'en' },
  { text: 'ಏನಾದ್ರೂ ಕೇಳಿ', lang: 'kn' },
  { text: 'कुछ भी पूछो', lang: 'hi' },
]

const ORB = 180

/** Home: engine + streak, the cycling greeting, one big mic orb (live transcript), "Try it in 60s", the toolkit. */
export default function Home() {
  const provider = useProvider()
  const demo = provider.id === 'demo'
  const reduce = useReducedMotion()
  return (
    <div className="flex flex-col gap-12 lg:gap-16">
      <Hero demo={demo} engine={demo ? 'Demo engine' : `${providerBadge(provider)} · live`} />

      <section aria-labelledby="toolkit-title" className="flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-label-sm tracking-widest text-primary uppercase">Learn by talking</span>
            <h2 id="toolkit-title" className="font-display text-headline-md">
              Your study toolkit
            </h2>
          </div>
          <Link
            to="/tools"
            data-testid="home-all-tools"
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-label-lg text-primary hover:bg-primary-container/40"
          >
            All tools
            <Icon name="chevron_right" size={18} />
          </Link>
        </div>
        <motion.ul
          className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
          initial={reduce ? false : 'hidden'}
          animate="show"
          variants={{ show: { transition: { staggerChildren: 0.05, delayChildren: 0.1 } } }}
        >
          {TOOLS.map((t) => (
            <motion.li
              key={t.to}
              className={t.span}
              variants={{ hidden: { opacity: 0, scale: 0.9 }, show: { opacity: 1, scale: 1, transition: { type: 'spring', stiffness: 380, damping: 26 } } }}
            >
              <ToolkitTile {...t} testId={`tile-${t.to.replace(/\W+/g, '-').replace(/^-|-$/g, '')}`} />
            </motion.li>
          ))}
        </motion.ul>
      </section>
    </div>
  )
}

/** Cycles the greeting (English → Kannada → Hindi) every 2.5 s, paused while listening. */
function useGreeting(paused: boolean): number {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (paused) return
    const t = window.setInterval(() => setI((n) => (n + 1) % GREETINGS.length), 2500)
    return () => window.clearInterval(t)
  }, [paused])
  return i
}

function StreakPill() {
  const days = useStreakDays()
  const scale = 0.85 + (Math.min(days, 10) / 10) * 0.55
  return (
    <span
      data-testid="streak-pill"
      className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant/60 bg-surface-container-lowest/60 py-1 pr-3 pl-2 text-label-sm text-on-surface backdrop-blur dark:bg-surface-container-low/60"
      title={days ? `${days}-day streak` : 'Start a streak today'}
    >
      <span aria-hidden className={days ? 'soch-flame' : 'opacity-50 grayscale'} style={{ '--flame': scale } as CSSProperties}>
        🔥
      </span>
      {days ? `${days}-day streak` : 'Start a streak'}
    </span>
  )
}

type Note = { tone: 'hint' | 'warn'; text: string } | null

function Hero({ demo, engine }: { demo: boolean; engine: string }) {
  const navigate = useNavigate()
  const settings = useSettings()
  const reduce = useReducedMotion()
  const [note, setNote] = useState<Note>(null)
  const [fails, setFails] = useState(0)
  const [heard, setHeard] = useState('')

  const rec = useSpeechRecognition({
    lang: recognitionLang(settings.language),
    onResult: (r) => {
      setHeard(r.transcript)
      if (isUnclear(r)) {
        setFails((n) => n + 1)
        setNote({ tone: 'warn', text: "Sorry, it's a bit noisy. Can you say that again, closer to the mic?" })
        return
      }
      // Hand the doubt to a Subject lesson, which corrects terms and starts teaching.
      navigate('/session/subject', { state: { ask: r.transcript } })
    },
    onSilence: () => setNote({ tone: 'hint', text: 'Take your time. Tap the mic when you’re ready.' }),
  })

  const greeting = useGreeting(rec.listening)
  const g = GREETINGS[greeting]
  const denied = rec.error === 'not-allowed' || rec.permission === 'denied'
  const unsupported = !rec.supported
  const blocked = denied || unsupported

  const toggle = () => {
    if (blocked) return navigate('/session/subject')
    if (rec.listening) return rec.stop()
    setNote(null)
    setHeard('')
    rec.start()
  }

  const live = rec.listening ? rec.interim : heard
  const caption = rec.listening ? 'Listening… tap to stop' : blocked ? 'Type your doubt instead' : 'Tap and speak · any language'

  return (
    <section className="relative flex flex-col items-center gap-6 pt-4 text-center lg:pt-10">
      <div className="flex flex-col items-center gap-3">
        <span className="text-label-sm tracking-[0.2em] text-primary uppercase">Think out loud</span>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            data-testid="engine-pill"
            className="inline-flex items-center gap-2 rounded-full border border-outline-variant/60 bg-surface-container-lowest/60 px-3 py-1 text-label-sm text-on-surface-variant backdrop-blur dark:bg-surface-container-low/60"
          >
            <span className={`h-2 w-2 rounded-full ${demo ? 'bg-secondary' : 'soch-pulse-dot bg-mint'}`} aria-hidden />
            {engine}
          </span>
          <StreakPill />
        </div>
      </div>

      <h1 className="font-display text-display-sm lg:text-display-lg" aria-label="Ask anything, in any language">
        <span aria-hidden className="relative block h-[1.3em]">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={greeting}
              lang={g.lang}
              className={`soch-gradient-text inline-block ${g.lang !== 'en' ? 'font-indic' : ''}`}
              initial={reduce ? { opacity: 0 } : { opacity: 0, filter: 'blur(10px)', y: 10 }}
              animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, filter: 'blur(10px)', y: -10 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              {g.text}
            </motion.span>
          </AnimatePresence>
        </span>
        <span aria-hidden className="block text-on-surface">
          in any language.
        </span>
      </h1>

      <div className="flex flex-col items-center">
        <MicOrb
          size={ORB}
          state={blocked ? 'disabled' : rec.listening ? 'listening' : 'idle'}
          label={rec.listening ? 'Stop listening' : blocked ? 'Microphone unavailable: type your doubt' : 'Tap and speak: ask your doubt out loud, in any language'}
          onClick={toggle}
          testId="home-mic"
        />
        <span className="-mt-6 text-label-lg text-primary" aria-hidden>
          {caption}
        </span>

        {/* Live transcript */}
        <div className="mt-3 flex min-h-6 w-full max-w-md flex-col items-center gap-2" aria-live="polite">
          {live ? (
            <p className="soch-rise w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest/70 px-4 py-3 text-body-lg text-pretty backdrop-blur dark:bg-surface-container-low/70">
              “{live}”
              {rec.listening && <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-primary align-middle" aria-hidden />}
            </p>
          ) : rec.listening ? (
            <p className="text-body-md text-on-surface-variant">Go ahead, I’m listening…</p>
          ) : null}
          {note && <p className={`soch-rise text-body-md ${note.tone === 'warn' ? 'text-warning' : 'text-on-surface-variant'}`}>{note.text}</p>}
          {denied && <p className="text-body-md text-warning">Microphone access is blocked. Allow it in the address bar, or type your doubt.</p>}
          {unsupported && <p className="text-body-md text-on-surface-variant">Voice needs Chrome. You can still type your doubt.</p>}
          {(fails >= 2 || blocked) && (
            <Link
              to="/session/subject"
              data-testid="home-type-instead"
              className="min-h-11 px-2 text-label-sm text-on-surface-variant underline underline-offset-4 hover:text-on-surface"
            >
              type instead
            </Link>
          )}
        </div>
      </div>

      <Link
        to="/try"
        data-testid="try-60s"
        className="soch-shimmer-pill soch-btn-soft group inline-flex min-h-12 items-center gap-3 rounded-full bg-surface-container-lowest/80 py-1.5 pr-5 pl-1.5 text-label-lg text-on-surface backdrop-blur dark:bg-surface-container-low/80"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-on-primary transition-transform duration-300 group-hover:scale-110">
          <Icon name="play_arrow" size={20} fill />
        </span>
        Try it in 60s
        <span className="font-normal text-on-surface-variant">· watch a full lesson</span>
      </Link>

      <StatusPill />
    </section>
  )
}
