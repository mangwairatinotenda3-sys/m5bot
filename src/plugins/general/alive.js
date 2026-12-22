import { config } from '../../config.js'
import { sessions } from '../../core/sessionManager.js'
import { formatBytes, formatDuration } from '../../utils/format.js'

export default {
  name: 'alive',
  aliases: ['uptime', 'status'],
  category: 'general',
  description: 'Show that the bot is online and for how long',
  usage: 'alive',

  async run(ctx) {
    const session = sessions.get(ctx.user.id)
    const connectedFor = session?.connectedAt ? formatDuration(Date.now() - session.connectedAt) : 'just now'

    const lines = [
      `✅ *${config.botName} is online*`,
      '',
      `*Connected for:* ${connectedFor}`,
      `*Server uptime:* ${formatDuration(process.uptime() * 1000)}`,
      `*Memory:* ${formatBytes(process.memoryUsage().rss)}`,
      `*Node:* ${process.version}`,
    ]
    if (ctx.isSudo) lines.push(`*Linked numbers online:* ${sessions.connectedCount()}`)

    await ctx.reply(lines.join('\n'))
  },
}
