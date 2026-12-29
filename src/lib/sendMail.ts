import { profile } from '../data/profile'

/** The free form service can take about a minute, so wait well past that before giving up. */
const SEND_TIMEOUT_MS = 120_000

/** Posts to the site's own script when it is set up, else to FormSubmit. Neither route needs a secret in this page. */
async function post(own: object, formSubmit: object) {
  const endpoint = profile.contactEndpoint
  const res = await fetch(endpoint || `https://formsubmit.co/ajax/${encodeURIComponent(profile.email)}`, {
    method: 'POST',
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    // Lets a message finish sending if the visitor leaves early.
    keepalive: true,
    // Google Apps Script accepts plain text only, because it cannot answer a browser's pre-check for JSON.
    headers: endpoint ? { 'Content-Type': 'text/plain;charset=utf-8' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(endpoint ? own : formSubmit),
  })
  const data = (await res.json().catch(() => ({}))) as { success?: string | boolean; message?: string }
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  if (String(data.success) !== 'true') throw new Error(data.message || '')
}

export interface Message {
  name: string
  email: string
  subject: string
  message: string
}

/** The visitor's subject is the email's subject, and their message is its text. */
export function sendMessage(msg: Message) {
  return post(msg, {
    _subject: msg.subject,
    _replyto: msg.email,
    _template: 'basic',
    message: `${msg.message}\n\n${msg.name}\n${msg.email}`,
  })
}

/** Tells Turki who started the game. */
export function sendPlayer(name: string, difficulty: string) {
  return post(
    { type: 'player', name, difficulty },
    { _subject: `${name} played Ashen Oath`, _template: 'basic', message: `${name} started Ashen Oath on your portfolio (${difficulty}).` },
  )
}
