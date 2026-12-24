import { quotedText } from '../../utils/group.js'
import { firstUrl, knight, pickMedia, sendFromUrl, withProgress } from '../../utils/knight.js'
import { guarded, ToolError } from '../../utils/tool.js'

export default {
  name: 'ytmp3',
  aliases: ['ytaudio', 'yta', 'mp3'],
  category: 'downloader',
  description: 'YouTube video or song name to MP3',
  usage: 'ytmp3 <YouTube link or song name> [320]',

  run: guarded(async (ctx) => {
    const words = ctx.body.split(/\s+/).filter(Boolean)
    const high = words.at(-1) === '320' && words.length > 1
    if (high) words.pop()
    const input = words.join(' ') || quotedText(ctx)
    if (!input) {
      await ctx.reply(`Send a YouTube link or a song name.\nExample: ${ctx.prefix}ytmp3 never gonna give you up`)
      return
    }
    const link = firstUrl(input)
    await withProgress(ctx, async () => {
      const { result } = link
        ? await knight('/api/download/ytaudio', { url: link, format: high ? '320kbps' : '128kbps' })
        : await knight('/api/ytmp3', { query: input })
      const [file] = pickMedia(result)
      if (!file) throw new ToolError('I could not get the audio for that.')
      await sendFromUrl(ctx, file, { kind: 'audio', title: result.title })
      if (result.title) await ctx.send(`🎵 ${result.title}`)
    })
  }),
}
