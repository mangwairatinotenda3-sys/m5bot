import { forgetGroup } from '../../core/messageHandler.js'
import { isAdminRole, mentionTag, parseTargets, resolveMembers } from '../../utils/group.js'
import { applyWarn, warnLimitOf } from '../../utils/warns.js'

export default {
  name: 'warn',
  description: 'Warn a member. They are removed when they reach the limit (3 by default)',
  usage: 'warn @user [reason]   |   warn limit <1-20>',
  botAdmin: true,

  async run(ctx) {
    if ((ctx.args[0] || '').toLowerCase() === 'limit') {
      const n = Number(ctx.args[1])
      if (!ctx.args[1]) {
        await ctx.reply(`ℹ️ Members are removed after *${warnLimitOf(ctx)}* warnings in this group.\nChange it: *${ctx.prefix}warn limit 5*`)
        return
      }
      if (!Number.isInteger(n) || n < 1 || n > 20) {
        await ctx.reply('❌ The limit must be a whole number from 1 to 20.')
        return
      }
      ctx.setGroupSetting('warnLimit', n)
      await ctx.reply(`✅ Members will now be removed after *${n}* warning${n === 1 ? '' : 's'}.`)
      return
    }

    const { jids, rest } = parseTargets(ctx)
    if (!jids.length) {
      await ctx.reply(`❌ Tell me who to warn.\nExample: *${ctx.prefix}warn @name spamming*`)
      return
    }

    const group = await ctx.group()
    const { members, missing } = resolveMembers(group, jids)
    const reason = rest.join(' ').slice(0, 150)
    const lines = []
    const mentions = []

    for (const p of members) {
      mentions.push(p.id)
      if (isAdminRole(p)) {
        lines.push(`ℹ️ ${mentionTag(p.id)} is an admin. Demote them first if you want to warn them.`)
        continue
      }
      const r = await applyWarn({ ctx, participant: p, reason })
      if (r.kicked) {
        lines.push(`🚫 ${mentionTag(p.id)} reached ${r.limit} warnings and was removed.`)
      } else if (r.kickFailed) {
        lines.push(`⚠️ ${mentionTag(p.id)} reached ${r.limit} warnings, but I could not remove them.`)
      } else {
        lines.push(`⚠️ ${mentionTag(p.id)} warned (${r.count}/${r.limit})${reason ? `\n   Reason: ${reason}` : ''}`)
      }
    }
    for (const jid of missing) {
      mentions.push(jid)
      lines.push(`⚠️ ${mentionTag(jid)} is not in this group.`)
    }

    forgetGroup(ctx.sock, ctx.jid)
    await ctx.reply(lines.join('\n'), { mentions })
  },
}
