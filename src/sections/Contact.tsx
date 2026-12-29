import { useState, type FormEvent } from 'react'
import { useI18n } from '../i18n/LanguageContext'
import { useOverlay } from '../ui/OverlayContext'
import { Section } from '../components/Section'
import { profile } from '../data/profile'
import { DownloadIcon } from '../components/icons'

type Status = 'idle' | 'sending' | 'ok' | 'err'

interface Item {
  labelKey: 'contact_email' | 'contact_location' | 'contact_linkedin' | 'contact_github' | 'contact_itch' | 'contact_twitter' | 'contact_discord'
  value: string
  href?: string
  /** Clicking copies the value, for accounts without a link. */
  copy?: boolean
  icon: 'mail' | 'pin' | 'in' | 'git' | 'itch' | 'x' | 'discord'
}

const items: Item[] = [
  { labelKey: 'contact_email', value: profile.email, href: `mailto:${profile.email}`, icon: 'mail' },
  { labelKey: 'contact_location', value: profile.location.en, icon: 'pin' },
  { labelKey: 'contact_linkedin', value: 'linkedin.com/in/turki-alshaalan', href: profile.linkedin, icon: 'in' },
  { labelKey: 'contact_github', value: 'github.com/trookish', href: profile.github, icon: 'git' },
  { labelKey: 'contact_itch', value: 'trookish.itch.io', href: profile.itch, icon: 'itch' },
  { labelKey: 'contact_twitter', value: '@trookishln', href: profile.twitter, icon: 'x' },
  { labelKey: 'contact_discord', value: profile.discord, copy: true, icon: 'discord' },
]

function Icon({ name }: { name: Item['icon'] }) {
  const common = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, 'aria-hidden': true } as const
  switch (name) {
    case 'mail':
      return (
        <svg {...common}>
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="m22 7-10 6L2 7" />
        </svg>
      )
    case 'pin':
      return (
        <svg {...common}>
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      )
    case 'in':
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM10 9h3.8v1.7h.05c.53-.95 1.83-1.95 3.76-1.95C21.4 8.75 22 11.06 22 14.06V21h-4v-6.2c0-1.48-.03-3.38-2.06-3.38-2.07 0-2.39 1.6-2.39 3.27V21h-4z" />
        </svg>
      )
    case 'git':
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.51 2.87 8.34 6.84 9.69.5.09.68-.22.68-.49 0-.24-.01-.87-.01-1.71-2.78.62-3.37-1.37-3.37-1.37-.45-1.19-1.11-1.51-1.11-1.51-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.56-1.14-4.56-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.93c.85 0 1.71.12 2.51.35 1.9-1.33 2.74-1.05 2.74-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.8-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.59.69.49A10.02 10.02 0 0 0 22 12.23C22 6.58 17.52 2 12 2z" />
        </svg>
      )
    case 'x':
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z" />
        </svg>
      )
    case 'discord':
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
        </svg>
      )
    case 'itch':
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M3.12 1.34C2.08 1.96.02 4.33 0 4.95v1.03c0 1.3 1.22 2.45 2.33 2.45 1.33 0 2.44-1.1 2.44-2.41 0 1.31 1.07 2.41 2.4 2.41 1.33 0 2.36-1.1 2.36-2.41 0 1.31 1.14 2.41 2.47 2.41h.02c1.33 0 2.47-1.1 2.47-2.41 0 1.31 1.03 2.41 2.36 2.41 1.33 0 2.4-1.1 2.4-2.41 0 1.31 1.1 2.41 2.43 2.41C22.78 8.43 24 7.28 24 5.98V4.95c-.02-.62-2.08-2.99-3.13-3.61-3.25-.11-5.51-.13-8.87-.13-3.36 0-5.61.02-8.87.13zM12 12.71l-2.52 2.66 1.4-.06v1.22c0 .06.56.03 1.12 0 .56-.03 1.12.05 1.12-.01v-1.22l1.4.06C14.14 14.68 12 12.71 12 12.71z" />
        </svg>
      )
  }
}

/** The free form service can take about a minute, so wait well past that before giving up. */
const SEND_TIMEOUT_MS = 120_000
const SLOW_AFTER_MS = 6_000

interface Message {
  name: string
  email: string
  subject: string
  message: string
}

/**
 * The visitor's subject is the email's subject, and their message is its text.
 * Neither route needs a secret in this page.
 */
async function sendMessage(msg: Message) {
  const own = profile.contactEndpoint
  const res = await fetch(own || `https://formsubmit.co/ajax/${encodeURIComponent(profile.email)}`, {
    method: 'POST',
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    // Lets a message finish sending if the visitor leaves early.
    keepalive: true,
    // Google Apps Script accepts plain text only, because it cannot answer a browser's pre-check for JSON.
    headers: own ? { 'Content-Type': 'text/plain;charset=utf-8' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(
      own
        ? msg
        : { _subject: msg.subject, _replyto: msg.email, _template: 'basic', message: `${msg.message}\n\n${msg.name}\n${msg.email}` },
    ),
  })
  const data = (await res.json().catch(() => ({}))) as { success?: string | boolean; message?: string }
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  if (String(data.success) !== 'true') throw new Error(data.message || '')
}

function buildMailto(name: string, email: string, subject: string, message: string) {
  const body = [
    message,
    '',
    '—',
    `From: ${name}`,
    `Reply-to: ${email}`,
  ].join('\n')
  return `mailto:${profile.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

export function Contact() {
  const { t, b } = useI18n()
  const { openCv } = useOverlay()
  const [copied, setCopied] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [errDetail, setErrDetail] = useState('')
  const [slow, setSlow] = useState(false)

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(text)
      window.setTimeout(() => setCopied(null), 1600)
    } catch {
      setCopied(null)
    }
  }

  const openMailApp = () => {
    window.location.href = buildMailto(name.trim(), email.trim(), subject.trim(), message.trim())
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (status === 'sending') return
    if (honeypot) return

    const payload = {
      name: name.trim(),
      email: email.trim(),
      subject: subject.trim() || 'Portfolio contact',
      message: message.trim(),
    }
    if (!payload.name || !payload.email || !payload.message) {
      setErrDetail('')
      setStatus('err')
      return
    }

    setStatus('sending')
    setErrDetail('')
    const slowTimer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    try {
      await sendMessage(payload)
      setStatus('ok')
      setName('')
      setEmail('')
      setSubject('')
      setMessage('')
    } catch (e) {
      // Network and timeout errors come in browser wording that helps nobody; the message above them is enough.
      const msg = e instanceof Error && !(e instanceof TypeError) ? e.message : ''
      setErrDetail(msg && !/^HTTP \d+$/.test(msg) ? msg : '')
      setStatus('err')
    } finally {
      window.clearTimeout(slowTimer)
      setSlow(false)
    }
  }

  const localizedItems = items.map((item) =>
    item.labelKey === 'contact_location' ? { ...item, value: b(profile.location) } : item,
  )

  return (
    <Section id="contact" num="08" titleKey="contact_title" subtitleKey="contact_subtitle">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="window">
          <div className="window-bar">
            <span className="window-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="window-title">{t('contact_details')}</span>
          </div>
          <div className="grid gap-0 sm:grid-cols-2">
            {localizedItems.map((item) => (
              <div
                key={item.labelKey}
                className="contact-item flex items-start gap-3 border-b border-line p-4 sm:first:col-span-2 sm:even:border-e"
              >
                <span className="mt-0.5 text-green">
                  <Icon name={item.icon} />
                </span>
                <div className="min-w-0">
                  <div className="micro-label font-mono">
                    {t(item.labelKey)}
                  </div>
                  {item.href ? (
                    <a
                      href={item.href}
                      target={item.href.startsWith('http') ? '_blank' : undefined}
                      rel="noopener noreferrer"
                      className="block truncate font-mono text-sm text-ink hover:text-green"
                    >
                      {item.value}
                    </a>
                  ) : item.copy ? (
                    <button
                      type="button"
                      className="contact-copy block truncate font-mono text-sm text-ink hover:text-green"
                      aria-label={`${t('contact_copy')} ${t(item.labelKey)}: ${item.value}`}
                      onClick={() => copy(item.value)}
                    >
                      {copied === item.value ? t('contact_copied') : `${item.value} ⧉`}
                    </button>
                  ) : (
                    <span className="block font-mono text-sm text-ink">{item.value}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 border-t border-line p-4">
            <button type="button" className="btn btn-primary" onClick={openCv}>
              <DownloadIcon size={15} /> {t('cv_view')}
            </button>
            <button type="button" className="btn" onClick={() => copy(profile.email)}>
              {copied === profile.email ? t('contact_copied') : `⧉ ${t('contact_copy_email')}`}
            </button>
          </div>
        </div>

        <div className="window contact-form-window">
          <div className="window-bar">
            <span className="window-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="window-title">{t('contact_form_title')}</span>
          </div>
          <form className="contact-form" onSubmit={onSubmit} noValidate={false}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="cf-name">{t('contact_form_name')}</label>
                <input
                  id="cf-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('contact_ph_name')}
                />
              </div>
              <div className="field">
                <label htmlFor="cf-email">{t('contact_form_email')}</label>
                <input
                  id="cf-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={200}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="cf-subject">{t('contact_form_subject')}</label>
              <input
                id="cf-subject"
                name="subject"
                type="text"
                required
                maxLength={200}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={t('contact_ph_subject')}
              />
            </div>

            <div className="field">
              <label htmlFor="cf-message">{t('contact_form_message')}</label>
              <textarea
                id="cf-message"
                name="message"
                required
                maxLength={5000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="…"
              />
            </div>

            <div className="sr-only-field" aria-hidden="true">
              <label htmlFor="cf-website">Website</label>
              <input
                id="cf-website"
                name="_gotcha"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={status === 'sending'}>
                {status === 'sending' ? t('contact_form_sending') : t('contact_form_send')}
              </button>
              <button type="button" className="btn" onClick={openMailApp}>
                ✉ {t('contact_form_mail')}
              </button>
            </div>

            <p className="form-hint">{t('contact_form_alt')}</p>

            {status === 'sending' && slow && (
              <p className="form-status" role="status">
                {t('contact_form_slow')}
              </p>
            )}
            {status === 'ok' && (
              <p className="form-status ok" role="status">
                ✓ {t('contact_form_ok')}
              </p>
            )}
            {status === 'err' && (
              <p className="form-status err" role="alert">
                ✕ {t('contact_form_err')}
                {errDetail ? <span className="form-status-detail">{errDetail}</span> : null}
              </p>
            )}
          </form>
        </div>
      </div>
    </Section>
  )
}
