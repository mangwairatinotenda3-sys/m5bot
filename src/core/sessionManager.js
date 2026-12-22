import { EventEmitter } from 'node:events'
import { DisconnectReason } from '@whiskeysockets/baileys'
import { config } from '../config.js'
import { activity, authStore, settings, users } from '../db/index.js'
import { createLogger } from '../utils/logger.js'
import { handleUpsert } from './messageHandler.js'
import { createSocket } from './socket.js'

const log = createLogger('sessions')

const CODE_REQUEST_TIMEOUT_MS = 30_000
const PERSISTED_STATUSES = new Set(['connected', 'pairing', 'logged_out', 'blocked', 'replaced', 'disconnected'])

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const backoff = (attempt) => Math.min(60_000, 1_500 * 2 ** Math.min(attempt, 6)) + Math.floor(Math.random() * 1000)
const formatCode = (code) => String(code).replace(/(.{4})(?=.)/g, '$1-')

export class PairingError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'PairingError'
    this.code = code
  }
}

class SessionManager extends EventEmitter {
  #sessions = new Map()

  get(userId) {
    return this.#sessions.get(userId) ?? null
  }

  statusOf(userId) {
    return this.#sessions.get(userId)?.status ?? users.get(userId)?.status ?? 'unknown'
  }

  connectedCount() {
    let n = 0
    for (const session of this.#sessions.values()) if (session.status === 'connected') n += 1
    return n
  }

  get size() {
    return this.#sessions.size
  }

  /** Restores every saved session on boot, one by one so we never hammer WhatsApp. */
  async startAll() {
    let started = 0
    for (const user of users.listRestorable()) {
      try {
        await this.start(user.id)
        started += 1
      } catch (err) {
        log.error(`Could not start user ${user.id}:`, err)
      }
      await sleep(400)
    }
    return started
  }

  async start(userId) {
    const existing = this.#sessions.get(userId)
    if (existing) return existing

    const user = users.get(userId)
    if (!user) throw new Error(`User ${userId} does not exist`)
    if (user.banned) throw new Error(`User ${userId} is banned`)

    const session = this.#newSession(userId)
    this.#sessions.set(userId, session)
    try {
      await this.#connect(session)
    } catch (err) {
      this.#sessions.delete(userId)
      throw err
    }
    return session
  }

  /**
   * Starts pairing for a phone number and resolves with the 8-character code
   * the person must type in WhatsApp > Linked devices > Link with phone number.
   */
  async pair(rawPhone, { role = 'user' } = {}) {
    const phone = String(rawPhone ?? '').replace(/\D/g, '')
    if (phone.length < 8 || phone.length > 15) {
      throw new PairingError('invalid_number', 'Enter the number with its country code, digits only.')
    }

    let user = users.getByPhone(phone)
    let created = false

    if (user) {
      if (user.banned) throw new PairingError('banned', 'This number is not allowed to use the bot.')
      const live = this.#sessions.get(user.id)
      if (live?.status === 'connected') {
        throw new PairingError('already_connected', 'This number is already connected.')
      }
      if (live) await this.stop(user.id)
      authStore.wipe(user.id)
    } else {
      if (users.count() >= config.maxSessions) {
        throw new PairingError('capacity', 'The bot is full right now. Please try again later.')
      }
      user = users.create(phone, role)
      created = true
    }

    users.setStatus(user.id, 'pairing')

    const session = this.#newSession(user.id)
    session.status = 'pairing'
    const codePromise = new Promise((resolve, reject) => {
      session.pairing = {
        phone,
        created,
        requested: false,
        resolve,
        reject,
        timeoutTimer: setTimeout(
          () => this.#abortPairing(session, new PairingError('timeout', 'The pairing code expired. Please try again.')),
          config.pairingTimeoutMs,
        ),
        requestTimer: setTimeout(
          () => this.#abortPairing(session, new PairingError('no_response', 'WhatsApp did not respond. Please try again.')),
          CODE_REQUEST_TIMEOUT_MS,
        ),
      }
    })
    codePromise.catch(() => {}) // the caller handles it below; this prevents an unhandled rejection
    this.#sessions.set(user.id, session)
    this.emit('status', { userId: user.id, status: 'pairing' })

    try {
      await this.#connect(session)
    } catch (err) {
      this.#abortPairing(session, err)
    }

    const code = await codePromise
    return { userId: user.id, code: formatCode(code) }
  }

  /** Stops a session. With logout: true it also unlinks the device and erases the saved session. */
  async stop(userId, { logout = false } = {}) {
    const session = this.#sessions.get(userId)
    if (!session) return
    session.stopped = true
    this.#clearTimers(session)
    session.pairing?.reject(new PairingError('stopped', 'Pairing was cancelled.'))
    session.pairing = null

    const { sock } = session
    session.sock = null
    this.#sessions.delete(userId)

    if (sock) {
      try {
        if (logout) await sock.logout()
        else sock.end(undefined)
      } catch (err) {
        log.warn(`Error while closing the connection of user ${userId}:`, err)
      }
      this.#release(sock)
    }

    if (logout) {
      authStore.wipe(userId)
      this.#persistStatus(userId, 'logged_out')
    } else {
      this.#persistStatus(userId, 'disconnected')
    }
    this.emit('status', { userId, status: logout ? 'logged_out' : 'disconnected' })
  }

  /** Closes every connection without touching saved state (used on shutdown). */
  async shutdown() {
    for (const session of this.#sessions.values()) {
      session.stopped = true
      this.#clearTimers(session)
      session.pairing?.reject(new PairingError('shutdown', 'The bot is shutting down.'))
      session.pairing = null
      try {
        session.sock?.end(undefined)
      } catch {
        // already closed
      }
    }
    this.#sessions.clear()
    await sleep(300)
  }

  // ---------- internals ----------

  #newSession(userId) {
    return {
      userId,
      sock: null,
      creds: null,
      status: 'connecting',
      attempts: 0,
      timer: null,
      stopped: false,
      connectedAt: null,
      justPaired: false,
      pairing: null,
    }
  }

  async #connect(session) {
    const { sock, state } = await createSocket(session.userId)
    if (session.stopped) {
      try {
        sock.end(undefined)
      } catch {
        // ignore
      }
      return
    }

    session.sock = sock
    session.creds = state.creds
    if (session.status !== 'pairing') this.#setStatus(session, 'connecting')

    sock.ev.on('connection.update', (update) => this.#onConnection(session, sock, update))
    sock.ev.on('messages.upsert', (upsert) => {
      if (session.sock !== sock) return
      handleUpsert({ sock, userId: session.userId, upsert })
    })
  }

  #onConnection(session, sock, update) {
    if (session.sock !== sock) return // event from an old socket
    const { connection, lastDisconnect, qr } = update

    if (qr && session.pairing && !session.pairing.requested) {
      this.#requestCode(session, sock)
    }

    if (connection === 'open') this.#onOpen(session, sock)
    if (connection === 'close') this.#onClose(session, sock, lastDisconnect)
  }

  async #requestCode(session, sock) {
    const { pairing } = session
    pairing.requested = true
    try {
      const code = await sock.requestPairingCode(pairing.phone)
      clearTimeout(pairing.requestTimer)
      pairing.resolve(code)
      log.info(`Pairing code issued for user ${session.userId}`)
    } catch (err) {
      log.error(`Could not get a pairing code for user ${session.userId}:`, err)
      this.#abortPairing(
        session,
        new PairingError('code_failed', 'Could not get a pairing code from WhatsApp. Check the number and try again.'),
      )
    }
  }

  #onOpen(session, sock) {
    session.attempts = 0
    session.connectedAt = Date.now()
    if (session.pairing) {
      this.#clearPairingTimers(session.pairing)
      session.pairing = null
    }
    this.#setStatus(session, 'connected')
    users.touch(session.userId)
    activity.add(session.userId, 'connection', 'Connected to WhatsApp')
    log.info(`User ${session.userId} connected as ${sock.user?.id ?? 'unknown'}`)

    if (session.justPaired) {
      session.justPaired = false
      this.#sendWelcome(session, sock)
    }
  }

  #onClose(session, sock, lastDisconnect) {
    const statusCode = lastDisconnect?.error?.output?.statusCode
    const reason = lastDisconnect?.error?.message ?? 'unknown reason'

    this.#release(sock)
    session.sock = null
    session.connectedAt = null
    if (session.stopped) return

    const registered = Boolean(session.creds?.registered)
    log.warn(`User ${session.userId} disconnected (${statusCode ?? 'no code'}: ${reason})`)

    if (statusCode === DisconnectReason.loggedOut) return this.#loggedOut(session)
    if (statusCode === DisconnectReason.connectionReplaced) return this.#drop(session, 'replaced')
    if (statusCode === DisconnectReason.forbidden) return this.#drop(session, 'blocked')

    if (!registered && statusCode !== DisconnectReason.restartRequired) {
      return this.#abortPairing(
        session,
        new PairingError('closed', 'WhatsApp closed the connection. Please try again.'),
      )
    }

    if (session.pairing && registered) {
      // The code was entered. WhatsApp now asks us to restart once to finish linking.
      this.#clearPairingTimers(session.pairing)
      session.pairing = null
      session.justPaired = true
    }

    this.#scheduleReconnect(session, statusCode === DisconnectReason.restartRequired ? 0 : null)
  }

  #scheduleReconnect(session, fixedDelay = null) {
    if (session.stopped) return
    clearTimeout(session.timer)
    const delay = fixedDelay ?? backoff(session.attempts)
    session.attempts += 1
    this.#setStatus(session, 'reconnecting')

    session.timer = setTimeout(async () => {
      session.timer = null
      if (session.stopped) return
      try {
        await this.#connect(session)
      } catch (err) {
        log.error(`Reconnect failed for user ${session.userId}:`, err)
        this.#scheduleReconnect(session)
      }
    }, delay)
  }

  #loggedOut(session) {
    log.warn(`User ${session.userId} logged out from the phone. Erasing the saved session.`)
    authStore.wipe(session.userId)
    activity.add(session.userId, 'connection', 'Logged out from WhatsApp')
    this.#drop(session, 'logged_out')
  }

  #drop(session, status) {
    this.#clearTimers(session)
    this.#sessions.delete(session.userId)
    this.#persistStatus(session.userId, status)
    this.emit('status', { userId: session.userId, status })
  }

  #abortPairing(session, error) {
    if (session.stopped) return
    session.stopped = true
    const { pairing } = session
    session.pairing = null
    this.#clearTimers(session)
    if (pairing) this.#clearPairingTimers(pairing)

    const { sock } = session
    session.sock = null
    if (sock) {
      try {
        sock.end(undefined)
      } catch {
        // ignore
      }
      this.#release(sock)
    }

    this.#sessions.delete(session.userId)
    authStore.wipe(session.userId)
    if (pairing?.created) users.delete(session.userId)
    else this.#persistStatus(session.userId, 'logged_out')

    log.warn(`Pairing cancelled for user ${session.userId}: ${error.message}`)
    this.emit('status', { userId: session.userId, status: 'pairing_failed', error: error.message })
    pairing?.reject(error)
  }

  async #sendWelcome(session, sock) {
    try {
      const me = sock.user?.id?.replace(/:\d+(?=@)/, '')
      if (!me) return
      const prefix = settings.get(session.userId, 'prefix', config.prefix)
      await sock.sendMessage(me, {
        text: `✅ *${config.botName} is connected!*\n\nSend *${prefix}menu* in any chat to see what I can do.`,
      })
    } catch (err) {
      log.warn('Could not send the welcome message:', err)
    }
  }

  #setStatus(session, status) {
    session.status = status
    if (PERSISTED_STATUSES.has(status)) this.#persistStatus(session.userId, status)
    this.emit('status', { userId: session.userId, status })
  }

  #persistStatus(userId, status) {
    try {
      if (users.get(userId)) users.setStatus(userId, status)
    } catch (err) {
      log.error(`Could not save status for user ${userId}:`, err)
    }
  }

  #clearTimers(session) {
    clearTimeout(session.timer)
    session.timer = null
    if (session.pairing) this.#clearPairingTimers(session.pairing)
  }

  #clearPairingTimers(pairing) {
    clearTimeout(pairing.timeoutTimer)
    clearTimeout(pairing.requestTimer)
  }

  #release(sock) {
    try {
      sock.ev.removeAllListeners('connection.update')
      sock.ev.removeAllListeners('messages.upsert')
    } catch {
      // not supported by this build, harmless
    }
  }
}

export const sessions = new SessionManager()
