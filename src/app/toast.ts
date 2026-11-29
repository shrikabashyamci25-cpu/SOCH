/* App-wide toasts (e.g. "AI call failed, switched to Demo mode"). Rendered by <Toaster />. */
import { useSyncExternalStore } from 'react'

export type ToastTone = 'error' | 'warning' | 'info' | 'success'

export interface ToastAction {
  label: string
  /** Runs the action, then the toast closes. */
  onClick?: () => void
  /** Or navigate to an in-app route, e.g. "/settings". */
  to?: string
}

export interface Toast {
  id: number
  tone: ToastTone
  title: string
  body?: string
  actions?: ToastAction[]
  /** Auto-dismiss after this long (ms). 0 = stays until dismissed. */
  durationMs: number
}

let toasts: Toast[] = []
let nextId = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function showToast(t: Omit<Toast, 'id' | 'durationMs'> & { durationMs?: number }): number {
  const id = ++nextId
  // Same title already showing (e.g. repeated failures): replace it instead of stacking.
  toasts = [...toasts.filter((x) => x.title !== t.title), { durationMs: 10000, ...t, id }].slice(-3)
  emit()
  return id
}

export function dismissToast(id: number): void {
  toasts = toasts.filter((t) => t.id !== id)
  emit()
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useToasts(): Toast[] {
  return useSyncExternalStore(subscribe, () => toasts, () => toasts)
}
