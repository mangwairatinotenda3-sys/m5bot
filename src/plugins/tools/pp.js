import { getBuffer } from '../../utils/http.js'
import { guarded } from '../../utils/tool.js'

export default {
  name: 'pp',
  aliases: ['getpp', 'dp'],
  description: 'Get a profile picture (a person, or this group)',
  usage: 'pp (in a chat: that person or group) · pp @person · reply to someone',

  run: guarded(async (ctx) => {
    const target = ctx.targets[0] ?? ctx.jid
    let url = null
    try {
      url = await ctx.sock.profilePictureUrl(target, 'image')
    } catch {
      url = null
    }
    if (!url) {
      await ctx.reply("⚠️ I couldn't get a profile picture. There may be none, or it is hidden from you.")
      return
    }
    const image = await getBuffer(url, { maxBytes: 10 * 1024 * 1024 })
    await ctx.reply({ image, caption: target.endsWith('@g.us') ? '👥 Group picture' : '🖼️ Profile picture' })
  }),
}
