import { useEffect, useRef } from 'react'
import { useI18n } from '../i18n/LanguageContext'
import { useOverlay } from '../ui/OverlayContext'

/**
 * Self-hosted web build (public/LumiCityRush), decompressed from the release WebGL
 * build — the same files uploaded to itch.io. itch blocks hotlinking its CDN player
 * and its public embed endpoint only serves a linking widget card, so the game is
 * served from this site instead; the itch.io page stays one click away in the bar.
 */
const GAME_URL = 'LumiCityRush/index.html'
const ITCH_PAGE_URL = 'https://trookish.itch.io/lumi-city-rush'

/**
 * In-site player window: the game runs inside this page's window instead of
 * sending the visitor away to itch.
 */
export function ItchPlayerModal() {
  const { itchOpen, closeItch } = useOverlay()
  const { t } = useI18n()
  const frameRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!itchOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) closeItch()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [itchOpen, closeItch])

  if (!itchOpen) return null

  const goFullscreen = () => {
    frameRef.current?.requestFullscreen?.().catch(() => undefined)
  }

  return (
    <div className="modal-overlay" onClick={closeItch} role="presentation">
      <div
        className="modal-window itch-window"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Lumi City Rush"
      >
        <div className="modal-bar">
          <span className="window-title">Lumi City Rush</span>
          <span className="itch-bar-actions">
            <button type="button" className="btn itch-bar-btn" onClick={goFullscreen}>
              {t('itch_fullscreen')}
            </button>
            <a href={ITCH_PAGE_URL} target="_blank" rel="noopener noreferrer" className="btn btn-primary itch-bar-btn">
              {t('itch_open_external')}
            </a>
            <button type="button" className="modal-close" onClick={closeItch} aria-label={t('case_close')}>
              ✕
            </button>
          </span>
        </div>
        <div className="itch-frame-wrap" ref={frameRef}>
          <iframe
            className="itch-frame"
            src={GAME_URL}
            title="Lumi City Rush — play on itch.io"
            allowFullScreen
            allow="fullscreen; autoplay; gamepad; keyboard-map *; accelerometer; gyroscope"
          />
        </div>
      </div>
    </div>
  )
}
