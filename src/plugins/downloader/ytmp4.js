import { quotedText } from '../../utils/group.js'
import { firstUrl, knight, pickMedia, sendFromUrl, withProgress } from '../../utils/knight.js'
import { guarded, ToolError } from '../../utils/tool.js'

const QUALITIES = ['360', '480', '720']

export default {
  name: 'ytmp4',
  aliases: ['ytvideo', 'ytv', 'video'],
  category: 'downloader',
  description: 'YouTube video or name to MP4 (360, 480 or 720)',
  usage: 'ytmp4 <YouTube link or video name> [360|480|720]',

  run: guarded(async (ctx) => {
    const words = ctx.body.split(/\s+/).filter(Boolean)
    const last = (words.at(-1) ?? '').replace(/p$/i, '')
    const quality = words.length > 1 && QUALITIES.includes(last) ? last : '480'
    if (words.length > 1 && QUALITIES.includes(last)) words.pop()
    const input = words.join(' ') || quotedText(ctx)
    if (!input) {
      await ctx.reply(`Send a YouTube link or a video name.\nExample: ${ctx.prefix}ytmp4 https://youtu.be/dQw4w9WgXcQ 480`)
      return
    }
    const link = firstUrl(input)
    await withProgress(ctx, async () => {
      const { result } = link
        ? await knight('/api/download/ytmp4', { url: link, format: `${quality}p` }, { timeoutMs: 120_000 })
        : await knight('/api/ytmp4', { query: input, format: `${quality}p` }, { timeoutMs: 120_000 })
      const [file] = pickMedia(result)
      if (!file) throw new ToolError('I could not get the video for that.')
      await sendFromUrl(ctx, file, { kind: 'video', caption: result.title, title: result.title })
    })
  }),
}
