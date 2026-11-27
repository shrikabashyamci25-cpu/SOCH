import { Link } from 'react-router-dom'

interface PlaceholderProps {
  title: string
  note: string
}

export default function Placeholder({ title, note }: PlaceholderProps) {
  return (
    <section>
      <Link to="/" className="text-sm text-indigo-600 hover:underline">
        ← Back to home
      </Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight">{title}</h1>
      <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-slate-500">
        <p className="font-medium text-slate-700">Coming soon</p>
        <p className="mt-1 text-sm">{note}</p>
      </div>
    </section>
  )
}
