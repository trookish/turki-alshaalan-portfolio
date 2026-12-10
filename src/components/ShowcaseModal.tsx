import { useEffect, useState } from 'react'
import { useI18n } from '../i18n/LanguageContext'
import { useOverlay } from '../ui/OverlayContext'
import type { ShowcaseState } from '../ui/OverlayContext'
import type { Slide } from '../data/types'
import { EyeIcon } from './icons'

function Thumb({ slide, label }: { slide: Slide; label: string }) {
  if (slide.type === 'clip') {
    return <img src={slide.poster} alt="" loading="lazy" decoding="async" />
  }
  if (slide.type === 'video') {
    return (
      <span className="grid h-full w-full place-items-center bg-black text-[0.6rem] text-green">
        ▶ {label}
      </span>
    )
  }
  // Grid strips use the small sibling asset; fall back to the full image if it is absent.
  const thumbSrc = slide.src.replace(/\.webp$/i, '_thumb.webp')
  return (
    <img
      src={thumbSrc}
      alt=""
      loading="lazy"
      decoding="async"
      onError={(e) => {
        const img = e.currentTarget
        if (img.dataset.fallback === '1') return
        img.dataset.fallback = '1'
        img.src = slide.src
      }}
    />
  )
}

function ShowcaseContent({ showcase, close }: { showcase: ShowcaseState; close: () => void }) {
  const { t, b } = useI18n()
  const { openImageView, imageView, openCaseStudy, openPlateTest, openItch } = useOverlay()
  const [idx, setIdx] = useState(0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (imageView) return
        close()
      }
      if (e.key === 'ArrowRight') setIdx((i) => (i + 1) % showcase.slides.length)
      if (e.key === 'ArrowLeft') setIdx((i) => (i - 1 + showcase.slides.length) % showcase.slides.length)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showcase, close, imageView])

  const slide = showcase.slides[Math.min(idx, showcase.slides.length - 1)]
  const hasVideo = slide.type === 'video'

  return (
    <div className="modal-overlay" onClick={close} role="presentation">
      <div
        className="modal-window"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={showcase.title}
      >
        <div className="modal-bar">
          <span>{showcase.title}</span>
          <button type="button" className="modal-close" onClick={close} aria-label={t('sc_close_a11y')}>
            {t('sc_close')}
          </button>
        </div>

        <div className="ss-grid">
          <div className="ss-media">
            <div className="ss-stage">
              <span className="crt-lines" aria-hidden="true" />
              {slide.type === 'image' ? (
                <img src={slide.src} alt={b(slide.title)} />
              ) : slide.type === 'clip' ? (
                <video className="ss-clip" controls playsInline muted loop poster={slide.poster} preload="metadata">
                  {slide.webm && <source src={slide.webm} type="video/webm" />}
                  <source src={slide.mp4} type="video/mp4" />
                </video>
              ) : (
                <iframe
                  src={`https://www.youtube.com/embed/${slide.id}`}
                  title={b(slide.title)}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              )}
              {showcase.slides.length > 1 && (
                <>
                  <button
                    type="button"
                    className="ss-nav ss-prev"
                    aria-label={t('sc_prev')}
                    onClick={() => setIdx((i) => (i - 1 + showcase.slides.length) % showcase.slides.length)}
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className="ss-nav ss-next"
                    aria-label={t('sc_next')}
                    onClick={() => setIdx((i) => (i + 1) % showcase.slides.length)}
                  >
                    ›
                  </button>
                </>
              )}
              {slide.type === 'image' && (
                <button
                  type="button"
                  className="ss-nav ss-zoom"
                  aria-label={t('sc_view_full')}
                  onClick={(e) => {
                    e.stopPropagation()
                    openImageView({
                      src: slide.src,
                      title: b(slide.title),
                      desc: b(slide.desc),
                    })
                  }}
                >
                  <EyeIcon />
                  <span>{t('sc_view_full')}</span>
                </button>
              )}
            </div>
            <div className="ss-caption">
              <span className="ss-title">{b(slide.title)}</span>
              <span className="ss-count" dir="ltr">
                {idx + 1} / {showcase.slides.length}
              </span>
            </div>
            <p className="ss-desc">{b(slide.desc)}</p>

            {showcase.slides.length > 1 && (
              <div className="ss-thumbs">
                {showcase.slides.map((s, i) => (
                  <button
                    key={`${s.type}-${i}`}
                    type="button"
                    className={`ss-thumb ${i === idx ? 'active' : ''}`}
                    onClick={() => setIdx(i)}
                    aria-label={b(s.title)}
                  >
                    <Thumb slide={s} label={t('sc_gameplay_video')} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="ss-details">
            <p className="ss-label">{t('sc_description')}</p>
            <p className="ss-desc-para">{showcase.description}</p>
            {hasVideo && (
              <>
                <p className="ss-label">{t('sc_gameplay_video')}</p>
                <p className="ss-desc-para">{b(slide.desc)}</p>
              </>
            )}

            {showcase.tech.length > 0 && (
              <>
                <p className="ss-label">{t('sc_tech_stack')}</p>
                <div className="project-tags">
                  {showcase.tech.map((tech) => (
                    <span key={tech} className="tag">
                      {tech}
                    </span>
                  ))}
                </div>
              </>
            )}

            {showcase.teams.length > 0 && (
              <>
                <p className="ss-label">{t('sc_team')}</p>
                {showcase.teams.map((group, gi) => (
                  <div key={gi} style={{ marginBottom: '0.75rem' }}>
                    <p className="ss-desc-para" style={{ margin: 0 }}>
                      {group.label}
                    </p>
                    <ul className="team-list">
                      {group.members.map((m) => (
                        <li key={m.name}>
                          <span className="team-name">{m.name}</span>
                          {m.role ? ` — ${m.role}` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </>
            )}

            {showcase.tags.length > 0 && (
              <>
                <p className="ss-label">{t('sc_tags')}</p>
                <div className="project-tags">
                  {showcase.tags.map((tag) => (
                    <span key={tag} className="tag">
                      {tag}
                    </span>
                  ))}
                </div>
              </>
            )}

            {showcase.note && (
              <>
                <p className="ss-label">{t('sc_note')}</p>
                <p className="ss-desc-para">{showcase.note}</p>
              </>
            )}

            {(showcase.links.length > 0 || showcase.caseStudyId || showcase.plateTest || showcase.itchEmbed) && (
              <div className="ss-actions">
                {showcase.itchEmbed && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      close()
                      openItch()
                    }}
                  >
                    {t('play_game')}
                  </button>
                )}
                {showcase.plateTest && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      close()
                      openPlateTest()
                    }}
                  >
                    {t('test_it_out')}
                  </button>
                )}
                {showcase.caseStudyId && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      const id = showcase.caseStudyId
                      close()
                      if (id) openCaseStudy(id)
                    }}
                  >
                    {t('view_case_study')}
                  </button>
                )}
                {showcase.links.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Mounted only while a showcase is open — fresh slide index per open. */
export function ShowcaseModal() {
  const { showcase, closeShowcase } = useOverlay()
  if (!showcase) return null
  return <ShowcaseContent showcase={showcase} close={closeShowcase} />
}
