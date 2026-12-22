import { findParticipant, memberKey, mentionTag, parseTargets } from '../../utils/group.js'

export default {
  name: 'unmute',
  description: 'Let a muted member talk again',
  usage: 'unmute @user   |   unmute all',
  botAdmin: true,

  async run(ctx) {
    const muted = ctx.groupSetting('muted', []) ?? []

    if ((ctx.args[0] || '').toLowerCase() === 'all') {
      ctx.setGroupSetting('muted', [])
      await ctx.reply(muted.length ? `🔊 Unmuted everyone (${muted.length}).` : 'ℹ️ Nobody was muted.')
      return
    }

    const { jids } = parseTargets(ctx)
    if (!jids.length) {
      await ctx.reply(`❌ Tell me who to unmute.\nExample: *${ctx.prefix}unmute @name*  or  *${ctx.prefix}unmute all*`)
      return
    }

    const group = await ctx.group()
    const lines = []
    const mentions = []
    let next = [...muted]
    for (const jid of jids) {
      const p = findParticipant(group, jid)
      mentions.push(p?.id ?? jid)
      if (!p) {
        lines.push(`⚠️ ${mentionTag(jid)} is not in this group.`)
      } else if (!next.includes(memberKey(p))) {
        lines.push(`ℹ️ ${mentionTag(p.id)} was not muted.`)
      } else {
        next = next.filter((key) => key !== memberKey(p))
        lines.push(`🔊 ${mentionTag(p.id)} can talk again.`)
      }
    }
    ctx.setGroupSetting('muted', next)
    await ctx.reply(lines.join('\n'), { mentions })
  },
}
