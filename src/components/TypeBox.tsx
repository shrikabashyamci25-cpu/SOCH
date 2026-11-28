import { useState } from 'react'
import type { FormEvent } from 'react'
import { Icon, input } from './ui.tsx'

interface TypeBoxProps {
  placeholder: string
  onSubmit: (text: string) => void
}

/** Small typed fallback — voice stays the primary input. */
export default function TypeBox({ placeholder, onSubmit }: TypeBoxProps) {
  const [text, setText] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    onSubmit(text)
    setText('')
  }
  return (
    <form onSubmit={submit} className="flex w-full gap-2">
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} className={`${input} flex-1 rounded-full`} />
      <button type="submit" aria-label="Send" className="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-primary text-on-primary">
        <Icon name="send" />
      </button>
    </form>
  )
}
