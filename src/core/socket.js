import makeWASocket, {
  Browsers,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
} from '@whiskeysockets/baileys'
import pino from 'pino'
import { createLogger } from '../utils/logger.js'
import { useSqliteAuthState } from './authState.js'

const log = createLogger('socket')

// Baileys is very chatty. Silent unless you set BAILEYS_LOG_LEVEL=debug.
const baileysLogger = pino({ level: process.env.BAILEYS_LOG_LEVEL || 'silent' })

let cachedVersion
let cachedAt = 0

async function latestVersion() {
  if (cachedVersion && Date.now() - cachedAt < 60 * 60 * 1000) return cachedVersion
  try {
    const { version } = await fetchLatestBaileysVersion()
    cachedVersion = version
    cachedAt = Date.now()
  } catch (err) {
    log.warn('Could not check the latest WhatsApp Web version, using the built-in one.', err)
  }
  return cachedVersion
}

/** Opens one WhatsApp connection for one user. */
export async function createSocket(userId) {
  const { state, saveCreds } = useSqliteAuthState(userId)
  const version = await latestVersion()

  const sock = makeWASocket({
    ...(version ? { version } : {}),
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, baileysLogger),
    },
    browser: Browsers.ubuntu('Chrome'),
    logger: baileysLogger,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    generateHighQualityLinkPreview: false,
    getMessage: async () => undefined,
  })

  sock.ev.on('creds.update', () => {
    saveCreds().catch((err) => log.error(`Could not save credentials for user ${userId}:`, err))
  })

  return { sock, state }
}
