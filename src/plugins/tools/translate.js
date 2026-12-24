import { getJson } from '../../utils/http.js'
import { quotedText } from '../../utils/group.js'
import { LANGUAGES, languageList, resolveLanguage } from '../../utils/languages.js'
import { guarded } from '../../utils/tool.js'

const MAX_CHARS = 1500

export default {
  name: 'translate',
  aliases: ['tr', 'trt'],
  description: 'Translate text into another language (default English)',
  usage: 'translate french Good morning · translate sn (reply to a message) · translate langs',

  run: guarded(async (ctx) => {
    if ((ctx.args[0] ?? '').toLowerCase() === 'langs') {
      await ctx.reply(`🌍 *Languages*\n${languageList()}\n\nTip: codes like "it", "my", "no", "is" are also English words, so write them with a dash: ${ctx.prefix}translate -it hello`)
      return
    }

    const args = [...ctx.args]
    const lang = resolveLanguage(args[0])
    if (lang) args.shift()
    const target = lang ?? { code: 'en', name: LANGUAGES.en }

    const text = (args.join(' ') || quotedText(ctx)).trim()
    if (!text) {
      await ctx.reply(`Usage: ${ctx.prefix}translate <language> <text>, or reply to a message.\nExample: ${ctx.prefix}translate shona How are you?\nSee all: ${ctx.prefix}translate langs`)
      return
    }
    if (text.length > MAX_CHARS) {
      await ctx.reply(`⚠️ That is too long (limit ${MAX_CHARS} characters).`)
      return
    }

    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(target.code)}&dt=t&q=${encodeURIComponent(text)}`
    const data = await getJson(url)
    const translated = (data?.[0] ?? []).map((part) => part?.[0] ?? '').join('').trim()
    if (!translated) {
      await ctx.reply("⚠️ I couldn't translate that.")
      return
    }
    const from = LANGUAGES[data?.[2]] ?? data?.[2] ?? 'auto'
    await ctx.reply(`🌍 *${from} → ${target.name}*\n\n${translated}`)
  }),
}
