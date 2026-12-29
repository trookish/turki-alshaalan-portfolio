import { useSyncExternalStore } from 'react'

/**
 * Motion follows the visitor's system setting until they choose for themselves in the status bar.
 * The result is mirrored to <html data-motion>, which is what the stylesheets read.
 */
const KEY = 'motion'
const query = window.matchMedia('(prefers-reduced-motion: reduce)')
const listeners = new Set<() => void>()
let choice: string | null = null
try {
  choice = localStorage.getItem(KEY)
} catch {
  // Storage can be blocked; the system setting still applies.
}

export const isMotionReduced = (): boolean => (choice === 'full' ? false : choice === 'reduce' ? true : query.matches)

function publish() {
  document.documentElement.dataset.motion = isMotionReduced() ? 'reduce' : 'full'
  listeners.forEach((fn) => fn())
}
query.addEventListener('change', publish)
publish()

export function onMotionChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function setMotionReduced(reduced: boolean) {
  choice = reduced ? 'reduce' : 'full'
  try {
    localStorage.setItem(KEY, choice)
  } catch {
    // Applies to this visit only.
  }
  publish()
}

export const useMotionReduced = (): boolean => useSyncExternalStore(onMotionChange, isMotionReduced)
