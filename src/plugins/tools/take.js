import { downloadFound, findMedia } from '../../utils/media.js'
import { withStickerExif } from '../../utils/webp.js'
import { guarded, ToolError } from '../../utils/tool.js'
import { parsePackInfo, stickerDefaults } from './sticker.js'

export default {
  name: 'take',
  aliases: ['steal', 'wm'],
  description: 'Change the pack and author name of a sticker',
  usage: 'take Pack | Author (reply to a sticker)',

  run: guarded(async (ctx) => {
    const found = ctx.quoted ? findMedia(ctx, ['sticker']) : null
    if (!found) {
      await ctx.reply(`Reply to a sticker with *${ctx.prefix}take My Pack | My Name*.`)
      return
    }
    const info = parsePackInfo(ctx.body)
    const defaults = stickerDefaults(ctx)
    const pack = info.pack ?? defaults.pack
    const author = info.author ?? defaults.author

    const webp = await downloadFound(ctx, found, 2 * 1024 * 1024)
    let result
    try {
      result = withStickerExif(webp, { pack, author })
    } catch {
      throw new ToolError("That doesn't look like a normal sticker file.")
    }
    await ctx.reply({ sticker: result })
  }),
}
