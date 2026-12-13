/* Layout pieces shared by the task screens (Session, Viva): contextual top bar and the voice dock. */
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ThemeButton } from '../app/NavBar.tsx'
import { Icon } from './ui.tsx'

interface TaskHeaderProps {
  title: string
  subtitle?: string
  /** Right side of the first row (language chip, buttons…). */
  actions?: ReactNode
  /** Second row on mobile; inline on desktop (e.g. the style switch). */
  controls?: ReactNode
}

export function TaskHeader({ title, subtitle, actions, controls }: TaskHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-outline-variant/30 bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-page py-2 lg:flex-row lg:items-center lg:justify-between lg:gap-4 lg:px-page-lg">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1">
            <Link
              to="/"
              aria-label="Back to Home"
              className="-ml-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full hover:bg-surface-container-low dark:hover:bg-surface-container"
            >
              <Icon name="arrow_back" size={22} />
            </Link>
            <div className="flex min-w-0 flex-col lg:flex-row lg:items-center lg:gap-2">
              <h1 className="truncate text-title-md lg:shrink-0 lg:font-display lg:text-headline-md">{title}</h1>
              {subtitle && (
                <span className="truncate text-label-sm text-on-surface-variant lg:max-w-72 lg:rounded-full lg:bg-primary-container lg:px-2 lg:py-0.5 lg:text-on-primary-container">
                  {subtitle}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 lg:hidden">{actions}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap lg:gap-4">
          {controls && <div className="flex-1 lg:flex-none">{controls}</div>}
          <div className="hidden items-center gap-2 lg:flex">
            {actions}
            <ThemeButton />
          </div>
        </div>
      </div>
    </header>
  )
}

/**
 * Voice dock: fixed to the bottom on mobile, an in-flow card on desktop.
 * Pass the transcript, mic and typing pieces as children.
 */
export function MicDock({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-outline-variant/30 bg-surface/95 px-page pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur lg:sticky lg:bottom-4 lg:rounded-xl lg:border lg:border-outline-variant/40 lg:bg-surface-container-lowest lg:p-card lg:backdrop-blur-none dark:lg:bg-surface-container-low">
      <div className="mx-auto flex max-w-md flex-col items-center gap-2 lg:max-w-none">{children}</div>
    </div>
  )
}

/** Spacer so content can scroll clear of the fixed mobile dock. */
export function DockSpacer() {
  return <div className="h-56 lg:hidden" aria-hidden />
}

/** The small "type instead" link under the mic. */
export function TypeInsteadLink({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-11 px-2 text-label-sm text-on-surface-variant underline underline-offset-4 hover:text-on-surface"
    >
      type instead
    </button>
  )
}
