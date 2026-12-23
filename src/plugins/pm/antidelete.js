import { downloadMediaMessage } from '@whiskeysockets/baileys'
import { userPart } from '../../utils/group.js'

const MAX_ENTRIES = 600
const MAX_AGE_MS = 2 * 60 * 60 * 1000 // remember messages for 2 hours
const MAX_MEDIA_BYTES = 3 * 1024 * 1024 // skip files bigger than 3 MB
const MAX_TOTAL_MEDIA_BYTES = 30 * 1024 * 1024
const MEDIA_TYPES = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage']
const SKIPPED_TYPES = new Set(['reactionMessage', 'protocolMessage', 'senderKeyDistributionMessage', 'pollUpdateMessage'])
const MODES = ['off', 'all', 'pm', 'groups']

/** userId -> { entries: Map<messageId, entry>, mediaBytes } (memory only, never written to disk) */
const caches = new Map()

function cacheFor(userId) {
  let cache = caches.get(userId)
  if (!cache) {
    cache = { entries: new Map(), mediaBytes: 0 }
    caches.set(userId, cache)
  }
  return cache
}

function drop(cache, id) {
  const entry = cache.entries.get(id)
  if (!entry) return
  cache.mediaBytes -= entry.media?.buffer?.length ?? 0
  cache.entries.delete(id)
}

function trim(cache) {
  const now = Date.now()
  for (const [id, entry] of cache.entries) {
    const tooOld = now - entry.at > MAX_AGE_MS
    const tooMany = cache.entries.size > MAX_ENTRIES || cache.mediaBytes > MAX_TOTAL_MEDIA_BYTES
    if (!tooOld && !tooMany) break // oldest first, so the rest are newer
    drop(cache, id)
  }
}

const configOf = (ctx) => ({ mode: 'off', media: true, ...(ctx.setting('antidelete', {}) ?? {}) })
const inScope = (cfg, isGroup) => cfg.mode === 'all' || (cfg.mode === 'pm' && !isGroup) || (cfg.mode === 'groups' && isGroup)

const isViewOnce = (ctx) => {
  const raw = ctx.msg.message ?? {}
  return Boolean(
    raw.viewOnceMessage ||
      raw.viewOnceMessageV2 ||
      raw.viewOnceMessageV2Extension ||
      ctx.content[ctx.type]?.viewOnce,
  )
}

const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

function mediaPayload(entry) {
  const { buffer, mimetype, fileName, ptt, gif } = entry.media
  const caption = entry.text || undefined
  switch (entry.type) {
    case 'imageMessage':
      return { image: buffer, caption }
    case 'videoMessage':
      return { video: buffer, caption, gifPlayback: gif }
    case 'audioMessage':
      return { audio: buffer, mimetype: mimetype || 'audio/ogg; codecs=opus', ptt }
    case 'stickerMessage':
      return { sticker: buffer }
    default:
      return { document: buffer, mimetype: mimetype || 'application/octet-stream', fileName: fileName || 'file' }
  }
}

export default {
  name: 'antidelete',
  aliases: ['antidel'],
  description: 'Save messages people delete, and send them to your own chat',
  usage: 'antidelete <off | all | pm | groups>   |   antidelete media <on | off>',

  async run(ctx) {
    const cfg = configOf(ctx)
    const sub = (ctx.args[0] || '').toLowerCase()
    const p = ctx.prefix
    const save = (patch) => ctx.setSetting('antidelete', { ...cfg, ...patch })

    if (MODES.includes(sub)) {
      save({ mode: sub })
      if (sub === 'off') caches.delete(ctx.user.id)
      const text = {
        off: '🗑️ Anti-delete is now *off*. Everything it remembered was erased.',
        all: '🗑️ Anti-delete is *on* for private chats and groups.',
        pm: '🗑️ Anti-delete is *on* for private chats only.',
        groups: '🗑️ Anti-delete is *on* for groups only.',
      }[sub]
      await ctx.reply(text)
      return
    }
    if (sub === 'media') {
      const value = (ctx.args[1] || '').toLowerCase()
      if (value !== 'on' && value !== 'off') {
        await ctx.reply(`❌ Use *${p}antidelete media on* or *${p}antidelete media off*.`)
        return
      }
      save({ media: value === 'on' })
      await ctx.reply(
        value === 'on'
          ? '✅ Pictures, videos, voice notes, stickers and files (up to 3 MB) are saved too.'
          : '✅ Only text is saved now. This also uses less data.',
      )
      return
    }

    await ctx.reply(
      [
        '🗑️ *Anti-delete*',
        `*Status:* ${cfg.mode === 'off' ? 'off' : cfg.mode === 'all' ? 'on (private chats and groups)' : cfg.mode === 'pm' ? 'on (private chats)' : 'on (groups)'}`,
        `*Media:* ${cfg.media ? 'saved (up to 3 MB each)' : 'not saved'}`,
        '',
        'When someone deletes a message for everyone, I send it to your "Message yourself" chat.',
        '',
        `*${p}antidelete all* / *pm* / *groups* / *off*`,
        `*${p}antidelete media on* / *off*`,
        '',
        'I only remember the last 2 hours, and only while I am running. Nothing is stored on disk. View-once messages are never saved.',
      ].join('\n'),
    )
  },

  /** Remembers what other people send. */
  async onMessage(ctx) {
    const cfg = configOf(ctx)
    if (cfg.mode === 'off' || !inScope(cfg, ctx.isGroup)) return
    if (SKIPPED_TYPES.has(ctx.type) || isViewOnce(ctx)) return

    const cache = cacheFor(ctx.user.id)
    const entry = {
      id: ctx.key.id,
      chat: ctx.jid,
      sender: ctx.sender,
      name: ctx.pushName,
      at: Date.now(),
      type: ctx.type,
      text: ctx.text,
      media: null,
      mediaNote: '',
    }
    cache.entries.set(entry.id, entry)

    if (MEDIA_TYPES.includes(ctx.type)) {
      const info = ctx.content[ctx.type] ?? {}
      const size = Number(info.fileLength ?? 0)
      if (!cfg.media) entry.mediaNote = 'media saving is off'
      else if (size > MAX_MEDIA_BYTES) entry.mediaNote = 'too large to save'
      else {
        try {
          const buffer = await downloadMediaMessage(ctx.msg, 'buffer', {}, { reuploadRequest: ctx.sock.updateMediaMessage })
          if (buffer?.length && buffer.length <= MAX_MEDIA_BYTES) {
            entry.media = {
              buffer,
              mimetype: info.mimetype,
              fileName: info.fileName,
              ptt: Boolean(info.ptt),
              gif: Boolean(info.gifPlayback),
            }
            cache.mediaBytes += buffer.length
          } else entry.mediaNote = 'too large to save'
        } catch {
          entry.mediaNote = 'could not be downloaded'
        }
      }
    }
    trim(cache)
  },

  /** Sends a deleted message to your own chat. */
  async onRevoke(ctx) {
    const cfg = configOf(ctx)
    if (cfg.mode === 'off' || !inScope(cfg, ctx.isGroup)) return

    const cache = cacheFor(ctx.user.id)
    const entry = cache.entries.get(ctx.id)
    if (!entry) return // sent before I started watching, or too long ago
    const saved = { ...entry }
    drop(cache, ctx.id)

    const number = userPart(saved.sender)
    const who = saved.name ? `${saved.name} (+${number})` : `+${number}`
    let where = 'a private chat'
    if (ctx.isGroup) {
      const group = await ctx.group().catch(() => null)
      where = `the group *${group?.subject || 'unknown'}*`
    }

    const lines = ['🗑️ *Deleted message*', `*From:* ${who}`, `*In:* ${where}`, `*Sent at:* ${clock(saved.at)}`]
    if (saved.text && !saved.media) lines.push('', saved.text)
    if (!saved.media && MEDIA_TYPES.includes(saved.type)) {
      lines.push('', `(${saved.type.replace('Message', '')} — ${saved.mediaNote || 'not saved'})`)
    }
    await ctx.sendToSelf(lines.join('\n'))
    if (saved.media) await ctx.sendToSelf(mediaPayload(saved))
  },
}
