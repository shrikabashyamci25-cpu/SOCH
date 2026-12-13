import { useRef, useState } from 'react'
import { ACCEPTED_FILES, DocumentError, readDocument } from '../features/viva.ts'
import { Icon, Spinner, btn } from './ui.tsx'

export interface LoadedFile {
  name: string
  text: string
}

interface FileUploadButtonProps {
  label: string
  onLoaded: (files: LoadedFile[]) => void
  /** File picker filter. Default: notes (.pdf, .md, .txt). */
  accept?: string
  multiple?: boolean
  /** File → text. Default: readDocument (PDF text, Markdown, plain text). */
  read?: (file: File) => Promise<string>
  icon?: string
  className?: string
  disabled?: boolean
}

/** A button that opens the file picker, reads the chosen file(s) as text and shows any error under itself. */
export default function FileUploadButton({
  label,
  onLoaded,
  accept = ACCEPTED_FILES,
  multiple = false,
  read = readDocument,
  icon = 'upload_file',
  className = btn.outline,
  disabled = false,
}: FileUploadButtonProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [reading, setReading] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = async (list: FileList | null) => {
    const files = Array.from(list ?? [])
    if (fileRef.current) fileRef.current.value = ''
    if (!files.length) return
    setError(null)
    const loaded: LoadedFile[] = []
    const errors: string[] = []
    for (const file of files) {
      setReading(file.name)
      try {
        const text = await read(file)
        if (text.trim()) loaded.push({ name: file.name, text })
        else errors.push(`${file.name} is empty.`)
      } catch (e) {
        errors.push(`${files.length > 1 ? `${file.name}: ` : ''}${e instanceof DocumentError ? e.message : "Couldn't read that file."}`)
      }
    }
    setReading(null)
    if (errors.length) setError(errors.join(' '))
    if (loaded.length) onLoaded(loaded)
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" onClick={() => fileRef.current?.click()} disabled={disabled || reading !== null} className={className}>
        {reading ? <Spinner size={16} className="text-primary" /> : <Icon name={icon} size={18} />}
        {reading ? 'Reading…' : label}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => void load(e.target.files)}
      />
      {error && (
        <span role="alert" className="inline-flex max-w-sm items-start gap-1 text-label-sm font-normal text-error">
          <Icon name="error" size={16} className="mt-px shrink-0" />
          {error}
        </span>
      )}
    </span>
  )
}

/** Source files a student may want SOCH to read: Python, C/C++, Java, JS/TS, plain text. */
export const CODE_FILES = '.py,.c,.h,.cpp,.hpp,.cc,.java,.js,.jsx,.ts,.tsx,.html,.css,.txt'
const MAX_CODE_BYTES = 200 * 1024

/** Read a code file as text (no PDF parsing; size-capped so it fits in a prompt). */
export async function readCodeFile(file: File): Promise<string> {
  if (file.size > MAX_CODE_BYTES) throw new DocumentError('That file is too big for SOCH to read (max 200 KB). Paste the part you need help with.')
  const text = await file.text()
  if (text.includes('\u0000')) throw new DocumentError("That doesn't look like a code file.")
  return text.replace(/\r\n/g, '\n')
}
