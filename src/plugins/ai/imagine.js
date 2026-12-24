import { quotedText } from '../../utils/group.js'
import { knight, pickMedia, sendFromUrl, withProgress } from '../../utils/knight.js'
import { guarded, ToolError } from '../../utils/tool.js'

export default {
  name: 'imagine',
  aliases: ['img', 'draw', 'aiimage'],
  category: 'ai',
  description: 'Make a picture from a description (AI, free)',
  usage: 'imagine <what to draw>',

  run: guarded(async (ctx) => {
    const prompt = (ctx.body || quotedText(ctx)).trim()
    if (!prompt) {
      await ctx.reply(`Describe the picture.\nExample: ${ctx.prefix}imagine a lion wearing a crown, digital art`)
      return
    }
    if (prompt.length > 500) {
      await ctx.reply('⚠️ Please keep the description under 500 characters.')
      return
    }
    await withProgress(ctx, async () => {
      const out = await knight('/api/ai/image', { prompt, q: prompt }, { timeoutMs: 120_000 })
      if (out.binary) {
        await ctx.reply({ image: out.binary, caption: prompt.slice(0, 200) })
        return
      }
      const [url] = pickMedia(out.result)
      if (!url) throw new ToolError('The picture service did not return an image. Please try again.')
      await sendFromUrl(ctx, url, { kind: 'image', caption: prompt.slice(0, 200) })
    })
  }),
}
