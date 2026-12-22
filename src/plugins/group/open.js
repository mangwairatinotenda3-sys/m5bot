import { forgetGroup } from '../../core/messageHandler.js'

export default {
  name: 'open',
  aliases: ['unlock'],
  description: 'Let every member send messages',
  usage: 'open',
  botAdmin: true,

  async run(ctx) {
    const group = await ctx.group()
    if (!group.announce) {
      await ctx.reply('ℹ️ The group is already open. Everyone can send messages.')
      return
    }
    await ctx.sock.groupSettingUpdate(ctx.jid, 'not_announcement')
    forgetGroup(ctx.sock, ctx.jid)
    await ctx.reply('🔓 The group is now *open*. Everyone can send messages.')
  },
}
