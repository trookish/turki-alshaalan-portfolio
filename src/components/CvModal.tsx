import { useEffect } from 'react'
import { useI18n } from '../i18n/LanguageContext'
import { useOverlay } from '../ui/OverlayContext'
import { profile } from '../data/profile'

/**
 * CV viewer window, opened by the CV buttons. The PDF simply scrolls inside the window.
 */
export function CvModal() {
  const { cvOpen, closeCv } = useOverlay()
  const { t } = useI18n()

  useEffect(() => {
    if (!cvOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCv()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cvOpen, closeCv])

  if (!cvOpen) return null

  return (
    <div className="modal-overlay" onClick={closeCv} role="presentation">
      <div
        className="modal-window cv-window"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cv-title"
      >
        <div className="modal-bar">
          <span id="cv-title" className="window-title">
            {t('cv_title')}
          </span>
          <button type="button" className="modal-close" onClick={closeCv} aria-label={t('case_close')}>
            ✕
          </button>
        </div>
        <iframe className="cv-frame" src={profile.cv} title={t('cv_title')} />
      </div>
    </div>
  )
}
