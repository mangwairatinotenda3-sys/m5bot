import { normalizeMessageContent } from '@whiskeysockets/baileys'
import { config } from '../config.js'
import { activity, groupSettings, settings, stats, users } from '../db/index.js'
import { createLogger } from '../utils/logger.js'
import { getHooks, getParticipantHooks, getPlugin } from './pluginLoader.js'

const log = createLogger('messages')

const MAX_AGE_SECONDS = 45 // ignore messages that piled up while we were offline
const GROUP_CACHE_MS = 60 * 1000

// ---------- small helpers ----------

/** "263770000000:12@s.whatsapp.net" -> "263770000000" (also works for @lid ids) */
const userPart = (jid) => String(jid ?? '').split('@')[0].split(':')[0]
const stripDevice = (jid) => (jid ? jid.replace(/:\d+(?=@)/, '') : jid)

const toSeconds = (ts) => {
  if (typeof ts === 'number') return ts
  if (ts && typeof ts.toNumber === 'function') return ts.toNumber()
  return Number(ts) || 0
}

function extractText(content) {
  return (
    content.conversation ||
    content.extendedTextMessage?.text ||
    content.imageMessage?.caption ||
    content.videoMessage?.caption ||
    content.documentMessage?.caption ||
    content.buttonsResponseMessage?.selectedButtonId ||
    content.listResponseMessage?.singleSelectReply?.selectedRowId ||
    content.templateButtonReplyMessage?.selectedId ||
    ''
  )
}

const seen = new Map()
function isDuplicate(userId, messageId) {
  if (!messageId) return false
  const key = `${userId}:${messageId}`
  if (seen.has(key)) return true
  const now = Date.now()
  seen.set(key, now)
  if (seen.size > 2000) {
    for (const [k, at] of seen) {
      if (now - at > 120_000) seen.delete(k)
      else break // Map keeps insertion order, so the rest are newer
    }
  }
  return false
}

// ---------- group info (cached so we never hammer WhatsApp) ----------

const groupCaches = new WeakMap()

export async function fetchGroup(sock, jid) {
  let cache = groupCaches.get(sock)
  if (!cache) {
    cache = new Map()
    groupCaches.set(sock, cache)
  }
  const hit = cache.get(jid)
  if (hit && Date.now() - hit.at < GROUP_CACHE_MS) return hit.data
  const data = await sock.groupMetadata(jid)
  cache.set(jid, { at: Date.now(), data })
  return data
}

/** Call after promote/demote/add/kick so the next admin check is fresh. */
export function forgetGroup(sock, jid) {
  groupCaches.get(sock)?.delete(jid)
}

const idsOfParticipant = (p) => [p.id, p.lid, p.phoneNumber, p.jid].filter(Boolean).map(userPart)
const isAdminRole = (p) => p.admin === 'admin' || p.admin === 'superadmin'

// ---------- context handed to every plugin ----------

function buildContext({ sock, msg, content, userId, user, prefix }) {
  const { key } = msg
  const jid = key.remoteJid
  const isGroup = jid.endsWith('@g.us')

  const senderJid = stripDevice(
    key.fromMe ? sock.user?.id : isGroup ? key.participant || msg.participant : jid,
  )
  const senderIds = [
    ...new Set(
      [senderJid, key.participantAlt, key.remoteJidAlt, msg.participant].filter(Boolean).map(userPart),
    ),
  ]
  const botIds = [sock.user?.id, sock.user?.lid].filter(Boolean).map(userPart)

  const isOwner = Boolean(key.fromMe) || senderIds.includes(user.phone)
  const ownerNumbers = key.fromMe ? [...senderIds, user.phone] : senderIds
  const isSudo = config.sudo.some((n) => ownerNumbers.includes(n))

  const type = Object.keys(content).find(
    (k) => k !== 'messageContextInfo' && k !== 'senderKeyDistributionMessage',
  )
  const contextInfo = type ? content[type]?.contextInfo : undefined
  const mentioned = contextInfo?.mentionedJid ?? []
  const quoted = contextInfo?.quotedMessage
    ? {
        id: contextInfo.stanzaId,
        sender: stripDevice(contextInfo.participant),
        message: contextInfo.quotedMessage,
      }
    : null

  const text = extractText(content)

  const ctx = {
    sock,
    msg,
    key,
    content,
    type,
    jid,
    isGroup,
    sender: senderJid,
    senderIds,
    pushName: msg.pushName || '',
    text,
    prefix,
    command: '',
    args: [],
    body: '',
    user,
    isOwner,
    isSudo,
    mentioned,
    quoted,
    /** People the command is aimed at: @mentions plus the author of the replied-to message. */
    targets: [...new Set([...mentioned, ...(quoted?.sender ? [quoted.sender] : [])])],

    setting: (name, fallback = null) => settings.get(userId, name, fallback),
    setSetting: (name, value) => settings.set(userId, name, value),
    /** Settings that belong to the current group (antilink, welcome, ...). */
    groupSetting: (name, fallback = null) => groupSettings.get(userId, jid, name, fallback),
    setGroupSetting: (name, value) => groupSettings.set(userId, jid, name, value),

    reply: (body, extra = {}) =>
      sock.sendMessage(jid, typeof body === 'string' ? { text: body, ...extra } : body, { quoted: msg }),
    send: (body, extra = {}) =>
      sock.sendMessage(jid, typeof body === 'string' ? { text: body, ...extra } : body),
    react: (emoji) => sock.sendMessage(jid, { react: { text: emoji, key } }),

    group: () => fetchGroup(sock, jid),
    async isAdmin() {
      if (!isGroup) return false
      const { participants } = await fetchGroup(sock, jid)
      return participants.some((p) => isAdminRole(p) && idsOfParticipant(p).some((id) => senderIds.includes(id)))
    },
    async isBotAdmin() {
      if (!isGroup) return false
      const { participants } = await fetchGroup(sock, jid)
      return participants.some((p) => isAdminRole(p) && idsOfParticipant(p).some((id) => botIds.includes(id)))
    },
  }
  return ctx
}

/**
 * Returns a message explaining why the command can't run here, or null when it can.
 * The bot IS the owner's WhatsApp account, so "bot is admin" means "you are admin".
 */
async function authorize(ctx, plugin) {
  if (plugin.sudoOnly && !ctx.isSudo) return '⛔ This command is only for the main owner of this installation.'
  if ((plugin.groupOnly || plugin.botAdmin) && !ctx.isGroup) return '👥 This command only works in groups.'
  if (plugin.botAdmin && !(await ctx.isBotAdmin())) {
    return '🛡️ You need to be an admin of this group to use this command.'
  }
  return null
}

async function handleMessage({ sock, userId, msg }) {
  const { key } = msg
  if (!msg.message || !key?.remoteJid) return
  if (key.remoteJid === 'status@broadcast' || key.remoteJid.endsWith('@newsletter')) return
  if (isDuplicate(userId, key.id)) return

  const sentAt = toSeconds(msg.messageTimestamp)
  if (sentAt && Date.now() / 1000 - sentAt > MAX_AGE_SECONDS) return

  const content = normalizeMessageContent(msg.message)
  if (!content) return

  const user = users.get(userId)
  if (!user || user.banned) return

  const prefix = settings.get(userId, 'prefix', config.prefix)
  const ctx = buildContext({ sock, msg, content, userId, user, prefix })

  if (!key.fromMe) {
    stats.bump(userId, 'messages')

    // Passive hooks (antilink, autoreply, ...) watch what OTHER people send.
    // Returning true from a hook stops any further processing of the message.
    for (const plugin of getHooks()) {
      try {
        if ((await plugin.onMessage(ctx)) === true) return
      } catch (err) {
        log.error(`Hook "${plugin.name}" failed:`, err)
      }
    }
  }

  // The bot is private by design: commands only ever run for the owner's own account.
  // Anyone else (people, other bots) is ignored completely, even if they type a command.
  if (!ctx.isOwner) return

  const { text } = ctx
  if (!text || !text.startsWith(prefix)) return

  const body = text.slice(prefix.length).trim()
  if (!body) return
  const [rawCommand, ...args] = body.split(/\s+/)
  const plugin = getPlugin(rawCommand.toLowerCase())
  if (!plugin || typeof plugin.run !== 'function') return

  ctx.command = plugin.name
  ctx.args = args
  ctx.body = body.slice(rawCommand.length).trim()

  try {
    const denied = await authorize(ctx, plugin)
    if (denied) {
      await ctx.reply(denied)
      return
    }

    stats.bump(userId, 'commands')
    activity.add(userId, 'command', `${prefix}${plugin.name} ${ctx.isGroup ? 'in a group' : 'in a private chat'}`)
    await plugin.run(ctx)
  } catch (err) {
    log.error(`Command "${plugin.name}" failed for user ${userId}:`, err)
    await ctx.reply(`⚠️ *${prefix}${plugin.name}* ran into a problem. Please try again in a moment.`).catch(() => {})
  }
}

/**
 * Called when people join, leave, or are promoted/demoted in a group.
 * Lets plugins react with onParticipants(ctx) (welcome and goodbye messages).
 */
export async function handleParticipants({ sock, userId, update }) {
  const groupJid = update?.id
  if (!groupJid) return
  forgetGroup(sock, groupJid) // admin lists may have changed

  const hooks = getParticipantHooks()
  if (!hooks.length) return
  const user = users.get(userId)
  if (!user || user.banned) return

  const toJid = (p) => stripDevice(typeof p === 'string' ? p : p?.id || p?.phoneNumber || p?.jid)
  const ctx = {
    sock,
    user,
    jid: groupJid,
    isGroup: true,
    action: update.action,
    author: stripDevice(update.author),
    participants: (update.participants ?? []).map(toJid).filter(Boolean),
    botIds: [sock.user?.id, sock.user?.lid].filter(Boolean).map(userPart),
    group: () => fetchGroup(sock, groupJid),
    groupSetting: (name, fallback = null) => groupSettings.get(userId, groupJid, name, fallback),
    send: (body, extra = {}) =>
      sock.sendMessage(groupJid, typeof body === 'string' ? { text: body, ...extra } : body),
  }

  for (const plugin of hooks) {
    try {
      await plugin.onParticipants(ctx)
    } catch (err) {
      log.error(`Participant hook "${plugin.name}" failed:`, err)
    }
  }
}

/** Entry point called by the session manager for every messages.upsert event. */
export function handleUpsert({ sock, userId, upsert }) {
  // "append" can carry what the owner typed on their own phone; only those messages matter there.
  if (upsert.type !== 'notify' && upsert.type !== 'append') return
  for (const msg of upsert.messages) {
    if (upsert.type === 'append' && !msg.key?.fromMe) continue
    handleMessage({ sock, userId, msg }).catch((err) => log.error('Message handling failed:', err))
  }
}
