import { useEffect } from 'react'
import { useI18n } from '../i18n/LanguageContext'
import { useOverlay } from '../ui/OverlayContext'
import { PlateCalculator } from './PlateCalculator'

/**
 * The dedicated plate-calculator window, opened by "Test it out" beside the case-study
 * link. One job only: the plate, its inputs, and the estimate — no case-study tabs,
 * galleries or notes around it.
 */
export function PlateTestModal() {
  const { plateTestOpen, closePlateTest } = useOverlay()
  const { t } = useI18n()

  useEffect(() => {
    if (!plateTestOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePlateTest()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [plateTestOpen, closePlateTest])

  if (!plateTestOpen) return null

  return (
    <div className="modal-overlay" onClick={closePlateTest} role="presentation">
      <div
        className="modal-window plate-test-window"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="plate-test-title"
      >
        <div className="modal-bar">
          <span className="window-title">{t('plate_test_title')}</span>
          <button type="button" className="modal-close" onClick={closePlateTest} aria-label={t('case_close')}>
            ✕
          </button>
        </div>

        <div className="plate-test-body">
          <h2 id="plate-test-title" className="plate-test-title">
            {t('calc_title')}
          </h2>
          <p className="plate-test-sub">{t('plate_test_subtitle')}</p>
          <PlateCalculator />
        </div>
      </div>
    </div>
  )
}
