export default {
  name: 'autostatus',
  aliases: ['autoview'],
  description: "Watch your contacts' statuses automatically",
  usage: 'autostatus <on | off>',

  async run(ctx) {
    const sub = (ctx.args[0] || '').toLowerCase()
    const on = ctx.setting('autostatus', false) === true

    if (sub === 'on' || sub === 'off') {
      ctx.setSetting('autostatus', sub === 'on')
      await ctx.reply(
        sub === 'on'
          ? '👀 Auto-status is *on*. Statuses are marked as viewed as soon as they are posted, so people can see you watched.'
          : '👀 Auto-status is *off*.',
      )
      return
    }
    await ctx.reply(`👀 *Auto-status:* ${on ? 'on' : 'off'}\n\n*${ctx.prefix}autostatus on* / *off*`)
  },

  async onStatus(ctx) {
    if (ctx.setting('autostatus', false) !== true) return
    await ctx.sock.readMessages([ctx.key]).catch(() => {})
  },
}
