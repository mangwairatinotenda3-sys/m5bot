import { downloadFound, findMedia, stickerToPng } from '../../utils/media.js'
import { isAnimatedWebp } from '../../utils/webp.js'
import { guarded, ToolError } from '../../utils/tool.js'

export default {
  name: 'toimg',
  aliases: ['toimage', 'stickertoimg'],
  description: 'Turn a sticker back into a picture',
  usage: 'toimg (reply to a sticker)',

  run: guarded(async (ctx) => {
    const found = ctx.quoted ? findMedia(ctx, ['sticker']) : null
    if (!found) {
      await ctx.reply(`Reply to a sticker with *${ctx.prefix}toimg*.`)
      return
    }
    if (found.node.isAnimated) throw new ToolError("That sticker is animated, and I can only turn still stickers into pictures.")
    const webp = await downloadFound(ctx, found, 2 * 1024 * 1024)
    if (isAnimatedWebp(webp)) throw new ToolError("That sticker is animated, and I can only turn still stickers into pictures.")
    const png = await stickerToPng(webp)
    await ctx.reply({ image: png, caption: '🖼️ Here it is' })
  }),
}
