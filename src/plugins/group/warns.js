import { warns } from '../../db/index.js'
import { findParticipant, memberKey, mentionTag, parseTargets } from '../../utils/group.js'
import { warnLimitOf } from '../../utils/warns.js'

const date = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

export default {
  name: 'warns',
  aliases: ['warnlist'],
  description: 'Show warnings in this group, or for one member',
  usage: 'warns [@user]',
  groupOnly: true,

  async run(ctx) {
    const limit = warnLimitOf(ctx)
    const { jids } = parseTargets(ctx)
    const group = await ctx.group()

    if (jids.length) {
      const p = findParticipant(group, jids[0])
      if (!p) {
        await ctx.reply(`⚠️ ${mentionTag(jids[0])} is not in this group.`, { mentions: [jids[0]] })
        return
      }
      const rows = warns.forMember(ctx.user.id, ctx.jid, memberKey(p))
      if (!rows.length) {
        await ctx.reply(`✅ ${mentionTag(p.id)} has no warnings.`, { mentions: [p.id] })
        return
      }
      const lines = [`⚠️ ${mentionTag(p.id)} has *${rows.length}/${limit}* warnings:`]
      rows.forEach((r, i) => lines.push(`${i + 1}. ${r.reason || 'No reason given'} (${date(r.created_at)})`))
      await ctx.reply(lines.join('\n'), { mentions: [p.id] })
      return
    }

    const summary = warns.summary(ctx.user.id, ctx.jid)
    if (!summary.length) {
      await ctx.reply('✅ Nobody has warnings in this group.')
      return
    }
    const lines = [`⚠️ *Warnings in this group* (limit ${limit})`, '']
    const mentions = []
    for (const row of summary) {
      const p = group.participants.find((x) => memberKey(x) === row.member)
      if (p) {
        mentions.push(p.id)
        lines.push(`• ${mentionTag(p.id)}: ${row.n}`)
      } else {
        lines.push(`• +${row.member} (left): ${row.n}`)
      }
    }
    await ctx.reply(lines.join('\n'), { mentions })
  },
}
