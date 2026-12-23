import makeWASocket, {
  Browsers,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
} from '@whiskeysockets/baileys'
import pino from 'pino'
import { createLogger } from '../utils/logger.js'
import { forgetGroup, handleCalls, handleParticipants, handleRevoke } from './messageHandler.js'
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

  // Group events: welcome/goodbye hooks, and keep the admin cache fresh.
  sock.ev.on('group-participants.update', (update) => {
    handleParticipants({ sock, userId, update }).catch((err) => log.error('Group update failed:', err))
  })
  sock.ev.on('groups.update', (updates) => {
    for (const update of updates ?? []) if (update?.id) forgetGroup(sock, update.id)
  })

  // Incoming calls (anticall).
  sock.ev.on('call', (calls) => {
    handleCalls({ sock, userId, calls }).catch((err) => log.error('Call handling failed:', err))
  })

  // "Deleted for everyone" can also arrive as a message update (anti-delete).
  sock.ev.on('messages.update', (updates) => {
    for (const u of updates ?? []) {
      const stub = u?.update?.messageStubType
      if ((stub === 1 || stub === 'REVOKE') && u.key && !u.key.fromMe) {
        handleRevoke({
          sock,
          userId,
          chat: u.key.remoteJid,
          id: u.key.id,
          participant: u.key.participant,
        }).catch((err) => log.error('Delete handling failed:', err))
      }
    }
  })

  return { sock, state }
}
