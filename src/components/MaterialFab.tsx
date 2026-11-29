import { useEffect, useRef, useState } from 'react'
import { useMaterial } from '../store/material.ts'
import MaterialPanel from './MaterialPanel.tsx'
import { Icon } from './ui.tsx'

interface MaterialFabProps {
  isDemo: boolean
  /** A lesson is in progress: changes apply from the next question. */
  lessonActive: boolean
}

/**
 * Small floating "Course material" button that opens the material panel over the page:
 * a bottom sheet on phones, a popover in the corner on desktop.
 */
export default function MaterialFab({ isDemo, lessonActive }: MaterialFabProps) {
  const docs = useMaterial()
  const inUse = docs.filter((d) => d.enabled).length
  const [open, setOpen] = useState(false)
  const fabRef = useRef<HTMLButtonElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    sheetRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const close = () => {
    setOpen(false)
    fabRef.current?.focus()
  }

  return (
    <>
      <button
        ref={fabRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Course material${inUse ? `, ${inUse} in use` : ''}`}
        className="fixed top-[8.5rem] right-3 z-40 inline-flex h-12 items-center gap-2 rounded-full border border-outline-variant/50 bg-surface-container-lowest/95 pr-4 pl-3 text-label-lg text-on-surface shadow-lg backdrop-blur transition-transform hover:-translate-y-0.5 hover:border-primary/50 active:scale-95 lg:top-auto lg:right-6 lg:bottom-6 dark:bg-surface-container-low/95"
      >
        <span className="relative flex text-primary">
          <Icon name="menu_book" size={22} />
          {inUse > 0 && (
            <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-bold text-on-primary tabular-nums">
              {inUse}
            </span>
          )}
        </span>
        <span className="hidden sm:inline">Material</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50" role="presentation">
          <div className="absolute inset-0 bg-inverse-surface/30 backdrop-blur-[2px] lg:bg-transparent lg:backdrop-blur-none" onClick={close} aria-hidden />
          <div
            ref={sheetRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="material-title"
            className="soch-sheet absolute inset-x-0 bottom-0 flex max-h-[85vh] flex-col overflow-hidden rounded-t-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-2xl outline-none lg:inset-x-auto lg:right-6 lg:bottom-22 lg:max-h-[70vh] lg:w-[420px] lg:rounded-2xl dark:bg-surface-container-low"
          >
            <div className="flex items-center justify-between gap-2 border-b border-outline-variant/30 py-2 pr-2 pl-5">
              <h2 id="material-title" className="flex items-center gap-2 text-title-lg">
                <Icon name="menu_book" size={20} className="text-primary" />
                Course material
              </h2>
              <button type="button" onClick={close} aria-label="Close course material" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full hover:bg-surface-container-low dark:hover:bg-surface-container">
                <Icon name="close" size={20} />
              </button>
            </div>
            <div className="overflow-y-auto px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {lessonActive && (
                <p className="mb-3 rounded-lg bg-surface-container-low p-3 text-body-md text-on-surface-variant dark:bg-surface-container">
                  Changes apply from your next question.
                </p>
              )}
              <MaterialPanel isDemo={isDemo} />
            </div>
          </div>
        </div>
      )}
    </>
  )
}
