const DEFAULT_TEXT = "Hi {name}! I'm not available right now, but I'll get back to you as soon as I can."
const DEFAULT_COOLDOWN_HOURS = 6
const OWNER_ACTIVE_MS = 15 * 60 * 1000 // stay quiet while you are chatting with them yourself
const MAX_TEXT = 1000
const MAX_REMEMBERED = 500

// Message types that are not "someone writing to you".
const IGNORED_TYPES = new Set([
  'reactionMessage',
  'protocolMessage',
  'senderKeyDistributionMessage',
  'pollUpdateMessage',
  'keepInChatMessage',
])

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const configOf = (ctx) => ({
  on: false,
  text: null,
  cooldown: DEFAULT_COOLDOWN_HOURS,
  ...(ctx.setting('autoreply', {}) ?? {}),
})

const render = (template, name) => template.replace(/\{name\}/gi, name || 'there').trim()

export default {
  name: 'autoreply',
  aliases: ['away'],
  description: 'Reply automatically when someone messages you privately',
  usage: 'autoreply <on | off | set <text> | reset | cooldown <hours> | test>',

  async run(ctx) {
    const cfg = configOf(ctx)
    const sub = (ctx.args[0] || '').toLowerCase()
    const p = ctx.prefix
    const save = (patch) => ctx.setSetting('autoreply', { ...cfg, ...patch })

    if (sub === 'on') {
      save({ on: true })
      await ctx.reply(
        `✅ Auto-reply is *on*.\nPeople who message you privately get your reply once every ${cfg.cooldown} hour${cfg.cooldown === 1 ? '' : 's'}.\nIt stays quiet in groups and while you are chatting with that person.`,
      )
      return
    }
    if (sub === 'off') {
      save({ on: false })
      await ctx.reply('✅ Auto-reply is *off*.')
      return
    }
    if (sub === 'reset') {
      save({ text: null })
      await ctx.reply('✅ The auto-reply text is back to the default.')
      return
    }
    if (sub === 'set') {
      const text = ctx.body.replace(/^set\s*/i, '').trim()
      if (!text) {
        await ctx.reply(`❌ Write the reply after *${p}autoreply set*.\nExample: *${p}autoreply set Hi {name}, I'm busy. I'll reply tonight.*`)
        return
      }
      if (text.length > MAX_TEXT) {
        await ctx.reply(`❌ That message is too long (maximum ${MAX_TEXT} characters).`)
        return
      }
      save({ text })
      await ctx.reply(`✅ Auto-reply text saved. Send *${p}autoreply test* to preview it.`)
      return
    }
    if (sub === 'cooldown') {
      const hours = Number(ctx.args[1])
      if (!Number.isInteger(hours) || hours < 1 || hours > 72) {
        await ctx.reply(`❌ Give a whole number of hours from 1 to 72.\nExample: *${p}autoreply cooldown 12*`)
        return
      }
      save({ cooldown: hours })
      await ctx.reply(`✅ Each person gets the reply at most once every *${hours} hour${hours === 1 ? '' : 's'}*.`)
      return
    }
    if (sub === 'test') {
      await ctx.reply(render(cfg.text || DEFAULT_TEXT, ctx.pushName))
      return
    }

    await ctx.reply(
      [
        '💬 *Auto-reply*',
        `*Status:* ${cfg.on ? 'on' : 'off'}`,
        `*Repeat after:* ${cfg.cooldown} hour${cfg.cooldown === 1 ? '' : 's'}`,
        `*Text:* ${cfg.text || DEFAULT_TEXT}`,
        '',
        `*${p}autoreply on* / *off*`,
        `*${p}autoreply set <text>*   (use {name} for their name)`,
        `*${p}autoreply cooldown <hours>*`,
        `*${p}autoreply reset*`,
        `*${p}autoreply test*`,
      ].join('\n'),
    )
  },

  /** Answers people who write to you privately. */
  async onMessage(ctx) {
    if (ctx.isGroup || IGNORED_TYPES.has(ctx.type)) return
    const cfg = configOf(ctx)
    if (!cfg.on) return
    if (ctx.ownerActive(OWNER_ACTIVE_MS)) return

    const now = Date.now()
    const cooldownMs = cfg.cooldown * 3600 * 1000
    const seen = ctx.setting('autoreply_seen', {}) ?? {}
    if (seen[ctx.jid] && now - seen[ctx.jid] < cooldownMs) return

    // Remember first, so a burst of messages only gets one reply.
    seen[ctx.jid] = now
    const fresh = Object.entries(seen)
      .filter(([, at]) => now - at < cooldownMs)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_REMEMBERED)
    ctx.setSetting('autoreply_seen', Object.fromEntries(fresh))

    // Look human: show "typing..." for a moment before answering.
    try {
      await ctx.sock.sendPresenceUpdate('composing', ctx.jid)
      await sleep(1200 + Math.floor(Math.random() * 1500))
      await ctx.send(render(cfg.text || DEFAULT_TEXT, ctx.pushName))
      await ctx.sock.sendPresenceUpdate('paused', ctx.jid)
    } catch {
      // not being able to reply is not worth crashing over
    }
  },
}
