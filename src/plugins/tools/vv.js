import { downloadMediaMessage, normalizeMessageContent } from '@whiskeysockets/baileys'
import { userPart } from '../../utils/group.js'
import { guarded, ToolError } from '../../utils/tool.js'

const WRAPPERS = ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension']
const KINDS = ['imageMessage', 'videoMessage', 'audioMessage']
const MAX_ENTRIES = 100
const MAX_AGE_MS = 24 * 60 * 60 * 1000
const MAX_BYTES = 50 * 1024 * 1024

/** userId -> Map<messageId, { msg, at }>. Only the message envelope is kept (memory only), never the media. */
const caches = new Map()

function cacheFor(userId) {
  let cache = caches.get(userId)
  if (!cache) {
    cache = new Map()
    caches.set(userId, cache)
  }
  return cache
}

/** Returns { type, node } when the message is a view-once photo, video or voice note. */
function viewOnceMedia(raw) {
  if (!raw) return null
  const content = normalizeMessageContent(raw) ?? {}
  const wrapped = WRAPPERS.some((w) => raw[w])
  for (const type of KINDS) {
    const node = content[type]
    if (node && (wrapped || node.viewOnce)) return { type, node }
  }
  return null
}

function payloadFor({ type, node }, buffer, label) {
  const caption = [node.caption, label].filter(Boolean).join('\n\n')
  if (type === 'imageMessage') return { image: buffer, caption }
  if (type === 'videoMessage') return { video: buffer, caption, gifPlayback: Boolean(node.gifPlayback) }
  return { audio: buffer, mimetype: node.mimetype || 'audio/ogg; codecs=opus', ptt: node.ptt !== false }
}

export default {
  name: 'vv',
  aliases: ['reveal', 'viewonce'],
  description: 'Open a view-once photo, video or voice note and send it to your own chat',
  usage: 'vv (reply to a view-once message) · vv here / vv me (just this once) · vv set here / vv set me (change the default)',

  /** Remember view-once messages as they arrive, so they can still be opened when you reply to them. */
  onMessage(ctx) {
    if (!viewOnceMedia(ctx.msg?.message) || !ctx.msg?.key?.id) return false
    const cache = cacheFor(ctx.user.id)
    cache.set(ctx.msg.key.id, { msg: ctx.msg, at: Date.now() })
    const now = Date.now()
    for (const [id, entry] of cache) {
      if (cache.size <= MAX_ENTRIES && now - entry.at <= MAX_AGE_MS) break // oldest first
      cache.delete(id)
    }
    return false
  },

  run: guarded(async (ctx) => {
    const word = (ctx.args[0] ?? '').toLowerCase()
    const choice = (value) => (value === 'here' || value === 'me' ? value : null)

    if (word === 'set') {
      const picked = choice((ctx.args[1] ?? '').toLowerCase())
      if (!picked) {
        const now = ctx.setting('vv', 'me') === 'here' ? 'the chat where you type it' : 'your own chat'
        await ctx.reply(`Right now I send opened view-once media to ${now}.\nChange it: *${ctx.prefix}vv set me* or *${ctx.prefix}vv set here*`)
        return
      }
      ctx.setSetting('vv', picked)
      await ctx.reply(
        picked === 'me'
          ? '✅ Opened view-once media will go to your own chat (Message yourself).'
          : '✅ Opened view-once media will be sent in the chat where you type the command.',
      )
      return
    }

    if (!ctx.quoted) {
      await ctx.reply(`Reply to a view-once photo, video or voice note with *${ctx.prefix}vv*.`)
      return
    }

    const cached = cacheFor(ctx.user.id).get(ctx.quoted.id)
    const source = cached?.msg ?? {
      key: { remoteJid: ctx.jid, id: ctx.quoted.id, participant: ctx.quoted.sender },
      message: ctx.quoted.message,
    }
    const info = viewOnceMedia(source.message)
    if (!info) {
      await ctx.reply(`⚠️ That is not a view-once photo, video or voice note. Reply to one with *${ctx.prefix}vv*.`)
      return
    }
    if (Number(info.node.fileLength ?? 0) > MAX_BYTES) throw new ToolError('That file is too big (limit 50 MB).')

    let buffer
    try {
      buffer = await downloadMediaMessage(source, 'buffer', {}, { reuploadRequest: ctx.sock.updateMediaMessage })
      if (!buffer?.length) throw new Error('empty')
    } catch {
      throw new ToolError('I could not open that one. It may have expired or been opened already, or it arrived before I was running.')
    }

    // Default is your own chat. "here" is used only if you set it, or type "vv here" for one message.
    const mode = choice(word) ?? (ctx.setting('vv', 'me') === 'here' ? 'here' : 'me')
    const here = mode === 'here'
    const target = here ? ctx.jid : ctx.selfJid
    const from = userPart(ctx.quoted.sender || source.key.participant || source.key.remoteJid)
    const label = `👁️ View-once from +${from}`

    await ctx.sock.sendMessage(target, payloadFor(info, buffer, label), { quoted: here ? ctx.msg : undefined })
    if (info.type === 'audioMessage') await ctx.sock.sendMessage(target, { text: `${label} (voice note)` })
    if (!here && ctx.jid !== ctx.selfJid) await ctx.react('✅')
  }),
}
