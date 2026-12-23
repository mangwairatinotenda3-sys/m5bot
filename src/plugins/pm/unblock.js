import { userPart } from '../../utils/group.js'
import { pickTargets } from './block.js'

export default {
  name: 'unblock',
  description: 'Unblock a number',
  usage: 'unblock <number | @user>',

  async run(ctx) {
    const targets = pickTargets(ctx)
    if (!targets.length) {
      await ctx.reply(`❌ Tell me who to unblock.\nExample: *${ctx.prefix}unblock 263770000000*\nSee who is blocked with *${ctx.prefix}blocklist*.`)
      return
    }

    const lines = []
    for (const jid of targets) {
      try {
        await ctx.sock.updateBlockStatus(jid, 'unblock')
        lines.push(`✅ Unblocked +${userPart(jid)}`)
      } catch {
        lines.push(`⚠️ Could not unblock +${userPart(jid)}.`)
      }
    }
    await ctx.reply(lines.join('\n'))
  },
}
