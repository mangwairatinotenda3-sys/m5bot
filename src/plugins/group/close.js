import { forgetGroup } from '../../core/messageHandler.js'

export default {
  name: 'close',
  aliases: ['lock'],
  description: 'Only admins can send messages',
  usage: 'close',
  botAdmin: true,

  async run(ctx) {
    const group = await ctx.group()
    if (group.announce) {
      await ctx.reply('ℹ️ The group is already closed. Only admins can send messages.')
      return
    }
    await ctx.sock.groupSettingUpdate(ctx.jid, 'announcement')
    forgetGroup(ctx.sock, ctx.jid)
    await ctx.reply('🔒 The group is now *closed*. Only admins can send messages.')
  },
}
