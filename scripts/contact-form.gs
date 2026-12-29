/**
 * Contact form mailer and game player list. Runs in Turki's own Google account (script.google.com), free, with no other service involved.
 * The email's subject is the visitor's subject, its text is their message, and Reply answers them.
 * Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 * Then put the /exec address in src/data/profile.ts as contactEndpoint.
 * Players of the game are added to a Google Sheet called "Ashen Oath players", made in your Drive on the first one.
 */
const TO = 'trookishgamedev@gmail.com'
const MAX_PER_HOUR = 20
const MAX_PLAYERS_PER_HOUR = 200

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents)
    // People never see this field; bots fill it in.
    if (data.website) return reply_(true)

    const name = line_(data.name, 120)
    if (data.type === 'player') {
      if (!name || !underLimit_('played', MAX_PLAYERS_PER_HOUR)) return reply_(false)
      addPlayer_(name.slice(0, 40), line_(data.difficulty, 10))
      return reply_(true)
    }

    const email = line_(data.email, 200)
    const subject = line_(data.subject, 200)
    const message = String(data.message || '').trim().slice(0, 5000)
    if (!name || !subject || !message || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) return reply_(false)
    if (!underLimit_('sent', MAX_PER_HOUR)) return reply_(false)

    MailApp.sendEmail({ to: TO, subject: subject, body: message + '\n\n' + name + '\n' + email, name: name, replyTo: email })
    return reply_(true)
  } catch (err) {
    console.error(err)
    return reply_(false)
  }
}

/** One row per player: when, who, and the difficulty they chose. */
function addPlayer_(name, difficulty) {
  const lock = LockService.getScriptLock()
  lock.waitLock(10000)
  try {
    const props = PropertiesService.getScriptProperties()
    const id = props.getProperty('playersSheet')
    const book = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.create('Ashen Oath players')
    const sheet = book.getSheets()[0]
    if (!id) {
      props.setProperty('playersSheet', book.getId())
      sheet.appendRow(['When', 'Name', 'Difficulty'])
      sheet.setFrozenRows(1)
      // Plain text, so a name can never run as a formula.
      sheet.getRange('B:C').setNumberFormat('@')
    }
    const row = sheet.getLastRow() + 1
    sheet.getRange(row, 2, 1, 2).setNumberFormat('@').setValues([[text_(name), text_(difficulty)]])
    sheet.getRange(row, 1).setValue(new Date())
  } finally {
    lock.releaseLock()
  }
}

/** A leading apostrophe keeps text that looks like a formula as text. */
function text_(value) {
  return /^[=+\-@]/.test(value) ? "'" + value : value
}

/** One line of text, so nothing can be slipped into the email's headers. */
function line_(value, max) {
  return String(value || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max)
}

/** Stops a flood of messages from using up the daily email allowance. */
function underLimit_(kind, max) {
  const lock = LockService.getScriptLock()
  lock.waitLock(5000)
  try {
    const cache = CacheService.getScriptCache()
    const key = kind + '-' + new Date().toISOString().slice(0, 13)
    const sent = Number(cache.get(key) || 0)
    if (sent >= max) return false
    cache.put(key, String(sent + 1), 3700)
    return true
  } finally {
    lock.releaseLock()
  }
}

function reply_(ok) {
  return ContentService.createTextOutput(JSON.stringify({ success: ok })).setMimeType(ContentService.MimeType.JSON)
}
