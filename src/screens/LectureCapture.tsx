import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import FileUploadButton from '../components/FileUploadButton.tsx'
import type { LoadedFile } from '../components/FileUploadButton.tsx'
import { Banner, Card, Icon, LoadingCard, PageHeader, Pill, btn, input } from '../components/ui.tsx'
import {
  MAX_UPLOAD_MINUTES,
  SAMPLE_LECTURE,
  SAMPLE_RATE,
  TranscribeError,
  decodeAudioFile,
  extractNotes,
  saveLecture,
  startRecorder,
  transcribeSamples,
  transcriptionAvailable,
} from '../features/lecture.ts'
import type { LectureRecorder } from '../features/lecture.ts'
import { lecturesRepo, useRepoItems } from '../store/repo.ts'
import type { LectureRecord } from '../store/repo.ts'

type Phase =
  | { kind: 'start' }
  | { kind: 'recording' }
  | { kind: 'transcribing'; done: number; total: number }
  | { kind: 'review' }
  | { kind: 'extracting' }
  | { kind: 'done'; lecture: LectureRecord; via: 'ai' | 'sample' | 'offline' }

const MIN_TEXT_WORDS = 30

/** /lectures: record or upload a class → transcript (Sarvam) → concepts, notes, 5 practice questions → Mastery Map. */
export default function LectureCapture() {
  const lectures = useRepoItems(lecturesRepo)
  const [phase, setPhase] = useState<Phase>({ kind: 'start' })
  const [canTranscribe, setCanTranscribe] = useState<boolean | null>(null)
  const [title, setTitle] = useState('')
  const [transcript, setTranscript] = useState('')
  const [source, setSource] = useState<'audio' | 'text'>('text')
  const [duration, setDuration] = useState(0)
  const [error, setError] = useState('')
  const [pasteOpen, setPasteOpen] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    let live = true
    void transcriptionAvailable().then((ok) => live && setCanTranscribe(ok))
    return () => {
      live = false
      abortRef.current?.abort()
    }
  }, [])

  const reset = () => {
    abortRef.current?.abort()
    setPhase({ kind: 'start' })
    setTitle('')
    setTranscript('')
    setError('')
    setPasteOpen(false)
    setDuration(0)
  }

  const transcribe = async (samples: Float32Array) => {
    setDuration(samples.length / SAMPLE_RATE)
    setError('')
    const ac = new AbortController()
    abortRef.current = ac
    setPhase({ kind: 'transcribing', done: 0, total: 1 })
    try {
      const text = await transcribeSamples(samples, (done, total) => setPhase({ kind: 'transcribing', done, total }), ac.signal)
      setTranscript(text)
      setSource('audio')
      setPhase({ kind: 'review' })
    } catch (e) {
      if (ac.signal.aborted) return
      const msg =
        e instanceof TranscribeError
          ? e.code === 'no_key' || e.code === 'unavailable'
            ? 'Speech-to-text is not available here.'
            : e.message
          : 'Transcription failed.'
      setError(`${msg} You can paste your notes or the lecture text instead.`)
      setPasteOpen(true)
      setSource('text')
      setPhase({ kind: 'review' })
    }
  }

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''))
    if (file.type.startsWith('text/') || /\.(txt|md)$/i.test(file.name)) {
      setTranscript(await file.text())
      setSource('text')
      setPasteOpen(true)
      setPhase({ kind: 'review' })
      return
    }
    setError('')
    setPhase({ kind: 'transcribing', done: 0, total: 1 })
    try {
      await transcribe(await decodeAudioFile(file))
    } catch (err) {
      setError(err instanceof Error && err.message.includes('minutes') ? err.message : "Couldn't read that audio file. Try an MP3, M4A, WAV or WebM file.")
      setPhase({ kind: 'start' })
    }
  }

  /** Uploaded notes (.pdf / .md / .txt) fill — or, when there's already text, extend — the lecture text. */
  const onNotes = (files: LoadedFile[]) => {
    if (!title) setTitle(files[0].name.replace(/\.[^.]+$/, ''))
    const added = files.map((f) => f.text.trim()).join('\n\n')
    setTranscript((t) => (t.trim() ? `${t.trim()}\n\n${added}` : added))
    setSource('text')
    setPasteOpen(true)
    setError('')
    setPhase({ kind: 'review' })
  }

  const extract = async () => {
    const text = transcript.trim()
    if (text.split(/\s+/).length < MIN_TEXT_WORDS) {
      setError(`That's quite short. Paste at least ${MIN_TEXT_WORDS} words of the lecture or your notes.`)
      return
    }
    setError('')
    const ac = new AbortController()
    abortRef.current = ac
    setPhase({ kind: 'extracting' })
    try {
      const notes = await extractNotes(title, text, ac.signal)
      const lecture = saveLecture({ title, transcript: text, durationSec: duration, notes, source })
      setPhase({ kind: 'done', lecture, via: notes.via })
    } catch {
      if (!ac.signal.aborted) {
        setError('Something went wrong while making notes. Try again.')
        setPhase({ kind: 'review' })
      }
    }
  }

  const loadSample = () => {
    setTitle(SAMPLE_LECTURE.title)
    setTranscript(SAMPLE_LECTURE.transcript)
    setDuration(SAMPLE_LECTURE.durationSec)
    setSource('text')
    setPasteOpen(true)
    setError('')
    setPhase({ kind: 'review' })
  }

  return (
    <div className="flex flex-col gap-section lg:gap-section-lg">
      <PageHeader
        title="Lecture Capture"
        subtitle="Record a class, upload the audio, or upload your notes. SOCH writes short notes and 5 practice questions, and adds the concepts to your Mastery Map."
      />

      {(phase.kind === 'start' || phase.kind === 'recording') && (
        <StartPanel
          canTranscribe={canTranscribe}
          error={error}
          recordingOnly={phase.kind === 'recording'}
          onRecorded={(samples) => void transcribe(samples)}
          onFile={onFile}
          onNotes={onNotes}
          onPaste={() => {
            setSource('text')
            setPasteOpen(true)
            setPhase({ kind: 'review' })
          }}
          onSample={loadSample}
          onRecordingChange={(on) => setPhase(on ? { kind: 'recording' } : { kind: 'start' })}
        />
      )}

      {phase.kind === 'transcribing' && (
        <Card className="flex flex-col gap-3">
          <LoadingCard
            label={phase.total > 1 ? `Transcribing… part ${Math.min(phase.done + 1, phase.total)} of ${phase.total}` : 'Transcribing the lecture…'}
            lines={2}
          />
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container" aria-hidden>
            <span className="block h-full rounded-full bg-primary transition-[width]" style={{ width: `${(phase.done / phase.total) * 100}%` }} />
          </div>
          <div>
            <button type="button" className={btn.outline} onClick={reset}>
              Cancel
            </button>
          </div>
        </Card>
      )}

      {phase.kind === 'review' && (
        <Card className="flex flex-col gap-4">
          {error && (
            <Banner tone="warning" icon="info">
              {error}
            </Banner>
          )}
          <label className="flex flex-col gap-1 text-label-lg">
            Lecture title
            <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Physics: Ohm's law" />
          </label>
          <label className="flex flex-col gap-1 text-label-lg">
            {source === 'audio' && !pasteOpen ? 'Transcript (fix any wrong words)' : 'Lecture text or your notes'}
            <textarea
              className={`${input} min-h-56 py-3 leading-relaxed`}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Paste what the teacher said, or your class notes. English, Hindi, Kannada or mixed is fine."
            />
          </label>
          <p className="text-body-md text-on-surface-variant">{transcript.trim() ? transcript.trim().split(/\s+/).length : 0} words</p>
          <div className="flex flex-wrap items-start gap-2">
            <button type="button" className={btn.primary} onClick={() => void extract()} disabled={!transcript.trim()}>
              <Icon name="auto_awesome" size={18} />
              Make notes and questions
            </button>
            <FileUploadButton label={transcript.trim() ? 'Add another PDF' : 'Upload PDF notes'} multiple onLoaded={onNotes} />
            <button type="button" className={btn.outline} onClick={reset}>
              Start over
            </button>
          </div>
        </Card>
      )}

      {phase.kind === 'extracting' && <LoadingCard label="Finding the key concepts and writing practice questions…" lines={4} />}

      {phase.kind === 'done' && (
        <>
          {phase.via === 'offline' && (
            <Banner tone="neutral" icon="info" role="status">
              The AI wasn't reachable, so these are quick offline notes. Add a key in Settings for better ones.
            </Banner>
          )}
          <LectureView lecture={phase.lecture} expanded />
          <div className="flex flex-wrap gap-2">
            <Link to="/mastery" className={btn.tonal}>
              <Icon name="hub" size={18} />
              See it on the Mastery Map
            </Link>
            <button type="button" className={btn.outline} onClick={reset}>
              <Icon name="add" size={18} />
              Capture another lecture
            </button>
          </div>
        </>
      )}

      {lectures.length > 0 && (
        <section aria-labelledby="past-lectures" className="flex flex-col gap-3">
          <h2 id="past-lectures" className="text-title-lg">
            Your lectures
          </h2>
          <ul className="flex flex-col gap-3">
            {lectures
              .filter((l) => phase.kind !== 'done' || l.id !== phase.lecture.id)
              .map((l) => (
                <li key={l.id}>
                  <LectureView lecture={l} />
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function StartPanel(props: {
  canTranscribe: boolean | null
  error: string
  recordingOnly?: boolean
  onRecorded: (samples: Float32Array) => void
  onFile: (e: ChangeEvent<HTMLInputElement>) => void
  onNotes: (files: LoadedFile[]) => void
  onPaste: () => void
  onSample: () => void
  onRecordingChange: (on: boolean) => void
}) {
  const { canTranscribe } = props
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="flex flex-col gap-4">
        <h2 className="text-title-lg">Record or upload</h2>
        {canTranscribe === false && (
          <Banner tone="warning" icon="mic_off" role="status">
            Speech-to-text isn't set up on this server (it needs SARVAM_API_KEY). Paste your notes instead, or try the sample.
          </Banner>
        )}
        {props.error && (
          <Banner tone="error" icon="error">
            {props.error}
          </Banner>
        )}
        <Recorder disabled={canTranscribe === false} onDone={props.onRecorded} onRecordingChange={props.onRecordingChange} />
        {!props.recordingOnly && (
          <label className={`${btn.outline} cursor-pointer self-start ${canTranscribe === false ? 'pointer-events-none opacity-50' : ''}`}>
            <Icon name="upload_file" size={18} />
            Upload audio
            <input type="file" accept="audio/*,.mp3,.m4a,.wav,.webm,.ogg,.txt,.md" className="sr-only" onChange={props.onFile} disabled={canTranscribe === false} />
          </label>
        )}
        <p className="text-body-md text-on-surface-variant">
          Long lectures are fine (up to {MAX_UPLOAD_MINUTES} min): SOCH sends them in short parts. English, Hindi, Kannada and mixed speech all
          work.
        </p>
      </Card>
      {!props.recordingOnly && (
        <Card className="flex flex-col gap-4">
          <h2 className="text-title-lg">No recording?</h2>
          <p className="text-body-md text-on-surface-variant">
            Upload your class notes (.pdf, .md or .txt) or paste the lecture text. You get the same notes and questions.
          </p>
          <div className="flex flex-wrap items-start gap-2">
            <FileUploadButton label="Upload PDF notes" multiple onLoaded={props.onNotes} className={btn.primary} />
            <button type="button" className={btn.outline} onClick={props.onPaste}>
              <Icon name="description" size={18} />
              Paste notes
            </button>
            <button type="button" className={btn.outline} onClick={props.onSample}>
              <Icon name="play_circle" size={18} />
              Try a sample lecture
            </button>
          </div>
        </Card>
      )}
    </div>
  )
}

function Recorder({ disabled, onDone, onRecordingChange }: { disabled: boolean; onDone: (s: Float32Array) => void; onRecordingChange: (on: boolean) => void }) {
  const recRef = useRef<LectureRecorder | null>(null)
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'paused'>('idle')
  const [secs, setSecs] = useState(0)
  const [level, setLevel] = useState(0)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (state !== 'recording' && state !== 'paused') return
    const t = setInterval(() => {
      setSecs(recRef.current?.seconds() ?? 0)
      setLevel(recRef.current?.level() ?? 0)
    }, 200)
    return () => clearInterval(t)
  }, [state])

  // Stop the mic if the page is left mid-recording.
  useEffect(() => () => void recRef.current?.stop(), [])

  const start = async () => {
    setErr('')
    setState('starting')
    try {
      recRef.current = await startRecorder()
      setState('recording')
      onRecordingChange(true)
    } catch {
      setErr('Microphone blocked. Allow the mic in the address bar, or upload a file instead.')
      setState('idle')
    }
  }

  const stop = () => {
    const samples = recRef.current?.stop()
    recRef.current = null
    setState('idle')
    onRecordingChange(false)
    if (samples && samples.length > SAMPLE_RATE) onDone(samples)
    else setErr('That recording was too short.')
  }

  const recording = state === 'recording' || state === 'paused'
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {!recording ? (
          <button type="button" className={btn.primary} onClick={() => void start()} disabled={disabled || state === 'starting'}>
            <Icon name="mic" size={18} />
            {state === 'starting' ? 'Starting…' : 'Record lecture'}
          </button>
        ) : (
          <>
            <button type="button" className={btn.danger} onClick={stop}>
              <Icon name="stop" size={18} />
              Stop and transcribe
            </button>
            <button
              type="button"
              className={btn.outline}
              onClick={() => {
                if (state === 'paused') {
                  recRef.current?.resume()
                  setState('recording')
                } else {
                  recRef.current?.pause()
                  setState('paused')
                }
              }}
            >
              {state === 'paused' && <Icon name="play_arrow" size={18} />}
              {state === 'paused' ? 'Resume' : 'Pause'}
            </button>
          </>
        )}
        {recording && (
          <span className="flex items-center gap-2 text-title-md tabular-nums" role="timer" aria-live="off">
            <span className={`h-2.5 w-2.5 rounded-full ${state === 'paused' ? 'bg-outline' : 'bg-error soch-pulse'}`} aria-hidden />
            {formatDuration(secs)}
            {state === 'paused' && <Pill>Paused</Pill>}
          </span>
        )}
      </div>
      {recording && (
        <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-surface-container" aria-hidden>
          <span className="block h-full rounded-full bg-primary transition-[width] duration-150" style={{ width: `${state === 'paused' ? 0 : level * 100}%` }} />
        </div>
      )}
      {recording && <p className="text-body-md text-on-surface-variant">Keep this tab open while recording. Put the phone near the teacher.</p>}
      {err && (
        <p role="alert" className="text-body-md text-error">
          {err}
        </p>
      )}
    </div>
  )
}

function LectureView({ lecture: l, expanded = false }: { lecture: LectureRecord; expanded?: boolean }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(expanded)
  const [showTranscript, setShowTranscript] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const concepts = (l.conceptIds ?? []).length

  return (
    <Card className="flex flex-col gap-3">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-11 items-start justify-between gap-3 text-left">
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-title-lg">{l.title}</span>
          <span className="text-body-md text-on-surface-variant">
            {new Date(l.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
            {l.durationSec ? ` · ${formatDuration(l.durationSec)}` : ''} · {concepts} concept{concepts === 1 ? '' : 's'}
            {l.source === 'text' ? ' · from notes' : ''}
          </span>
        </span>
        <Icon name={open ? 'expand_less' : 'expand_more'} className="mt-1 shrink-0" />
      </button>

      {open && (
        <div className="flex flex-col gap-4">
          {l.summary && <p className="text-body-md text-pretty">{l.summary}</p>}

          {l.notes && l.notes.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-title-md">Short notes</h3>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-body-md">
                {l.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}

          {l.questions && l.questions.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-title-md">Practice questions</h3>
              <ol className="flex flex-col gap-2">
                {l.questions.map((q, i) => (
                  <li key={i} className="flex items-start justify-between gap-3 rounded-lg bg-surface-container-low p-3 dark:bg-surface-container">
                    <span className="text-body-md">
                      <span className="mr-2 text-label-lg text-on-surface-variant">{i + 1}.</span>
                      {q}
                    </span>
                    <button
                      type="button"
                      className={`${btn.text} shrink-0`}
                      onClick={() => navigate('/session/subject', { state: { ask: q } })}
                      aria-label={`Practise question ${i + 1} with SOCH`}
                    >
                      <Icon name="mic" size={18} />
                      Practise
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btn.text} onClick={() => setShowTranscript(!showTranscript)} aria-expanded={showTranscript}>
              <Icon name="description" size={18} />
              {showTranscript ? 'Hide transcript' : 'Show transcript'}
            </button>
            {confirmDelete ? (
              <>
                <span className="text-body-md">Delete this lecture?</span>
                <button type="button" className={btn.danger} onClick={() => lecturesRepo.remove(l.id)}>
                  Delete
                </button>
                <button type="button" className={btn.text} onClick={() => setConfirmDelete(false)}>
                  Keep
                </button>
              </>
            ) : (
              <button type="button" className={btn.text} onClick={() => setConfirmDelete(true)}>
                <Icon name="delete" size={18} />
                Delete
              </button>
            )}
          </div>
          {showTranscript && <p className="max-h-72 overflow-auto rounded-lg bg-surface-container-low p-3 text-body-md whitespace-pre-wrap dark:bg-surface-container">{l.transcript}</p>}
        </div>
      )}
    </Card>
  )
}

function formatDuration(sec: number): string {
  const s = Math.round(sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}
