import { useState } from 'react'
import type { FormEvent } from 'react'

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
    <form onSubmit={submit} className="flex gap-2">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 focus:border-indigo-400 focus:outline-none"
      />
      <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
        Send
      </button>
    </form>
  )
}
