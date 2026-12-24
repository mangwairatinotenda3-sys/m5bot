import { quotedText } from '../../utils/group.js'
import { knight } from '../../utils/knight.js'
import { guarded, ToolError } from '../../utils/tool.js'

const MAX_CHARS = 3800

export default {
  name: 'lyrics',
  aliases: ['lyric'],
  category: 'ai',
  description: 'Find the lyrics of a song',
  usage: 'lyrics <song name and artist>',

  run: guarded(async (ctx) => {
    const song = (ctx.body || quotedText(ctx)).trim()
    if (!song) {
      await ctx.reply(`Type the song name.\nExample: ${ctx.prefix}lyrics perfect ed sheeran`)
      return
    }
    const { result } = await knight('/api/lyrics', { q: song, query: song, song })
    const body = typeof result === 'string' ? result : result?.lyrics ?? result?.text ?? result?.content
    if (!body || typeof body !== 'string') throw new ToolError(`I could not find lyrics for "${song}".`)

    const title = [result?.title, result?.artist ?? result?.author].filter(Boolean).join(' · ')
    const cut = body.length > MAX_CHARS
    await ctx.reply([`🎤 *${title || song}*`, '', cut ? `${body.slice(0, MAX_CHARS).trimEnd()}…` : body.trim()].join('\n'))
  }),
}
