import { quotedText } from '../../utils/group.js'
import { firstUrl, knight, pickMedia, sendFromUrl, withProgress } from '../../utils/knight.js'
import { guarded, ToolError } from '../../utils/tool.js'

export default {
  name: 'ssweb',
  aliases: ['ss', 'screenshot'],
  category: 'ai',
  description: 'Take a screenshot of a web page',
  usage: 'ssweb <link>',

  run: guarded(async (ctx) => {
    const link = firstUrl(ctx.body) ?? firstUrl(quotedText(ctx))
    if (!link) {
      await ctx.reply(`Send a link.\nExample: ${ctx.prefix}ssweb https://example.com`)
      return
    }
    await withProgress(ctx, async () => {
      const out = await knight('/api/ssweb', { url: link }, { timeoutMs: 90_000 })
      if (out.binary) {
        await ctx.reply({ image: out.binary, caption: link })
        return
      }
      const [url] = pickMedia(out.result)
      if (!url) throw new ToolError('I could not take a screenshot of that page.')
      await sendFromUrl(ctx, url, { kind: 'image', caption: link })
    })
  }),
}
