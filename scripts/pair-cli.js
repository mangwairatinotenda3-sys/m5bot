// Link a WhatsApp number from the terminal.
// Usage:  npm run pair            (asks for the number)
//         npm run pair -- 263770000000
// Stop the running bot first (pm2 stop m5bot) so two programs don't use the same session.

import readline from 'node:readline/promises'
import { sessions, PairingError } from '../src/core/sessionManager.js'
import { closeDb, users } from '../src/db/index.js'

async function askNumber() {
  const fromArgs = process.argv[2]
  if (fromArgs) return fromArgs
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  try {
    return await rl.question('WhatsApp number with country code, digits only (e.g. 263770000000): ')
  } finally {
    rl.close()
  }
}

function waitForConnection(userId, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      sessions.off('status', onStatus)
      reject(new Error('Timed out waiting for you to enter the code in WhatsApp.'))
    }, timeoutMs)

    function onStatus({ userId: id, status, error }) {
      if (id !== userId) return
      if (status === 'connected') {
        clearTimeout(timer)
        sessions.off('status', onStatus)
        resolve()
      } else if (status === 'pairing_failed') {
        clearTimeout(timer)
        sessions.off('status', onStatus)
        reject(new Error(error ?? 'Pairing failed.'))
      }
    }
    sessions.on('status', onStatus)
  })
}

async function main() {
  const phone = await askNumber()
  const role = users.count() === 0 ? 'owner' : 'user'

  console.log('\nRequesting a pairing code from WhatsApp...')
  const { userId, code } = await sessions.pair(phone, { role })

  console.log(`\n  Your pairing code:  ${code}\n`)
  console.log('On your phone:')
  console.log('  1. Open WhatsApp > Settings > Linked devices')
  console.log('  2. Tap "Link a device", then "Link with phone number instead"')
  console.log('  3. Type the code above\n')
  console.log('Waiting for you to enter it...')

  await waitForConnection(userId, 190_000)

  console.log('\nConnected! Finishing setup...')
  await new Promise((resolve) => setTimeout(resolve, 4000))
  console.log('Done. Start the bot with:  pm2 start ecosystem.config.cjs  (or: npm start)')
}

let exitCode = 0
try {
  await main()
} catch (err) {
  exitCode = 1
  console.error(`\n${err instanceof PairingError ? err.message : `Pairing failed: ${err.message}`}`)
} finally {
  await sessions.shutdown()
  closeDb()
  process.exit(exitCode)
}
