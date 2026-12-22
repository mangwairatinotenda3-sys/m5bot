import { forgetGroup } from '../../core/messageHandler.js'
import {
  isAdminRole,
  jidsOf,
  mentionTag,
  parseTargets,
  resolveMembers,
  splitResults,
  tagsOf,
} from '../../utils/group.js'

export default {
  name: 'promote',
  aliases: ['admin'],
  description: 'Make members group admins',
  usage: 'promote @user   (or reply to their message)',
  botAdmin: true,

  async run(ctx) {
    const { jids } = parseTargets(ctx)
    if (!jids.length) {
      await ctx.reply(`❌ Tell me who to promote.\nExample: *${ctx.prefix}promote @name*`)
      return
    }

    const group = await ctx.group()
    const { members, missing } = resolveMembers(group, jids)
    const candidates = members.filter((p) => !isAdminRole(p))
    const already = members.filter((p) => isAdminRole(p))
    const lines = []

    if (candidates.length) {
      const result = await ctx.sock.groupParticipantsUpdate(ctx.jid, jidsOf(candidates), 'promote')
      forgetGroup(ctx.sock, ctx.jid)
      const { ok, failed } = splitResults(candidates, result)
      if (ok.length) lines.push(`⬆️ ${tagsOf(ok)} ${ok.length > 1 ? 'are' : 'is'} now ${ok.length > 1 ? 'admins' : 'an admin'}.`)
      for (const f of failed) lines.push(`⚠️ ${mentionTag(f.target.id)} ${f.why}`)
    }
    for (const p of already) lines.push(`ℹ️ ${mentionTag(p.id)} is already an admin.`)
    for (const jid of missing) lines.push(`⚠️ ${mentionTag(jid)} is not in this group.`)

    await ctx.reply(lines.join('\n'), { mentions: [...jidsOf(members), ...missing] })
  },
}
