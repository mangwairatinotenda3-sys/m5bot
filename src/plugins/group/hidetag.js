import { jidsOf, quotedText } from '../../utils/group.js'

export default {
  name: 'hidetag',
  aliases: ['h', 'notify'],
  description: 'Send a message that notifies everyone without showing the tags',
  usage: 'hidetag <message>   (or reply to a text message)',
  botAdmin: true,

  async run(ctx) {
    const text = ctx.body || quotedText(ctx)
    if (!text) {
      await ctx.reply(`❌ Write the message after the command.\nExample: *${ctx.prefix}hidetag Meeting at 8pm*\nOr reply to a text message with *${ctx.prefix}hidetag*.`)
      return
    }
    const group = await ctx.group()
    await ctx.send({ text, mentions: jidsOf(group.participants) })
  },
}
