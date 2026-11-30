import { Link } from 'react-router-dom'
import { Icon, Pill, btn } from '../components/ui.tsx'
import { providerBadge, useProvider } from '../llm/provider.ts'

interface ModeCard {
  to: string
  icon: string
  title: string
  blurb: string
  cta: string
  /** Icon tile + link colour */
  tile: string
  accent: string
}

const modes: ModeCard[] = [
  {
    to: '/session/code',
    icon: 'code',
    title: 'Code',
    blurb: 'Python / C doubts. Speak it, learn it, explain it back.',
    cta: 'Open Code tutor',
    tile: 'bg-primary-container text-on-primary-container',
    accent: 'text-primary',
  },
  {
    to: '/session/subject',
    icon: 'menu_book',
    title: 'Subject',
    blurb: 'Maths, physics, chemistry, electrical — any topic.',
    cta: 'Open Subject tutor',
    tile: 'bg-secondary-container text-on-secondary-container',
    accent: 'text-secondary',
  },
  {
    to: '/viva',
    icon: 'record_voice_over',
    title: 'Viva',
    blurb: 'Paste your project report. SOCH plays the examiner.',
    cta: 'Open Viva practice',
    tile: 'bg-tertiary-container text-on-tertiary-container',
    accent: 'text-secondary',
  },
]

/** Sits under the Code card: build a whole project with SOCH, step by step. */
function BuildTile() {
  return (
    <Link
      to="/build"
      className="group flex items-center gap-3 rounded-xl soch-card border border-outline-variant/40 bg-surface-container-lowest px-4 py-3 transition-colors hover:bg-surface-container-low dark:bg-surface-container-low dark:hover:bg-surface-container"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary soch-glow-sm">
        <Icon name="construction" size={22} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-title-md">Build a project</span>
        <span className="text-label-sm font-normal text-on-surface-variant">
          Websites & apps — SOCH builds it and shows you exactly how, step by step.
        </span>
      </span>
      <Icon name="arrow_forward" size={20} className="text-primary" />
    </Link>
  )
}

export default function Home() {
  const provider = useProvider()
  return (
    <div className="flex flex-col gap-5 lg:gap-8">
      {/* Hero */}
      <section className="grid items-center gap-7 pt-1 lg:grid-cols-12 lg:rounded-xl lg:border lg:border-primary/20 lg:bg-primary-container/55 lg:p-7 dark:lg:border-primary/30 dark:lg:bg-primary-container/40">
        <div className="flex flex-col gap-3 lg:col-span-8 lg:gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="secondary">
              <Icon name="waving_hand" size={16} />
              Namaste! Ready to think aloud?
            </Pill>
            <Pill tone="neutral" className="text-primary">
              <Icon name={provider.id === 'demo' ? 'auto_awesome' : 'bolt'} size={16} />
              {provider.id === 'demo' ? 'Demo mode' : `${providerBadge(provider)} · live AI`}
            </Pill>
          </div>
          <h1 className="font-display text-display-sm text-balance lg:text-display-lg">Say it. Understand it.</h1>
          <p className="max-w-prose text-body-md text-pretty text-on-surface-variant lg:text-body-lg">
            Ask out loud in English, हिन्दी, ಕನ್ನಡ, Hinglish or Kanglish — like a senior sitting next to you. Then explain it back until it
            truly clicks.
          </p>
          <div className="hidden flex-wrap items-center gap-4 pt-1 lg:flex">
            <Link to="/session/code" className={`${btn.primary} min-h-12 px-7`}>
              <Icon name="mic" fill />
              Start voice session
            </Link>
            <Link to="/viva" className={`${btn.outline} min-h-12`}>
              <Icon name="record_voice_over" />
              Practice viva
            </Link>
          </div>
        </div>

        {/* Desktop mic orb */}
        <div className="hidden flex-col items-center gap-4 lg:col-span-4 lg:flex">
          <div className="relative flex h-44 w-44 items-center justify-center">
            <span className="soch-pulse absolute h-36 w-36 rounded-full bg-primary/25" aria-hidden />
            <span className="soch-pulse-late absolute h-36 w-36 rounded-full bg-secondary/20" aria-hidden />
            <Link
              to="/session/code"
              aria-label="Start speaking with SOCH"
              className="soch-neon-ring relative z-10 flex h-28 w-28 items-center justify-center rounded-full bg-primary text-on-primary ring-8 ring-surface-container-lowest/80 transition-transform hover:scale-105 active:scale-95"
            >
              <Icon name="mic" size={44} fill />
            </Link>
          </div>
          <Pill tone="neutral" className="bg-surface-container-lowest text-primary dark:bg-surface-container-low">
            “ee loop yaake slow aagthide?”
          </Pill>
        </div>
      </section>

      {/* Mode cards */}
      <section aria-label="Choose a study mode" className="flex flex-col gap-4">
        <div className="hidden flex-wrap items-baseline justify-between gap-2 lg:flex">
          <h2 className="font-display text-headline-md">Choose a mode</h2>
          <span className="text-body-md text-on-surface-variant">Speak naturally in any mix of languages</span>
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-5">
          {modes.map((m) => (
            <div key={m.to} className="flex flex-col gap-3 lg:gap-4">
              <Link
                to={m.to}
                className="group flex flex-1 items-center justify-between gap-4 rounded-xl soch-card border border-outline-variant/40 bg-surface-container-lowest p-5 transition-colors hover:bg-surface-container-low lg:flex-col lg:items-stretch lg:p-7 lg:hover:border-primary dark:bg-surface-container-low dark:hover:bg-surface-container"
              >
                <div className="flex items-start gap-4 lg:flex-col">
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg lg:h-14 lg:w-14 lg:rounded-xl ${m.tile}`}
                  >
                    <Icon name={m.icon} size={26} />
                  </span>
                  <span className="flex flex-col gap-1">
                    <span className="text-title-lg">{m.title}</span>
                    <span className="text-body-md text-balance text-on-surface-variant">{m.blurb}</span>
                  </span>
                </div>
                {/* Wrapper carries lg:hidden: the icon font's own CSS fixes the icon's display. */}
                <span className="flex text-on-surface-variant lg:hidden">
                  <Icon name="arrow_forward" size={22} />
                </span>
                <span
                  className={`hidden items-center justify-between border-t border-outline-variant/30 pt-2 text-label-sm lg:flex ${m.accent}`}
                >
                  {m.cta}
                  <Icon name="arrow_forward" size={18} />
                </span>
              </Link>
              {m.to === '/session/code' && <BuildTile />}
            </div>
          ))}
        </div>
      </section>

      {/* Mobile floating mic, above the bottom nav */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[68px] z-20 flex flex-col items-center gap-1 pb-3 lg:hidden">
        <Link
          to="/session/code"
          aria-label="Tap to speak with SOCH"
          className="soch-neon-ring pointer-events-auto flex h-[76px] w-[76px] items-center justify-center rounded-full bg-primary text-on-primary ring-8 ring-primary-container/50 transition-transform active:scale-95"
        >
          <Icon name="mic" size={34} fill />
        </Link>
        <span className="pointer-events-auto rounded-full bg-surface-container px-2 py-0.5 text-label-sm">Tap to speak</span>
      </div>
      <div className="h-32 lg:hidden" aria-hidden />
    </div>
  )
}
