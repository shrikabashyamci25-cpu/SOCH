import type { ReactNode } from 'react'
import { Icon, btn } from './ui.tsx'

interface ChatBubbleProps {
  role: 'you' | 'soch'
  children: ReactNode
  /** SOCH bubbles: replay this message's audio. */
  onReplay?: () => void
}

export default function ChatBubble({ role, children, onReplay }: ChatBubbleProps) {
  if (role === 'you') {
    return (
      <li className="flex justify-end">
        <div data-testid="bubble-you" className="soch-bubble-in soch-bubble-you max-w-[85%] rounded-xl rounded-br-sm p-4 text-body-lg text-pretty">
          {children}
        </div>
      </li>
    )
  }
  return (
    <li className="flex justify-start">
      <div data-testid="bubble-soch" className="soch-bubble-in soch-bubble-soch flex max-w-[90%] flex-col gap-2 rounded-xl rounded-bl-sm p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-label-sm text-primary">
            <span aria-hidden className="soch-orb block h-3.5 w-3.5 rounded-full" />
            SOCH · Spoken caption
          </span>
          {onReplay && (
            <button type="button" onClick={onReplay} data-testid="bubble-replay" className={`${btn.icon} -my-2 -mr-2`} aria-label="Play again" title="Play again">
              <Icon name="volume_up" />
            </button>
          )}
        </div>
        <p className="text-body-lg text-pretty">{children}</p>
      </div>
    </li>
  )
}
