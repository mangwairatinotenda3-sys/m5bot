import { userPart } from '../../utils/group.js'

const SHOWN = 60

export default {
  name: 'blocklist',
  aliases: ['blocked'],
  description: 'Show the numbers you have blocked',
  usage: 'blocklist',

  async run(ctx) {
    const list = (await ctx.sock.fetchBlocklist().catch(() => null)) ?? null
    if (!list) {
      await ctx.reply('⚠️ I could not load your block list right now. Please try again.')
      return
    }
    if (!list.length) {
      await ctx.reply('✅ You have not blocked anyone.')
      return
    }
    const lines = [`🚫 *Blocked (${list.length})*`, ...list.slice(0, SHOWN).map((jid) => `• +${userPart(jid)}`)]
    if (list.length > SHOWN) lines.push(`…and ${list.length - SHOWN} more`)
    await ctx.reply(lines.join('\n'))
  },
}
