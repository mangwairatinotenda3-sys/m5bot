import { quotedText } from './group.js'
import { firstUrl, knight, pickMedia, sendFromUrl, withProgress } from './knight.js'
import { guarded, ToolError } from './tool.js'

const MAX_ITEMS = 10

/** Builds a "send me a link, get the media back" command. */
export function linkDownloader({ name, aliases = [], description, path, example }) {
  return {
    name,
    aliases,
    category: 'downloader',
    description,
    usage: `${name} <link> (or reply to a message with a link)`,

    run: guarded(async (ctx) => {
      const link = firstUrl(ctx.body) ?? firstUrl(quotedText(ctx))
      if (!link) {
        await ctx.reply(`Send a link after *${ctx.prefix}${name}*.\nExample: ${ctx.prefix}${name} ${example}`)
        return
      }
      await withProgress(ctx, async () => {
        const { result } = await knight(path, { url: link })
        const media = pickMedia(result)
        if (!media.length) throw new ToolError('I could not find any media in that link.')
        for (const [i, url] of media.slice(0, MAX_ITEMS).entries()) {
          await sendFromUrl(ctx, url, { caption: i === 0 ? result.title : undefined, title: result.title })
        }
        if (media.length > MAX_ITEMS) await ctx.send(`ℹ️ I sent the first ${MAX_ITEMS} of ${media.length} items.`)
      })
    }),
  }
}
