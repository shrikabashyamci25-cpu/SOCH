import { Link, Navigate, useParams } from 'react-router-dom'
import VoiceTestPanel from '../components/VoiceTestPanel.tsx'

export type SessionMode = 'code' | 'subject'

function isSessionMode(v: string | undefined): v is SessionMode {
  return v === 'code' || v === 'subject'
}

export default function Session() {
  const { mode } = useParams()
  if (!isSessionMode(mode)) return <Navigate to="/" replace />
  return (
    <section>
      <Link to="/" className="text-sm text-indigo-600 hover:underline">
        ← Back to home
      </Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight">{mode === 'code' ? 'Code session' : 'Subject session'}</h1>
      <p className="mt-1 text-sm text-slate-500">
        Voice test panel (temporary): speak and SOCH repeats it back. Teaching steps come in a later phase.
      </p>
      <div className="mt-6">
        <VoiceTestPanel correctionMode={mode} />
      </div>
    </section>
  )
}
