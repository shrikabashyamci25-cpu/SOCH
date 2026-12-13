import { Link } from 'react-router-dom'
import { Icon } from '../components/ui.tsx'
import { providerBadge, useProvider } from '../llm/provider.ts'

interface ModeCard {
  to: string
  icon: string
  title: string
  blurb: string
}

const modes: ModeCard[] = [
  { to: '/session/code', icon: 'code', title: 'Code', blurb: 'Python and C doubts, with your code.' },
  { to: '/session/subject', icon: 'menu_book', title: 'Subject', blurb: 'Maths, physics, chemistry, electrical…' },
  { to: '/viva', icon: 'record_voice_over', title: 'Viva', blurb: 'Practise explaining your project.' },
  { to: '/build', icon: 'construction', title: 'Build a project', blurb: 'Make a website step by step.' },
]

/** Home: one big mic, the 60-second demo, and the modes. Calm on purpose: no scores or streaks here. */
export default function Home() {
  const provider = useProvider()
  const demo = provider.id === 'demo'
  return (
    <div className="flex flex-col gap-8 lg:gap-12">
      <section className="flex flex-col items-center gap-5 pt-4 text-center lg:pt-10">
        <span className="inline-flex items-center gap-1 rounded-full bg-surface-container px-3 py-1 text-label-sm font-normal text-on-surface-variant dark:bg-surface-container-high">
          <Icon name={demo ? 'auto_awesome' : 'bolt'} size={14} />
          {demo ? 'Demo mode · no key needed' : `${providerBadge(provider)} · live AI`}
        </span>
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-display-sm text-balance lg:text-display-lg">Ask anything, in any language</h1>
          <p className="mx-auto max-w-md text-body-lg text-pretty text-on-surface-variant">
            English, हिन्दी, ಕನ್ನಡ, Hinglish or Kanglish. Learn it step by step, then explain it back.
          </p>
        </div>

        <div className="flex flex-col items-center gap-2 py-2">
          <Link
            to="/session/subject"
            state={{ listen: true }}
            aria-label="Tap to speak: ask your doubt out loud"
            className="soch-mic-ring flex h-28 w-28 items-center justify-center rounded-full bg-primary text-on-primary ring-8 ring-primary-container/60 transition-transform active:scale-95 lg:h-32 lg:w-32"
          >
            <Icon name="mic" size={48} fill />
          </Link>
          <span className="text-label-lg text-primary">Tap to speak</span>
        </div>

        <Link
          to="/try"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-outline-variant bg-surface-container-lowest px-5 text-label-lg text-on-surface transition-colors hover:border-primary/50 dark:bg-surface-container-low"
        >
          <Icon name="play_circle" size={20} className="text-primary" />
          Try it in 60s
          <span className="font-normal text-on-surface-variant">· see a full lesson</span>
        </Link>
      </section>

      <section aria-labelledby="modes-title" className="flex flex-col gap-3">
        <h2 id="modes-title" className="text-label-lg text-on-surface-variant">
          Or pick a mode
        </h2>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {modes.map((m) => (
            <li key={m.to}>
              <Link
                to={m.to}
                className="soch-card flex h-full flex-col gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 lg:p-card dark:bg-surface-container-low"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-container text-on-primary-container">
                  <Icon name={m.icon} size={22} />
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-title-md">{m.title}</span>
                  <span className="text-body-md text-on-surface-variant">{m.blurb}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
