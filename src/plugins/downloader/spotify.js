import { quotedText } from '../../utils/group.js'
import { firstUrl, knight, pickMedia, sendFromUrl, withProgress } from '../../utils/knight.js'
import { guarded, ToolError } from '../../utils/tool.js'

export default {
  name: 'spotify',
  aliases: ['sp'],
  category: 'downloader',
  description: 'Download a Spotify track as MP3',
  usage: 'spotify <track link>',

  run: guarded(async (ctx) => {
    const link = firstUrl(ctx.body) ?? firstUrl(quotedText(ctx))
    if (!link || !/spotify\.com\/track\//i.test(link)) {
      await ctx.reply(`Send a Spotify *track* link.\nExample: ${ctx.prefix}spotify https://open.spotify.com/track/67tUdFZHMCS25Ku38hpSJe`)
      return
    }
    await withProgress(ctx, async () => {
      const { result } = await knight('/api/spotify', { url: link })
      const [file] = pickMedia(result)
      if (!file) throw new ToolError('I could not get that track.')
      if (result.thumbnail) {
        await ctx.reply({ image: { url: result.thumbnail }, caption: `🎵 *${result.title ?? 'Track'}*` }).catch(() => {})
      }
      await sendFromUrl(ctx, file, { kind: 'audio', title: result.title })
    })
  }),
}
