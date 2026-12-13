/**
 * Lecture Capture pipeline:
 *   audio (live recording or an uploaded file) → 16 kHz mono WAV chunks of ≤ 25 s (Sarvam's REST limit is 30 s)
 *   → /.netlify/functions/transcribe (server/transcribeProxy.ts → Sarvam, codemix) → transcript
 *   → askJson (lectureNotesPrompt) → concepts, short notes, 5 practice questions
 *   → lecturesRepo + concepts on the Mastery Map (addLectureConcepts).
 * Without a Sarvam key the student pastes notes as text; without an AI provider a simple offline
 * extractor runs, so the screen works with zero keys.
 */
import { askJson } from '../llm/ask.ts'
import { lectureNotesPrompt } from '../llm/prompts.ts'
import { addLectureConcepts, lecturesRepo, newId } from '../store/repo.ts'
import type { LectureRecord } from '../store/repo.ts'
import type { ReplyLanguage } from '../llm/types.ts'
import sample from '../demo/lecture-sample.json'

export const TRANSCRIBE_URL = '/.netlify/functions/transcribe'
export const SAMPLE_RATE = 16_000
const CHUNK_SEC = 25
/** Look for a quiet moment in the last few seconds of each chunk, so words aren't cut in half. */
const SEARCH_SEC = 3
/** Uploads longer than this would need too much memory to decode in the browser. */
export const MAX_UPLOAD_MINUTES = 90
/** Text sent to the model per call (the server proxy accepts ~20 KB). */
const TEXT_PART_CHARS = 12_000

export const SAMPLE_LECTURE = sample

// ---------- Audio → WAV chunks ----------

/** Split 16 kHz mono samples into ≤ 25 s pieces, cutting at the quietest 100 ms near each boundary. */
export function splitSamples(samples: Float32Array, rate = SAMPLE_RATE): Float32Array[] {
  const max = CHUNK_SEC * rate
  const win = Math.floor(rate / 10)
  const out: Float32Array[] = []
  let start = 0
  while (samples.length - start > max) {
    let cut = start + max
    let best = Infinity
    for (let w = start + max - SEARCH_SEC * rate; w + win <= start + max; w += win) {
      let e = 0
      for (let i = w; i < w + win; i++) e += samples[i] * samples[i]
      if (e < best) {
        best = e
        cut = w + Math.floor(win / 2)
      }
    }
    out.push(samples.subarray(start, cut))
    start = cut
  }
  if (samples.length - start > rate / 2) out.push(samples.subarray(start))
  return out
}

/** 16-bit PCM WAV. */
export function encodeWav(samples: Float32Array, rate = SAMPLE_RATE): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(buf)
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // mono
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Blob([buf], { type: 'audio/wav' })
}

/** Decode an uploaded audio file to 16 kHz mono samples. */
export async function decodeAudioFile(file: Blob): Promise<Float32Array> {
  const ctx = new AudioContext({ sampleRate: SAMPLE_RATE })
  try {
    const audio = await ctx.decodeAudioData(await file.arrayBuffer())
    if (audio.duration > MAX_UPLOAD_MINUTES * 60) throw new Error(`That recording is longer than ${MAX_UPLOAD_MINUTES} minutes. Split it into parts.`)
    if (audio.numberOfChannels === 1) return audio.getChannelData(0)
    const mono = new Float32Array(audio.length)
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const d = audio.getChannelData(c)
      for (let i = 0; i < d.length; i++) mono[i] += d[i] / audio.numberOfChannels
    }
    return mono
  } finally {
    void ctx.close()
  }
}

/**
 * Live recorder: captures the mic as 16 kHz mono PCM directly (no compressed format to decode later),
 * so even a long lecture needs only ~2 MB a minute. Uses ScriptProcessorNode: simple and works in Chrome.
 */
export interface LectureRecorder {
  stop(): Float32Array
  /** Seconds recorded so far. */
  seconds(): number
  /** Current input level 0–1 (for a level meter). */
  level(): number
  pause(): void
  resume(): void
}

export async function startRecorder(): Promise<LectureRecorder> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  })
  const ctx = new AudioContext({ sampleRate: SAMPLE_RATE })
  const source = ctx.createMediaStreamSource(stream)
  const proc = ctx.createScriptProcessor(4096, 1, 1)
  const parts: Float32Array[] = []
  let length = 0
  let lvl = 0
  let paused = false
  proc.onaudioprocess = (e) => {
    const d = e.inputBuffer.getChannelData(0)
    let peak = 0
    for (let i = 0; i < d.length; i += 16) peak = Math.max(peak, Math.abs(d[i]))
    lvl = lvl * 0.6 + peak * 0.4
    if (paused) return
    parts.push(new Float32Array(d))
    length += d.length
  }
  source.connect(proc)
  proc.connect(ctx.destination) // Chrome only runs the processor while it's connected
  return {
    stop() {
      proc.disconnect()
      source.disconnect()
      stream.getTracks().forEach((t) => t.stop())
      void ctx.close()
      const all = new Float32Array(length)
      let o = 0
      for (const p of parts) {
        all.set(p, o)
        o += p.length
      }
      return all
    },
    seconds: () => length / SAMPLE_RATE,
    level: () => Math.min(1, lvl * 1.5),
    pause: () => {
      paused = true
    },
    resume: () => {
      paused = false
    },
  }
}

// ---------- Transcription ----------

export type TranscribeErrorCode = 'no_key' | 'unavailable' | 'rate_limited' | 'failed'

export class TranscribeError extends Error {
  code: TranscribeErrorCode
  constructor(code: TranscribeErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

/** Is server-side transcription set up? (false in plain `vite` dev, where functions don't run, or without a key). */
export async function transcriptionAvailable(): Promise<boolean> {
  try {
    const res = await fetch(TRANSCRIBE_URL, { signal: AbortSignal.timeout(5000) })
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return false
    const data = (await res.json()) as { hasKey?: unknown }
    return data.hasKey === true
  } catch {
    return false
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function transcribeChunk(wav: Blob, signal?: AbortSignal): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    let res: Response
    try {
      res = await fetch(TRANSCRIBE_URL, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav, signal })
    } catch (e) {
      if (signal?.aborted) throw e
      if (attempt < 1) {
        await sleep(1500)
        continue
      }
      throw new TranscribeError('unavailable', 'Could not reach the transcription service.')
    }
    const isJson = (res.headers.get('content-type') ?? '').includes('json')
    const data = (isJson ? await res.json().catch(() => ({})) : {}) as { transcript?: unknown; error?: unknown; message?: unknown }
    if (res.ok && isJson) return typeof data.transcript === 'string' ? data.transcript.trim() : ''
    if (data.error === 'no_key') throw new TranscribeError('no_key', 'Speech-to-text is not set up on this server (no SARVAM_API_KEY).')
    if (!isJson || res.status === 404) throw new TranscribeError('unavailable', 'The transcription function is not running here.')
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      await sleep(res.status === 429 ? 5000 : 1500 * (attempt + 1))
      continue
    }
    if (res.status === 429) throw new TranscribeError('rate_limited', 'Too many requests. Wait a minute and try again.')
    throw new TranscribeError('failed', typeof data.message === 'string' ? data.message : `Transcription failed (HTTP ${res.status}).`)
  }
}

/** Transcribe long audio chunk by chunk (2 at a time, order kept). */
export async function transcribeSamples(
  samples: Float32Array,
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  const chunks = splitSamples(samples)
  if (!chunks.length) throw new TranscribeError('failed', 'The recording is empty.')
  const texts: string[] = new Array(chunks.length).fill('')
  let next = 0
  let done = 0
  onProgress(0, chunks.length)
  const worker = async () => {
    while (next < chunks.length) {
      const i = next++
      texts[i] = await transcribeChunk(encodeWav(chunks[i]), signal)
      onProgress(++done, chunks.length)
    }
  }
  await Promise.all([worker(), worker()])
  const text = texts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
  if (!text) throw new TranscribeError('failed', 'No speech was recognised in the recording.')
  return text
}

// ---------- Notes extraction ----------

export interface LectureNotes {
  concepts: string[]
  notes: string[]
  questions: string[]
  summary: string
  /** 'ai' from the model, 'sample' for the demo lecture, 'offline' from the simple keyword extractor. */
  via: 'ai' | 'sample' | 'offline'
}

const strList = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()).slice(0, max) : []

function validateNotes(raw: unknown): Omit<LectureNotes, 'via'> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out = {
    concepts: strList(o.concepts, 10).map((c) => c.slice(0, 60)),
    notes: strList(o.notes, 12),
    questions: strList(o.questions, 8),
    summary: typeof o.summary === 'string' ? o.summary.trim() : '',
  }
  if (!out.concepts.length || !out.questions.length) throw new Error('Lecture notes JSON is missing concepts or questions.')
  return out
}

/** Split long text at sentence ends into parts the proxy accepts. */
function textParts(text: string): string[] {
  const parts: string[] = []
  let rest = text.trim()
  while (rest.length > TEXT_PART_CHARS) {
    const slice = rest.slice(0, TEXT_PART_CHARS)
    const end = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('? '), slice.lastIndexOf('। '))
    const cut = end > TEXT_PART_CHARS / 2 ? end + 1 : TEXT_PART_CHARS
    parts.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
  }
  if (rest) parts.push(rest)
  return parts
}

function uniqueBy(items: string[], key: (s: string) => string): string[] {
  const seen = new Set<string>()
  return items.filter((s) => {
    const k = key(s)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

const STOP = new Set(
  'the a an and or but is are was were be been to of in on at for with as by this that these those it its we you they i he she so if then than not no yes do does did can will would should could have has had from into about over also just very what which who when where why how one two first next last okay ok now here there our your their them us all any some more most other such only same each every between up down out like get got make made use used idu adu alli nalli maadi maadona aagutte nodona hai ka ki ke ko se mein nahi kya aur bhi toh equals equal plus minus times into total always never'.split(' '),
)

/** Offline fallback: frequent two/three-word phrases become concepts, first sentences become notes. */
export function offlineNotes(text: string): Omit<LectureNotes, 'via'> {
  const sentences = text.split(/(?<=[.?!।])\s+/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 5)
  const words = text.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean)
  const counts = new Map<string, number>()
  for (let n = 2; n <= 3; n++) {
    for (let i = 0; i + n <= words.length; i++) {
      const g = words.slice(i, i + n)
      if (STOP.has(g[0]) || STOP.has(g[n - 1]) || g.some((w) => w.length < 3 && !/\d/.test(w))) continue
      const k = g.join(' ')
      counts.set(k, (counts.get(k) ?? 0) + (n === 3 ? 1.5 : 1))
    }
  }
  const concepts = uniqueBy(
    [...counts.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).map(([k]) => k),
    (k) => k.split(' ').slice(0, 2).join(' '),
  )
    .slice(0, 6)
    .map((k) => k.replace(/\b\p{L}/gu, (c) => c.toUpperCase()))
  const topics = concepts.length ? concepts : ['This lecture']
  const templates = [
    (c: string) => `Explain ${c} in your own words, as if to a friend.`,
    (c: string) => `Why does ${c} matter? Give one example.`,
    (c: string) => `What is one common mistake students make with ${c}?`,
    (c: string) => `How would you use ${c} to solve a problem?`,
    (c: string) => `What would change if ${c} did not hold?`,
  ]
  return {
    concepts: topics,
    notes: sentences.slice(0, 6),
    questions: templates.map((t, i) => t(topics[i % topics.length])),
    summary: sentences[0] ?? '',
  }
}

/** Concepts, short notes and 5 practice questions, via the app's shared LLM call (askJson). */
export async function extractNotes(title: string, transcript: string, signal?: AbortSignal): Promise<LectureNotes> {
  if (transcript.trim() === SAMPLE_LECTURE.transcript.trim()) return { ...SAMPLE_LECTURE.result, via: 'sample' }
  try {
    const parts = textParts(transcript)
    const results: Omit<LectureNotes, 'via'>[] = []
    for (const [index, text] of parts.entries()) {
      const p = lectureNotesPrompt({ title, transcript: text, part: { index, total: parts.length } })
      const res = await askJson({ prompt: p.user, system: p.system, json: true, tag: 'lectures: notes', timeoutMs: 45_000, signal }, validateNotes)
      results.push(res.data)
    }
    const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
    // With several parts, take questions round-robin so the 5 cover the whole lecture.
    const questions: string[] = []
    for (let i = 0; questions.length < 5 && i < 8; i++) for (const r of results) if (r.questions[i] && questions.length < 5) questions.push(r.questions[i])
    return {
      concepts: uniqueBy(results.flatMap((r) => r.concepts), key).slice(0, 12),
      notes: results.flatMap((r) => r.notes),
      questions,
      summary: results.map((r) => r.summary).filter(Boolean).join(' '),
      via: 'ai',
    }
  } catch (e) {
    if (signal?.aborted) throw e
    return { ...offlineNotes(transcript), via: 'offline' }
  }
}

/** Save the lecture and put its concepts on the Mastery Map (and in the revision schedule). */
export function saveLecture(input: {
  title: string
  transcript: string
  durationSec: number
  language?: ReplyLanguage
  notes: LectureNotes
  source: 'audio' | 'text'
}): LectureRecord {
  const id = newId()
  const now = Date.now()
  const conceptIds = addLectureConcepts(input.notes.concepts, id, 'subject', now)
  const rec: LectureRecord = {
    id,
    title: input.title.trim() || `Lecture, ${new Date(now).toLocaleDateString()}`,
    createdAt: now,
    durationSec: Math.round(input.durationSec),
    language: input.language ?? 'en',
    transcript: input.transcript,
    summary: input.notes.summary,
    notes: input.notes.notes,
    questions: input.notes.questions,
    conceptIds,
    source: input.source,
  }
  lecturesRepo.save(rec)
  return rec
}

/**
 * Viva from lecture notes: turns the saved lectures (newest first, up to `max`) into one document the Viva
 * examiner can read — title, summary, key concepts and notes of each. Empty string when nothing is saved.
 */
export function lectureVivaDocument(lectures: readonly LectureRecord[], conceptName: (id: string) => string | undefined, max = 5): string {
  const parts = lectures.slice(0, max).map((l) => {
    const concepts = (l.conceptIds ?? []).map(conceptName).filter((n): n is string => !!n)
    return [
      `## ${l.title || 'Untitled lecture'}`,
      l.summary ? `Summary: ${l.summary}` : '',
      concepts.length ? `Key concepts: ${concepts.join(', ')}` : '',
      l.notes?.length ? `Notes:\n${l.notes.map((n) => `- ${n}`).join('\n')}` : '',
      !l.summary && !l.notes?.length ? l.transcript.slice(0, 3000) : '',
    ]
      .filter(Boolean)
      .join('\n')
  })
  if (!parts.length) return ''
  return `# My lecture notes (viva on what was taught in class)\n\nExamine the student on the key concepts taught in these lectures.\n\n${parts.join('\n\n')}`
}
