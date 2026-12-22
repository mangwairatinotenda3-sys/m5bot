export default {
  name: 'setprefix',
  aliases: ['prefix'],
  category: 'general',
  description: 'Change the symbol that starts a command',
  usage: 'setprefix <symbol>',

  async run(ctx) {
    const wanted = ctx.args[0]

    if (!wanted) {
      await ctx.reply(`ℹ️ The current prefix is *${ctx.prefix}*\nTo change it: *${ctx.prefix}setprefix !*`)
      return
    }
    if (wanted.length > 3) {
      await ctx.reply('❌ The prefix can be at most 3 characters long.')
      return
    }
    if (/[\p{L}\p{N}]/u.test(wanted)) {
      await ctx.reply('❌ Use a symbol such as . ! # / $ — letters and numbers are not allowed.')
      return
    }

    ctx.setSetting('prefix', wanted)
    await ctx.reply(`✅ Prefix changed to *${wanted}*\nFrom now on, send *${wanted}menu*.`)
  },
}
