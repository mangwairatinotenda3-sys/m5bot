export default {
  name: 'jid',
  description: 'Show the WhatsApp ID of this chat and of people you mention',
  usage: 'jid (reply to or @mention someone to see theirs)',

  async run(ctx) {
    const lines = [`*Chat:* ${ctx.jid}`, `*You:* ${ctx.selfJid}`]
    if (ctx.targets.length) lines.push('', ...ctx.targets.map((t) => `*Person:* ${t}`))
    await ctx.reply(lines.join('\n'))
  },
}
