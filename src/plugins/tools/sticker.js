import { downloadFound, ensureFfmpeg, findMedia, makeSticker, MAX_STICKER_SECONDS } from '../../utils/media.js'
import { guarded, ToolError } from '../../utils/tool.js'

const MAX_INPUT = 25 * 1024 * 1024
const DEFAULTS = { pack: 'M5 Bot', author: '' }

export const stickerDefaults = (ctx) => ({ ...DEFAULTS, ...(ctx.setting('sticker', {}) ?? {}) })

/** "My Pack | Me" -> { pack, author }. Missing parts are left undefined. */
export function parsePackInfo(text) {
  const [pack, ...rest] = String(text).split('|')
  const author = rest.join('|')
  return {
    pack: pack.trim().slice(0, 60) || undefined,
    author: rest.length ? author.trim().slice(0, 60) : undefined,
  }
}

export default {
  name: 'sticker',
  aliases: ['s', 'stiker'],
  description: 'Make a sticker from a picture, GIF or short video',
  usage: 'sticker (send or reply to a picture/video) · sticker crop · sticker My Pack | Me · sticker set Pack | Author · sticker reset',

  run: guarded(async (ctx) => {
    const first = (ctx.args[0] ?? '').toLowerCase()

    if (first === 'set') {
      const info = parsePackInfo(ctx.args.slice(1).join(' '))
      if (!info.pack && info.author === undefined) {
        await ctx.reply(`Usage: ${ctx.prefix}sticker set Pack name | Author name`)
        return
      }
      const next = { ...stickerDefaults(ctx), ...(info.pack ? { pack: info.pack } : {}), ...(info.author !== undefined ? { author: info.author } : {}) }
      ctx.setSetting('sticker', next)
      await ctx.reply(`✅ New stickers will say:\n*Pack:* ${next.pack}\n*Author:* ${next.author || '(empty)'}`)
      return
    }
    if (first === 'reset') {
      ctx.setSetting('sticker', {})
      await ctx.reply(`✅ Sticker pack info is back to the default (${DEFAULTS.pack}).`)
      return
    }

    const found = findMedia(ctx, ['image', 'video'])
    if (!found) {
      await ctx.reply(`Send or reply to a picture, GIF or short video with *${ctx.prefix}sticker*.`)
      return
    }
    if (found.viewOnce) throw new ToolError("I don't use view-once media.")

    let crop = false
    const words = [...ctx.args]
    const at = words.findIndex((w) => w.toLowerCase() === 'crop')
    if (at !== -1) {
      crop = true
      words.splice(at, 1)
    }
    const info = parsePackInfo(words.join(' '))
    const defaults = stickerDefaults(ctx)
    const pack = info.pack ?? defaults.pack
    const author = info.author ?? defaults.author

    const animated = found.kind === 'video' || Boolean(found.node.gifPlayback)
    const seconds = Number(found.node.seconds ?? 0)

    await ensureFfmpeg()
    await ctx.react('⏳')
    try {
      const input = await downloadFound(ctx, found, MAX_INPUT)
      const webp = await makeSticker(input, { animated, crop, pack, author })
      await ctx.reply({ sticker: webp })
      await ctx.react('✅')
      if (animated && seconds > MAX_STICKER_SECONDS) {
        await ctx.send(`ℹ️ Stickers can only be ${MAX_STICKER_SECONDS} seconds long, so I used the first ${MAX_STICKER_SECONDS} seconds.`)
      }
    } catch (err) {
      await ctx.react('❌').catch(() => {})
      throw err
    }
  }),
}
