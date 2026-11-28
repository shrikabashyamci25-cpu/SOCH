import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'soch-theme'
const listeners = new Set<() => void>()

function read(): Theme {
  try {
    return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

let current: Theme = read()

export function toggleTheme(): void {
  current = current === 'dark' ? 'light' : 'dark'
  try {
    document.documentElement.classList.toggle('dark', current === 'dark')
    localStorage.setItem(STORAGE_KEY, current)
  } catch {
    // storage blocked — theme still applies for this page view
  }
  listeners.forEach((l) => l())
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => current, () => current)
}
