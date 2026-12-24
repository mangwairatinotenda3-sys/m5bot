import { getJson } from '../../utils/http.js'
import { HttpError, guarded } from '../../utils/tool.js'

export default {
  name: 'define',
  aliases: ['dict', 'meaning'],
  description: 'English dictionary: meaning and examples of a word',
  usage: 'define <word>',

  run: guarded(async (ctx) => {
    const word = ctx.body.trim().toLowerCase()
    if (!word || word.split(/\s+/).length > 3 || word.length > 40) {
      await ctx.reply(`Type one word after *${ctx.prefix}define*. Example: ${ctx.prefix}define serendipity`)
      return
    }
    let data
    try {
      data = await getJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`)
    } catch (err) {
      if (err instanceof HttpError && err.status === 404) {
        await ctx.reply(`🔎 I couldn't find "${word}". Check the spelling.`)
        return
      }
      throw err
    }
    const entry = Array.isArray(data) ? data[0] : null
    if (!entry?.meanings?.length) {
      await ctx.reply(`🔎 I couldn't find "${word}".`)
      return
    }
    const phonetic = entry.phonetic || entry.phonetics?.find((p) => p.text)?.text
    const lines = [`📖 *${entry.word}*${phonetic ? `  ${phonetic}` : ''}`]
    for (const meaning of entry.meanings.slice(0, 3)) {
      lines.push('', `_${meaning.partOfSpeech}_`)
      for (const [i, def] of meaning.definitions.slice(0, 2).entries()) {
        lines.push(`${i + 1}. ${def.definition}`)
        if (def.example && i === 0) lines.push(`   e.g. "${def.example}"`)
      }
    }
    await ctx.reply(lines.join('\n'))
  }),
}
