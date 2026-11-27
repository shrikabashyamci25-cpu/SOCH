import { Navigate, useParams } from 'react-router-dom'
import Placeholder from './Placeholder.tsx'

export type SessionMode = 'code' | 'subject'

function isSessionMode(v: string | undefined): v is SessionMode {
  return v === 'code' || v === 'subject'
}

export default function Session() {
  const { mode } = useParams()
  if (!isSessionMode(mode)) return <Navigate to="/" replace />
  return (
    <Placeholder
      title={mode === 'code' ? 'Code session' : 'Subject session'}
      note="Mic, live transcript, step cards, explain-back score and honesty badge will live here."
    />
  )
}
