const MODES = ['off', 'reject', 'block']
const DEFAULT_MESSAGE = "Sorry, I can't take calls. Please send a message instead."
const NOTICE_COOLDOWN_MS = 60 * 60 * 1000
const MAX_TEXT = 500

const configOf = (ctx) => ({ mode: 'off', text: null, ...(ctx.setting('anticall', {}) ?? {}) })

const notified = new Map() // caller -> last time we sent the notice (memory only)

export default {
  name: 'anticall',
  aliases: ['nocalls'],
  description: 'Reject incoming calls automatically',
  usage: 'anticall <off | on | block>   |   anticall message <text>',

  async run(ctx) {
    const cfg = configOf(ctx)
    const sub = (ctx.args[0] || '').toLowerCase()
    const p = ctx.prefix
    const save = (patch) => ctx.setSetting('anticall', { ...cfg, ...patch })

    if (sub === 'on' || sub === 'reject') {
      save({ mode: 'reject' })
      await ctx.reply('📵 Anti-call is *on*: calls are rejected and the caller gets a short message.')
      return
    }
    if (sub === 'block') {
      save({ mode: 'block' })
      await ctx.reply('📵 Anti-call is *on*: calls are rejected and the caller is *blocked*.\nUse *' + p + 'unblock <number>* to undo a block.')
      return
    }
    if (sub === 'off') {
      save({ mode: 'off' })
      await ctx.reply('📞 Anti-call is *off*.')
      return
    }
    if (sub === 'message') {
      const text = ctx.body.replace(/^message\s*/i, '').trim()
      if (!text) {
        await ctx.reply(`❌ Write the message after *${p}anticall message*.\nOr *${p}anticall message reset* for the default.`)
        return
      }
      if (text.toLowerCase() === 'reset') {
        save({ text: null })
        await ctx.reply('✅ The anti-call message is back to the default.')
        return
      }
      if (text.length > MAX_TEXT) {
        await ctx.reply(`❌ That message is too long (maximum ${MAX_TEXT} characters).`)
        return
      }
      save({ text })
      await ctx.reply('✅ Anti-call message saved.')
      return
    }

    await ctx.reply(
      [
        '📵 *Anti-call*',
        `*Status:* ${cfg.mode === 'off' ? 'off' : cfg.mode === 'block' ? 'on (reject and block)' : 'on (reject)'}`,
        `*Message to callers:* ${cfg.text || DEFAULT_MESSAGE}`,
        '',
        `*${p}anticall on*  — reject calls`,
        `*${p}anticall block*  — reject and block the caller`,
        `*${p}anticall off*`,
        `*${p}anticall message <text>*`,
      ].join('\n'),
    )
  },

  /** Rejects calls as they ring. */
  async onCall(ctx) {
    const cfg = configOf(ctx)
    if (!MODES.includes(cfg.mode) || cfg.mode === 'off') return
    const { call } = ctx
    if (call.status !== 'offer' || call.isGroup || !call.from || !call.id) return

    try {
      await ctx.sock.rejectCall(call.id, call.from)
    } catch {
      return
    }

    const now = Date.now()
    if (now - (notified.get(call.from) ?? 0) > NOTICE_COOLDOWN_MS) {
      notified.set(call.from, now)
      if (notified.size > 300) notified.delete(notified.keys().next().value)
      await ctx.sock.sendMessage(call.from, { text: cfg.text || DEFAULT_MESSAGE }).catch(() => {})
    }
    if (cfg.mode === 'block') await ctx.sock.updateBlockStatus(call.from, 'block').catch(() => {})
  },
}
