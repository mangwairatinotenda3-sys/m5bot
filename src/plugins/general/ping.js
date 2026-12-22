export default {
  name: 'ping',
  aliases: ['speed'],
  category: 'general',
  description: 'Check how fast the bot answers',
  usage: 'ping',

  async run(ctx) {
    const start = Date.now()
    const sent = await ctx.reply('🏓 Pinging...')
    const ms = Date.now() - start
    const text = `🏓 *Pong!* ${ms} ms`

    try {
      await ctx.sock.sendMessage(ctx.jid, { text, edit: sent.key })
    } catch {
      await ctx.reply(text)
    }
  },
}
