import { Link } from 'react-router-dom'

interface ModeCard {
  to: string
  emoji: string
  title: string
  blurb: string
}

const modes: ModeCard[] = [
  { to: '/session/code', emoji: '💻', title: 'Code', blurb: 'Python or C doubts. Speak it, learn it, explain it back.' },
  { to: '/session/subject', emoji: '📘', title: 'Subject', blurb: 'Maths, physics, chemistry, electrical — any topic.' },
  { to: '/viva', emoji: '🎤', title: 'Viva', blurb: 'Paste your project report. SOCH plays the examiner.' },
]

export default function Home() {
  return (
    <section>
      <h1 className="text-3xl font-bold tracking-tight">What do you want to think through today?</h1>
      <p className="mt-2 text-slate-600">Ask out loud in English, ಕನ್ನಡ, हिंदी — or mix them.</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {modes.map((m) => (
          <Link
            key={m.to}
            to={m.to}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-indigo-300 hover:shadow-md"
          >
            <div className="text-4xl" aria-hidden>
              {m.emoji}
            </div>
            <h2 className="mt-3 text-xl font-semibold">{m.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{m.blurb}</p>
          </Link>
        ))}
      </div>
    </section>
  )
}
