import { forgetGroup } from '../../core/messageHandler.js'
import { jidsOf, mentionTag, parseTargets, resolveMembers, splitResults, tagsOf } from '../../utils/group.js'

export default {
  name: 'kick',
  aliases: ['remove'],
  description: 'Remove members from the group',
  usage: 'kick @user   (or reply to their message, or type their number)',
  botAdmin: true,

  async run(ctx) {
    const { jids, selfRemoved } = parseTargets(ctx)
    if (!jids.length) {
      await ctx.reply(
        selfRemoved
          ? "❌ I won't remove your own number."
          : `❌ Tell me who to remove.\nExample: *${ctx.prefix}kick @name*, or reply to their message with *${ctx.prefix}kick*.`,
      )
      return
    }

    const group = await ctx.group()
    const { members, missing } = resolveMembers(group, jids)
    const lines = []

    if (members.length) {
      const result = await ctx.sock.groupParticipantsUpdate(ctx.jid, jidsOf(members), 'remove')
      forgetGroup(ctx.sock, ctx.jid)
      const { ok, failed } = splitResults(members, result)
      if (ok.length) lines.push(`✅ Removed ${tagsOf(ok)}`)
      for (const f of failed) lines.push(`⚠️ ${mentionTag(f.target.id)} ${f.why}`)
    }
    for (const jid of missing) lines.push(`⚠️ ${mentionTag(jid)} is not in this group.`)

    await ctx.reply(lines.join('\n'), { mentions: [...jidsOf(members), ...missing] })
  },
}
