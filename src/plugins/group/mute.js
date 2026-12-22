import { findParticipant, isAdminRole, memberKey, mentionTag, parseTargets } from '../../utils/group.js'

export default {
  name: 'mute',
  description: "Silence a member: their messages are deleted as soon as they send them",
  usage: 'mute @user   |   mute list',
  botAdmin: true,

  async run(ctx) {
    const muted = ctx.groupSetting('muted', []) ?? []
    const group = await ctx.group()

    if ((ctx.args[0] || '').toLowerCase() === 'list') {
      const entries = muted.map((key) => group.participants.find((p) => memberKey(p) === key)).filter(Boolean)
      if (!entries.length) {
        await ctx.reply('ℹ️ Nobody is muted in this group.')
        return
      }
      await ctx.reply(`🔇 *Muted members*\n${entries.map((p) => `• ${mentionTag(p.id)}`).join('\n')}`, {
        mentions: entries.map((p) => p.id),
      })
      return
    }

    const { jids, selfRemoved } = parseTargets(ctx)
    if (!jids.length) {
      await ctx.reply(
        selfRemoved
          ? "❌ I won't mute your own number."
          : `❌ Tell me who to mute.\nExample: *${ctx.prefix}mute @name*\nTo silence the whole group instead, use *${ctx.prefix}close*.`,
      )
      return
    }

    const lines = []
    const mentions = []
    let next = [...muted]
    for (const jid of jids) {
      const p = findParticipant(group, jid)
      mentions.push(p?.id ?? jid)
      if (!p) lines.push(`⚠️ ${mentionTag(jid)} is not in this group.`)
      else if (isAdminRole(p)) lines.push(`ℹ️ ${mentionTag(p.id)} is an admin and can't be muted.`)
      else if (next.includes(memberKey(p))) lines.push(`ℹ️ ${mentionTag(p.id)} is already muted.`)
      else {
        next.push(memberKey(p))
        lines.push(`🔇 ${mentionTag(p.id)} is muted. Their messages will be deleted.`)
      }
    }
    ctx.setGroupSetting('muted', next)
    await ctx.reply(lines.join('\n'), { mentions })
  },

  /** Deletes messages from muted members. */
  async onMessage(ctx) {
    if (!ctx.isGroup) return
    const muted = ctx.groupSetting('muted', [])
    if (!muted?.length) return

    const group = await ctx.group().catch(() => null)
    if (!group) return
    const p = findParticipant(group, ctx.senderIds)
    if (!p || !muted.includes(memberKey(p))) return

    if (await ctx.isBotAdmin()) {
      await ctx.sock.sendMessage(ctx.jid, { delete: ctx.key })
      return true
    }
  },
}
