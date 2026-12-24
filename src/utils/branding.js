import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.js'

export const CREDIT = 'Powered by mangwaira5'

const LOGO_FILES = [
  ['logo.jpg', 'image/jpeg'],
  ['logo.jpeg', 'image/jpeg'],
  ['logo.png', 'image/png'],
]
const MAX_LOGO_BYTES = 3 * 1024 * 1024

let logo // undefined = not looked for yet, null = there is no logo

/** The picture in assets/logo.jpg (or .jpeg / .png), or null when you have not added one. */
export function loadLogo() {
  if (logo !== undefined) return logo
  logo = null
  for (const [file, mimetype] of LOGO_FILES) {
    try {
      const buffer = fs.readFileSync(path.join(config.root, 'assets', file))
      if (buffer.length && buffer.length <= MAX_LOGO_BYTES) {
        logo = { buffer, mimetype }
        break
      }
    } catch {
      // not there, try the next name
    }
  }
  return logo
}

/** What the bot sends to your own chat the moment pairing finishes. */
export function welcomePayload(prefix) {
  const text = [
    `✅ *${config.botName} is connected!*`,
    '',
    'Your WhatsApp is linked and I am ready.',
    `Send *${prefix}menu* in any chat to see what I can do.`,
    '',
    `⚡ _${CREDIT}_`,
  ].join('\n')

  const picture = loadLogo()
  return picture ? { image: picture.buffer, mimetype: picture.mimetype, caption: text } : { text }
}
