export default {
  name: 'link',
  aliases: ['invitelink', 'gclink'],
  description: 'Get the invite link of this group, or reset it',
  usage: 'link   |   link reset',
  botAdmin: true,

  async run(ctx) {
    if ((ctx.args[0] || '').toLowerCase() === 'reset') {
      const code = await ctx.sock.groupRevokeInvite(ctx.jid)
      await ctx.reply(`♻️ The old link no longer works.\n\nNew link:\nhttps://chat.whatsapp.com/${code}`)
      return
    }
    const code = await ctx.sock.groupInviteCode(ctx.jid)
    await ctx.reply(`🔗 *Invite link*\nhttps://chat.whatsapp.com/${code}\n\nTo cancel it: *${ctx.prefix}link reset*`)
  },
}
