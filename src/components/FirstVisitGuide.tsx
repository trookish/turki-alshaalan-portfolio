import { useCallback, useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { useI18n } from '../i18n/LanguageContext'

const STORE = 'first-visit-guide'
const TIPS = ['projects', 'play'] as const
type TipId = (typeof TIPS)[number]

interface Spot {
  id: TipId
  x: number
  y: number
  w: number
  h: number
  /** Inside the open phone menu a label would cover its neighbours, so only the ring shows. */
  label: boolean
  /** The tip sits on the menu button because its real target is inside the menu. */
  viaMenu: boolean
}

const BUBBLE = 216
const EDGE = 12

function isFirstVisit(): boolean {
  try {
    return localStorage.getItem(STORE) === null
  } catch {
    // Without storage it would come back on every visit, so leave it out.
    return false
  }
}

function markSeen() {
  try {
    localStorage.setItem(STORE, 'seen')
  } catch {
    // Nothing to remember it with.
  }
}

/** The control a tip points at right now: the real one, or on phones the way to reach it. */
function locate(id: TipId): Spot | null {
  const menuOpen = document.querySelector('.hamburger.open') !== null
  const candidates = [...document.querySelectorAll<HTMLElement>(`[data-guide="${id}"]`)]
  const menuButton = document.querySelector<HTMLElement>('.hamburger')
  if (id === 'play' && !menuOpen && menuButton) candidates.push(menuButton)
  for (const el of candidates) {
    const inHeader = el.closest('.navbar') !== null
    if (menuOpen && !inHeader) continue
    const r = el.getBoundingClientRect()
    if (!r.width || r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth) continue
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    return { id, x: r.left, y: r.top, w: r.width, h: r.height, label: !menuOpen, viaMenu: el === menuButton }
  }
  return null
}

/** Points a first-time visitor at the projects and the game. Never blocks the page; gone once used or closed. */
export function FirstVisitGuide() {
  const { t, lang } = useI18n()
  const [open, setOpen] = useState<readonly TipId[]>(() => (isFirstVisit() ? TIPS : []))
  const [spots, setSpots] = useState<Spot[]>([])
  const active = open.length > 0

  const dismiss = useCallback((id: TipId) => {
    markSeen()
    setOpen((now) => now.filter((other) => other !== id))
  }, [])

  useEffect(() => {
    if (!active) return
    let frame = 0
    let settle = 0
    const measure = () => {
      frame = 0
      const next = TIPS.map(locate).filter((s): s is Spot => s !== null)
      setSpots((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next))
    }
    const queue = () => {
      frame ||= requestAnimationFrame(measure)
    }
    const onClick = (e: MouseEvent) => {
      const id = (e.target as Element | null)?.closest<HTMLElement>('[data-guide]')?.dataset.guide
      const tip = TIPS.find((other) => other === id)
      if (tip) dismiss(tip)
      // The phone menu slides, so look again once it has settled.
      queue()
      window.clearTimeout(settle)
      settle = window.setTimeout(queue, 400)
    }
    // Let the page introduce itself first.
    const start = window.setTimeout(queue, 1200)
    void document.fonts?.ready.then(() => window.setTimeout(queue, 1300))
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    window.addEventListener('pagehide', markSeen)
    document.addEventListener('click', onClick, true)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(start)
      window.clearTimeout(settle)
      window.removeEventListener('scroll', queue)
      window.removeEventListener('resize', queue)
      window.removeEventListener('pagehide', markSeen)
      document.removeEventListener('click', onClick, true)
    }
  }, [active, lang, dismiss])

  if (!active) return null

  return (
    <div className="guide" role="group" aria-label={t('guide_a11y')}>
      {spots.filter((s) => open.includes(s.id)).map((s) => {
        const center = s.x + s.w / 2
        const left = Math.min(Math.max(center - BUBBLE / 2, EDGE), document.documentElement.clientWidth - BUBBLE - EDGE)
        const bubble = { left, top: s.y + s.h + 16, width: BUBBLE, '--arrow': `${center - left}px` } as CSSProperties
        return (
          <div key={s.id} className={`guide-tip guide-${s.id}`}>
            <span className="guide-ring" aria-hidden="true" style={{ left: s.x - 4, top: s.y - 4, width: s.w + 8, height: s.h + 8 }} />
            {s.label && (
              <div className="guide-bubble" style={bubble}>
                <p>
                  <strong>{t(`guide_${s.id}_title`)}</strong>
                  {t(s.viaMenu ? 'guide_play_menu' : `guide_${s.id}_text`)}
                </p>
                <button type="button" onClick={() => dismiss(s.id)} aria-label={`${t('guide_close')}: ${t(`guide_${s.id}_title`)}`}>
                  ×
                </button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
