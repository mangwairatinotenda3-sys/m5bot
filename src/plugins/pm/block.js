import { parseTargets, userPart } from '../../utils/group.js'

export function pickTargets(ctx) {
  const { jids } = parseTargets(ctx)
  if (jids.length) return jids
  // In a private chat with no target, mean the person you are talking to.
  if (!ctx.isGroup && ctx.jid !== ctx.selfJid) return [ctx.jid]
  return []
}

export default {
  name: 'block',
  description: 'Block a number (in a private chat, the person you are talking to)',
  usage: 'block [number | @user]',

  async run(ctx) {
    const targets = pickTargets(ctx)
    if (!targets.length) {
      await ctx.reply(`❌ Tell me who to block.\nExample: *${ctx.prefix}block 263770000000*\nIn a private chat, *${ctx.prefix}block* blocks that person.`)
      return
    }

    const lines = []
    for (const jid of targets) {
      try {
        await ctx.sock.updateBlockStatus(jid, 'block')
        lines.push(`🚫 Blocked +${userPart(jid)}`)
      } catch {
        lines.push(`⚠️ Could not block +${userPart(jid)}.`)
      }
    }
    await ctx.reply(lines.join('\n'))
  },
}
