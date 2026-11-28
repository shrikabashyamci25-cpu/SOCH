import type { ReactNode } from 'react'

interface ChatBubbleProps {
  role: 'you' | 'soch'
  children: ReactNode
  /** SOCH bubbles: replay this message's audio. */
  onReplay?: () => void
}

export default function ChatBubble({ role, children, onReplay }: ChatBubbleProps) {
  if (role === 'you') {
    return (
      <li className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2 text-white">{children}</li>
    )
  }
  return (
    <li className="flex max-w-[85%] items-start gap-2 rounded-2xl rounded-bl-sm bg-white px-4 py-2 shadow-sm ring-1 ring-slate-100">
      <span className="flex-1">{children}</span>
      {onReplay && (
        <button
          type="button"
          onClick={onReplay}
          className="-mr-1 shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
          aria-label="Play again"
          title="Play again"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M11 5 6 9H3v6h3l5 4V5z" />
            <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
          </svg>
        </button>
      )}
    </li>
  )
}
