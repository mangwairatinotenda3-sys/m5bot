import { warns } from '../../db/index.js'
import { findParticipant, memberKey, mentionTag, parseTargets } from '../../utils/group.js'

export default {
  name: 'resetwarn',
  aliases: ['clearwarn', 'unwarn'],
  description: 'Clear the warnings of a member, or of everyone',
  usage: 'resetwarn @user   |   resetwarn all',
  botAdmin: true,

  async run(ctx) {
    if ((ctx.args[0] || '').toLowerCase() === 'all') {
      const n = warns.clearGroup(ctx.user.id, ctx.jid)
      await ctx.reply(n ? `✅ Cleared ${n} warning${n === 1 ? '' : 's'} for everyone in this group.` : 'ℹ️ There were no warnings to clear.')
      return
    }

    const { jids } = parseTargets(ctx)
    if (!jids.length) {
      await ctx.reply(`❌ Tell me whose warnings to clear.\nExample: *${ctx.prefix}resetwarn @name*  or  *${ctx.prefix}resetwarn all*`)
      return
    }

    const group = await ctx.group()
    const lines = []
    const mentions = []
    for (const jid of jids) {
      const p = findParticipant(group, jid)
      mentions.push(p?.id ?? jid)
      if (!p) {
        lines.push(`⚠️ ${mentionTag(jid)} is not in this group.`)
        continue
      }
      const n = warns.clearMember(ctx.user.id, ctx.jid, memberKey(p))
      lines.push(n ? `✅ Cleared ${n} warning${n === 1 ? '' : 's'} for ${mentionTag(p.id)}.` : `ℹ️ ${mentionTag(p.id)} had no warnings.`)
    }
    await ctx.reply(lines.join('\n'), { mentions })
  },
}
