import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { playUi, unlockSound } from './uiSounds'
import type { UiSound } from './uiSounds'

interface SoundValue {
  enabled: boolean
  toggle: () => void
}

const SoundContext = createContext<SoundValue | null>(null)

const INTERACTIVE = 'a, button, [role="button"], input[type="submit"]'
const HOVER_COOLDOWN_MS = 90

/** Picks the sound that says what the click does. */
function soundFor(el: Element): UiSound | null {
  // The sound switch answers for itself, and the game has its own audio.
  if (el.closest('[data-sound="none"], .game-modal')) return el.matches('.game-close') ? 'close' : null
  if (el.matches('.modal-close, .image-viewer-close, .guide-bubble button')) return 'close'
  if (el.matches('.sb-toggle, .hamburger')) return el.getAttribute('aria-expanded') === 'true' ? 'off' : 'on'
  if (el.matches('.sb-all')) return el.classList.contains('collapsed') ? 'on' : 'off'
  if (el.matches('.project-card, .cert-card, .ach-card, .play-btn, .exp-project-btn, .mention[data-opens]')) return 'open'
  if (el.matches('a[href^="#"]')) return 'nav'
  return 'tap'
}

export function SoundProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(() => localStorage.getItem('sound') !== 'false')

  useEffect(() => {
    if (!enabled) return
    let last: Element | null = null
    let lastAt = 0

    const onOver = (e: PointerEvent) => {
      // A finger has no hover; its tap already sounds.
      if (e.pointerType !== 'mouse') return
      const next = (e.target as Element | null)?.closest(INTERACTIVE) ?? null
      if (next === last) return
      last = next
      if (!next || next.closest('.game-modal')) return
      const now = performance.now()
      if (now - lastAt < HOVER_COOLDOWN_MS) return
      lastAt = now
      playUi('hover')
    }

    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest(INTERACTIVE)
      const sound = el && soundFor(el)
      if (!sound) return
      unlockSound()
      playUi(sound)
    }

    document.addEventListener('pointerover', onOver, true)
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('pointerover', onOver, true)
      document.removeEventListener('click', onClick, true)
    }
  }, [enabled])

  const toggle = useCallback(() => {
    const next = !enabled
    setEnabled(next)
    localStorage.setItem('sound', String(next))
    unlockSound()
    playUi(next ? 'on' : 'off')
  }, [enabled])

  const value = useMemo(() => ({ enabled, toggle }), [enabled, toggle])

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>
}

export function useSound(): SoundValue {
  const ctx = useContext(SoundContext)
  if (!ctx) throw new Error('useSound must be used within SoundProvider')
  return ctx
}
