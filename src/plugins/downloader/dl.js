import { quotedText } from '../../utils/group.js'
import { firstUrl, knight, pickMedia, sendFromUrl, withProgress } from '../../utils/knight.js'
import { guarded, ToolError } from '../../utils/tool.js'

export default {
  name: 'dl',
  aliases: ['download', 'get'],
  category: 'downloader',
  description: 'Download from almost any site (YouTube, Reddit, SoundCloud, Twitch, Vimeo...)',
  usage: 'dl <link> [mp3]   (video by default, add mp3 for audio only)',

  run: guarded(async (ctx) => {
    const link = firstUrl(ctx.body) ?? firstUrl(quotedText(ctx))
    if (!link) {
      await ctx.reply(`Send a link after *${ctx.prefix}dl*.\nExample: ${ctx.prefix}dl https://www.reddit.com/r/.../comments/...\nAdd *mp3* for audio only.`)
      return
    }
    const type = /\bmp3\b/i.test(ctx.body.replace(link, '')) ? 'mp3' : 'mp4'
    await withProgress(ctx, async () => {
      const { result } = await knight('/api/download', { url: link, type }, { timeoutMs: 120_000 })
      const [file] = pickMedia(result)
      if (!file) throw new ToolError('I could not download that link.')
      await sendFromUrl(ctx, file, { kind: type === 'mp3' ? 'audio' : undefined, caption: result.title, title: result.title })
    })
  }),
}
