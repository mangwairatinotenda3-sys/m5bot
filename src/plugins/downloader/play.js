import { quotedText } from '../../utils/group.js'
import { knight, pickMedia, sendFromUrl, withProgress } from '../../utils/knight.js'
import { guarded, ToolError } from '../../utils/tool.js'

export default {
  name: 'play',
  aliases: ['song', 'music'],
  category: 'downloader',
  description: 'Search a song on YouTube and send it as audio',
  usage: 'play <song name>',

  run: guarded(async (ctx) => {
    const query = (ctx.body || quotedText(ctx)).trim()
    if (!query) {
      await ctx.reply(`Type the song name.\nExample: ${ctx.prefix}play perfect ed sheeran`)
      return
    }
    await withProgress(ctx, async () => {
      const { result } = await knight('/api/ytmp3', { query })
      const [file] = pickMedia(result)
      if (!file) throw new ToolError(`I could not find "${query}".`)
      if (result.thumbnail) {
        await ctx.reply({ image: { url: result.thumbnail }, caption: `🎵 *${result.title ?? query}*` }).catch(() => {})
      }
      await sendFromUrl(ctx, file, { kind: 'audio', title: result.title })
    })
  }),
}
