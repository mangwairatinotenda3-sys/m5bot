import { config } from './config.js'
import { sessions } from './core/sessionManager.js'
import { loadPlugins } from './core/pluginLoader.js'
import { closeDb, users } from './db/index.js'
import { createLogger } from './utils/logger.js'

const log = createLogger('m5bot')

async function main() {
  log.info(`${config.botName} v${config.version} starting on Node ${process.version}`)

  const pruned = users.pruneStalePairing()
  if (pruned) log.info(`Cleared ${pruned} interrupted pairing attempt(s)`)

  await loadPlugins()
  const started = await sessions.startAll()
  log.info(`Ready. ${started} session(s) started.`)
}

let closing = false
async function shutdown(signal) {
  if (closing) return
  closing = true
  log.info(`${signal} received, shutting down...`)
  try {
    await sessions.shutdown()
  } finally {
    closeDb()
    process.exit(0)
  }
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('unhandledRejection', (reason) => log.error('Unhandled rejection:', reason))
process.on('uncaughtException', (err) => log.error('Uncaught exception:', err))

main().catch((err) => {
  log.error('Fatal error during startup:', err)
  closeDb()
  process.exit(1)
})
