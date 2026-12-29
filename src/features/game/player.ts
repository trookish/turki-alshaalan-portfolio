import { sendPlayer } from '../../lib/sendMail'

const NAME_KEY = 'ashen-oath-player'
const SENT_KEY = 'ashen-oath-player-sent'
export const NAME_MAX = 40

export const cleanName = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)

export function loadPlayerName(): string {
  try {
    return cleanName(window.localStorage.getItem(NAME_KEY) ?? '')
  } catch {
    return ''
  }
}

// Covers browsers without storage, and a second start while the first report is still on its way.
let lastSent = ''

/** Reports a player once per name per day, in the background, so the game never waits for it. */
export function reportPlayer(name: string, difficulty: string) {
  const stamp = `${new Date().toDateString()}|${name}`
  let stored: string | null = null
  try {
    window.localStorage.setItem(NAME_KEY, name)
    stored = window.localStorage.getItem(SENT_KEY)
  } catch {
    // Storage can be unavailable (private mode).
  }
  if (stamp === lastSent || stamp === stored) return
  lastSent = stamp
  sendPlayer(name, difficulty).then(
    () => {
      try {
        window.localStorage.setItem(SENT_KEY, stamp)
      } catch {
        // Only means the next visit today reports again.
      }
    },
    () => {
      // Failed reports stay silent for the player; the next start tries again.
      if (lastSent === stamp) lastSent = ''
    },
  )
}
