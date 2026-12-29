/**
 * Contact form mailer. Runs in Turki's own Google account (script.google.com), free, with no other service involved.
 * The email's subject is the visitor's subject, its text is their message, and Reply answers them.
 * Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 * Then put the /exec address in src/data/profile.ts as contactEndpoint.
 */
const TO = 'trookishgamedev@gmail.com'
const MAX_PER_HOUR = 20

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents)
    // People never see this field; bots fill it in.
    if (data.website) return reply_(true)

    const name = line_(data.name, 120)
    const email = line_(data.email, 200)
    const subject = line_(data.subject, 200)
    const message = String(data.message || '').trim().slice(0, 5000)
    if (!name || !subject || !message || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) return reply_(false)
    if (!underLimit_()) return reply_(false)

    MailApp.sendEmail({ to: TO, subject: subject, body: message + '\n\n' + name + '\n' + email, name: name, replyTo: email })
    return reply_(true)
  } catch (err) {
    console.error(err)
    return reply_(false)
  }
}

/** One line of text, so nothing can be slipped into the email's headers. */
function line_(value, max) {
  return String(value || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max)
}

/** Stops a flood of messages from using up the daily email allowance. */
function underLimit_() {
  const lock = LockService.getScriptLock()
  lock.waitLock(5000)
  try {
    const cache = CacheService.getScriptCache()
    const key = 'sent-' + new Date().toISOString().slice(0, 13)
    const sent = Number(cache.get(key) || 0)
    if (sent >= MAX_PER_HOUR) return false
    cache.put(key, String(sent + 1), 3700)
    return true
  } finally {
    lock.releaseLock()
  }
}

function reply_(ok) {
  return ContentService.createTextOutput(JSON.stringify({ success: ok })).setMimeType(ContentService.MimeType.JSON)
}
