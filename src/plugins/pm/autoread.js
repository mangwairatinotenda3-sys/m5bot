const MODES = ['off', 'all', 'pm']

const modeOf = (ctx) => ctx.setting('autoread', 'off')

export default {
  name: 'autoread',
  description: 'Mark messages as read (blue ticks) automatically',
  usage: 'autoread <off | all | pm>',

  async run(ctx) {
    const sub = (ctx.args[0] || '').toLowerCase()
    const p = ctx.prefix

    if (MODES.includes(sub)) {
      ctx.setSetting('autoread', sub)
      await ctx.reply(
        {
          off: '👁️ Auto-read is *off*.',
          all: '👁️ Auto-read is *on* for private chats and groups. People see blue ticks right away.',
          pm: '👁️ Auto-read is *on* for private chats only.',
        }[sub],
      )
      return
    }

    await ctx.reply(
      [
        '👁️ *Auto-read*',
        `*Status:* ${modeOf(ctx)}`,
        '',
        `*${p}autoread all* — private chats and groups`,
        `*${p}autoread pm* — private chats only`,
        `*${p}autoread off*`,
      ].join('\n'),
    )
  },

  async onMessage(ctx) {
    const mode = modeOf(ctx)
    if (mode === 'off' || (mode === 'pm' && ctx.isGroup)) return
    await ctx.sock.readMessages([ctx.key]).catch(() => {})
  },
}
