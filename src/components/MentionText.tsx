import { useEffect, useState } from 'react'
import type { CSSProperties, MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../i18n/LanguageContext'
import { useOverlay } from '../ui/OverlayContext'
import { findMention } from '../data/mentions'
import type { Mention } from '../data/mentions'

const CARD = 232
const CARD_ROOM = 215
const EDGE = 12

function MentionLink({ mention, label }: { mention: Mention; label: string }) {
  const { b } = useI18n()
  const { openProject, openCert } = useOverlay()
  const [style, setStyle] = useState<CSSProperties | null>(null)
  const shown = style !== null
  const external = !mention.href.startsWith('#')

  const show = (el: HTMLElement) => {
    // A name can wrap over two lines; the card belongs to the first.
    const r = el.getClientRects()[0]
    if (!r) return
    const max = document.documentElement.clientWidth - CARD - EDGE
    const left = Math.max(EDGE, Math.min(r.left + r.width / 2 - CARD / 2, max))
    const above = r.top > CARD_ROOM + 70
    setStyle(above ? { left, width: CARD, bottom: window.innerHeight - r.top + 8 } : { left, width: CARD, top: r.bottom + 8 })
  }
  const hide = () => setStyle(null)

  useEffect(() => {
    if (!shown) return
    const close = () => setStyle(null)
    window.addEventListener('scroll', close, { passive: true })
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close)
      window.removeEventListener('resize', close)
    }
  }, [shown])

  const onClick = (e: MouseEvent) => {
    hide()
    if (external) return
    e.preventDefault()
    if (mention.project) openProject(mention.project)
    else if (mention.cert) openCert(mention.cert)
    else document.querySelector(mention.href)?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <>
      <a
        href={mention.href}
        className="mention"
        data-opens={mention.project || mention.cert ? '' : undefined}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        onPointerEnter={(e) => e.pointerType === 'mouse' && show(e.currentTarget)}
        onPointerLeave={hide}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && show(e.currentTarget)}
        onBlur={hide}
        onClick={onClick}
      >
        {label}
      </a>
      {style &&
        createPortal(
          <span className="mention-card" style={style} aria-hidden="true">
            <span className={`mention-media${mention.contain ? ' contain' : ''}${mention.mono ? ' mono' : ''}`}>
              {mention.image ? (
                <img src={mention.image} alt="" />
              ) : (
                <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
                  <path d="M12 21.5s7-6.4 7-11.8a7 7 0 1 0-14 0c0 5.4 7 11.8 7 11.8z" />
                  <circle cx="12" cy="9.7" r="2.6" />
                </svg>
              )}
            </span>
            <strong>{b(mention.name)}</strong>
            <span className="mention-hint">{b(mention.hint)}</span>
          </span>,
          document.body,
        )}
    </>
  )
}

/** Text where [[id|label]] becomes a link with a picture card. `plain` keeps only the labels, for print. */
export function MentionText({ text, plain = false }: { text: string; plain?: boolean }) {
  return text.split(/(\[\[[^\]]+\]\])/).map((part, i) => {
    const found = /^\[\[([^|]+)\|(.+)\]\]$/.exec(part)
    if (!found) return part
    const mention = plain ? null : findMention(found[1])
    return mention ? <MentionLink key={i} mention={mention} label={found[2]} /> : <strong key={i}>{found[2]}</strong>
  })
}
