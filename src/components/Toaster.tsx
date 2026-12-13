import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { dismissToast, useToasts } from '../app/toast.ts'
import type { Toast, ToastTone } from '../app/toast.ts'
import { Icon } from './ui.tsx'

const ICON: Record<ToastTone, string> = { error: 'error', warning: 'warning', info: 'info', success: 'emoji_events' }
// Accent per tone: icon colour and the left edge.
const ICON_COLOR: Record<ToastTone, string> = {
  error: 'text-error',
  warning: 'text-warning',
  info: 'text-secondary',
  success: 'text-success',
}
const EDGE: Record<ToastTone, string> = {
  error: 'border-error',
  warning: 'border-warning',
  info: 'border-secondary',
  success: 'border-success',
}

/** Toast stack: top on mobile, top-right under the header on desktop (clear of the mic dock and type box). */
export default function Toaster() {
  const toasts = useToasts()
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-3 z-50 flex flex-col items-center gap-2 px-4 lg:top-20 lg:right-6 lg:left-auto lg:items-end lg:px-0"
    >
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  )
}

function ToastItem({ toast }: { toast: Toast }) {
  const navigate = useNavigate()
  const [paused, setPaused] = useState(false)

  // Auto-dismiss, paused while hovered or focused so keyboard / screen-reader users can act on it.
  useEffect(() => {
    if (!toast.durationMs || paused) return
    const t = window.setTimeout(() => dismissToast(toast.id), toast.durationMs)
    return () => window.clearTimeout(t)
  }, [toast.id, toast.durationMs, paused])

  return (
    <div
      role={toast.tone === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') dismissToast(toast.id)
      }}
      className={`soch-toast pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl border-l-4 bg-surface-container-highest p-4 text-on-surface shadow-raised lg:w-96 ${EDGE[toast.tone]}`}
    >
      <Icon name={ICON[toast.tone]} fill className={`mt-0.5 ${ICON_COLOR[toast.tone]}`} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-title-md">{toast.title}</p>
        {toast.body && <p className="text-body-md opacity-90">{toast.body}</p>}
        {toast.actions && toast.actions.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {toast.actions.map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={() => {
                  a.onClick?.()
                  if (a.to) navigate(a.to)
                  dismissToast(toast.id)
                }}
                className="min-h-9 rounded-full bg-on-surface/10 px-3 text-label-sm hover:bg-on-surface/20"
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => dismissToast(toast.id)}
        aria-label="Dismiss notification"
        className="-mt-1 -mr-1 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full hover:bg-on-surface/10"
      >
        <Icon name="close" size={18} />
      </button>
    </div>
  )
}
