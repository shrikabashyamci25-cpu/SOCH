import { useEffect, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FEATURES } from '../app/features.ts'
import type { FeatureId } from '../app/features.ts'
import { ArtTile } from '../components/Illustrations.tsx'
import type { ArtName } from '../components/Illustrations.tsx'
import LiveWaveRing from '../components/LiveWaveRing.tsx'
import { Icon } from '../components/ui.tsx'
import { providerBadge, useProvider } from '../llm/provider.ts'
import { useSettings } from '../store/settings.ts'
import StatusPill from '../voice/StatusPill.tsx'
import { recognitionLang } from '../voice/language.ts'
import { isUnclear, useSpeechRecognition } from '../voice/useSpeechRecognition.ts'

interface ModeCard {
  to: string
  art: ArtName
  title: string
  blurb: string
}

const modes: ModeCard[] = [
  { to: '/session/code', art: 'code', title: 'Code', blurb: 'Python and C doubts, with your code.' },
  { to: '/session/subject', art: 'subject', title: 'Subject', blurb: 'Maths, physics, chemistry, electrical…' },
  { to: '/viva', art: 'viva', title: 'Viva', blurb: 'Practise explaining your project.' },
  { to: '/build', art: 'build', title: 'Build a project', blurb: 'Make a website step by step.' },
]

const toolkit: { id: FeatureId; art: ArtName }[] = [
  { id: 'rubberDuck', art: 'rubberDuck' },
  { id: 'commute', art: 'commute' },
  { id: 'lectures', art: 'lectures' },
  { id: 'mastery', art: 'mastery' },
]

const GREETINGS: { text: string; lang: string }[] = [
  { text: 'Ask anything', lang: 'en' },
  { text: 'ಏನಾದ್ರೂ ಕೇಳಿ', lang: 'kn' },
  { text: 'कुछ भी पूछो', lang: 'hi' },
]

const ORB = 148

/** Home: the greeting, one big mic orb (with live transcript), the 60-second demo, modes and the toolkit. No scores or streaks. */
export default function Home() {
  const provider = useProvider()
  const demo = provider.id === 'demo'
  return (
    <div className="flex flex-col gap-12 lg:gap-16">
      <Hero demo={demo} badge={demo ? 'Demo mode · no key needed' : `${providerBadge(provider)} · live AI`} />

      <section aria-labelledby="modes-title" className="flex flex-col gap-4">
        <SectionTitle id="modes-title" kicker="Learn" title="Pick a mode" />
        <ul className="soch-stagger grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {modes.map((m, i) => (
            <li key={m.to} style={{ '--i': i } as CSSProperties}>
              <Link
                to={m.to}
                className="soch-card group flex h-full flex-col gap-4 rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-4 lg:p-card dark:border-outline-variant/70 dark:bg-surface-container-low"
              >
                <ArtTile name={m.art} size={52} className="transition-transform duration-300 group-hover:-rotate-3 group-hover:scale-105" />
                <span className="flex flex-1 flex-col gap-1">
                  <span className="font-display text-title-lg">{m.title}</span>
                  <span className="text-body-md text-on-surface-variant">{m.blurb}</span>
                </span>
                <Icon
                  name="arrow_forward"
                  size={18}
                  className="text-primary opacity-60 transition-all duration-300 group-hover:translate-x-1 group-hover:opacity-100"
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="toolkit-title" className="flex flex-col gap-4">
        <SectionTitle
          id="toolkit-title"
          kicker="Tools"
          title="Your study toolkit"
          action={
            <Link to="/tools" className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-label-lg text-primary hover:bg-primary-container/40">
              All tools
              <Icon name="chevron_right" size={18} />
            </Link>
          }
        />
        <ul className="soch-stagger grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
          {toolkit.map(({ id, art }, i) => {
            const f = FEATURES[id]
            return (
              <li key={id} style={{ '--i': i + 4 } as CSSProperties}>
                <Link
                  to={f.path}
                  className="soch-card group flex h-full items-start gap-3 rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-4 dark:bg-surface-container-low/50"
                >
                  <ArtTile name={art} size={44} className="transition-transform duration-300 group-hover:scale-105" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2 text-title-md">
                      {f.label}
                      {f.status === 'soon' && (
                        <span className="rounded-full bg-secondary-container px-2 py-0.5 text-label-sm text-on-secondary-container">Soon</span>
                      )}
                    </span>
                    <span className="text-body-md text-on-surface-variant">{f.blurb}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}

function SectionTitle({ id, kicker, title, action }: { id: string; kicker: string; title: string; action?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="flex flex-col gap-0.5">
        <span className="text-label-sm tracking-widest text-primary uppercase">{kicker}</span>
        <h2 id={id} className="font-display text-headline-md">
          {title}
        </h2>
      </div>
      {action}
    </div>
  )
}

/** Cycles the greeting through English, Kannada and Hindi (paused while listening). */
function useGreeting(paused: boolean): number {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (paused) return
    const t = window.setInterval(() => setI((n) => (n + 1) % GREETINGS.length), 3200)
    return () => window.clearInterval(t)
  }, [paused])
  return i
}

type Note = { tone: 'hint' | 'warn'; text: string } | null

function Hero({ demo, badge }: { demo: boolean; badge: string }) {
  const navigate = useNavigate()
  const settings = useSettings()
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
  const caption = rec.listening ? 'Listening… tap to stop' : blocked ? 'Type your doubt instead' : 'Tap to speak'

  return (
    <section className="relative flex flex-col items-center gap-6 pt-6 text-center lg:pt-12">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant/60 bg-surface-container-lowest/60 px-3 py-1 text-label-sm font-normal text-on-surface-variant backdrop-blur dark:bg-surface-container-low/60">
          <span className={`h-1.5 w-1.5 rounded-full ${demo ? 'bg-secondary' : 'bg-success'}`} aria-hidden />
          {badge}
        </span>
        <StatusPill />
      </div>

      <div className="flex flex-col items-center gap-3">
        <h1 className="font-display text-display-sm lg:text-display-lg" aria-label="Ask anything, in any language">
          <span aria-hidden className="block min-h-[1.2em]">
            <span key={greeting} lang={g.lang} className={`soch-swap soch-gradient-text inline-block ${g.lang !== 'en' ? 'font-indic' : ''}`}>
              {g.text}
            </span>
          </span>
          <span aria-hidden className="block text-on-surface">in any language.</span>
        </h1>
        <p className="mx-auto max-w-md text-body-lg text-pretty text-on-surface-variant">
          English, <span lang="hi">हिन्दी</span>, <span lang="kn">ಕನ್ನಡ</span>, Hinglish or Kanglish. Learn it step by step, then explain it back.
        </p>
      </div>

      <div className="flex flex-col items-center gap-3">
        <div className="relative flex items-center justify-center" style={{ width: ORB + 116, height: ORB + 116 }}>
          {!rec.listening && (
            <>
              <span aria-hidden className="soch-orb-halo soch-breathe" style={{ inset: 0 }} />
              <span
                aria-hidden
                className="soch-orbit absolute rounded-full border border-dashed border-primary/25"
                style={{ width: ORB + 72, height: ORB + 72 }}
              />
              <span aria-hidden className="absolute rounded-full border border-secondary/20" style={{ width: ORB + 112, height: ORB + 112 }} />
            </>
          )}
          <LiveWaveRing active={rec.listening} inner={ORB} reach={52} />
          <button
            type="button"
            onClick={toggle}
            aria-label={rec.listening ? 'Stop listening' : blocked ? 'Microphone unavailable: type your doubt' : 'Tap to speak: ask your doubt out loud'}
            aria-pressed={rec.listening}
            className="soch-orb relative z-10 flex items-center justify-center rounded-full focus-visible:outline-offset-8"
            style={{ width: ORB, height: ORB }}
          >
            <Icon name={rec.listening ? 'stop' : blocked ? 'mic_off' : 'mic'} size={60} fill />
          </button>
        </div>
        <span className="text-label-lg text-primary" aria-hidden>
          {caption}
        </span>

        {/* Live transcript */}
        <div className="flex min-h-6 w-full max-w-md flex-col items-center gap-2" aria-live="polite">
          {live ? (
            <p className="soch-rise w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest/70 px-4 py-3 text-body-lg text-pretty backdrop-blur dark:bg-surface-container-low/70">
              “{live}”
              {rec.listening && <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-primary align-middle" aria-hidden />}
            </p>
          ) : rec.listening ? (
            <p className="text-body-md text-on-surface-variant">Go ahead, I’m listening…</p>
          ) : null}
          {note && (
            <p className={`soch-rise text-body-md ${note.tone === 'warn' ? 'text-warning' : 'text-on-surface-variant'}`}>{note.text}</p>
          )}
          {denied && (
            <p className="text-body-md text-warning">Microphone access is blocked. Allow it in the address bar, or type your doubt.</p>
          )}
          {unsupported && <p className="text-body-md text-on-surface-variant">Voice needs Chrome. You can still type your doubt.</p>}
          {(fails >= 2 || blocked) && (
            <Link to="/session/subject" className="min-h-11 px-2 text-label-sm text-on-surface-variant underline underline-offset-4 hover:text-on-surface">
              type instead
            </Link>
          )}
        </div>
      </div>

      <Link
        to="/try"
        className="soch-btn-soft group inline-flex min-h-12 items-center gap-3 rounded-full border border-outline-variant/70 bg-surface-container-lowest/70 py-1.5 pr-5 pl-1.5 text-label-lg text-on-surface backdrop-blur hover:border-primary/60 dark:bg-surface-container-low/70"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-on-primary transition-transform duration-300 group-hover:scale-110">
          <Icon name="play_arrow" size={20} fill />
        </span>
        Try it in 60s
        <span className="font-normal text-on-surface-variant">· watch a full lesson</span>
      </Link>
    </section>
  )
}
