import type { ReactNode } from 'react'
import logoUrl from '../assets/logo.svg'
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
        <div className="soch-rise max-w-[85%] rounded-xl rounded-br-sm bg-primary p-4 text-body-lg text-pretty text-on-primary shadow-card">{children}</div>
      </li>
    )
  }
  return (
    <li className="flex justify-start">
      <div className="soch-rise flex max-w-[90%] flex-col gap-2 rounded-xl rounded-bl-sm soch-card border border-outline-variant/50 bg-surface-container-lowest p-4 dark:border-outline-variant/70 dark:bg-surface-container-low">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-label-sm text-primary">
            <img src={logoUrl} alt="" width={16} height={16} className="h-4 w-4 rounded-sm" />
            SOCH · Spoken caption
          </span>
          {onReplay && (
            <button type="button" onClick={onReplay} className={`${btn.icon} -my-2 -mr-2`} aria-label="Play again" title="Play again">
              <Icon name="volume_up" />
            </button>
          )}
        </div>
        <p className="text-body-lg text-pretty">{children}</p>
      </div>
    </li>
  )
}
