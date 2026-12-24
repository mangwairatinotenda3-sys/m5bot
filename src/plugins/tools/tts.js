import { getBuffer } from '../../utils/http.js'
import { quotedText } from '../../utils/group.js'
import { LANGUAGES, VOICE_LANGUAGES, resolveLanguage } from '../../utils/languages.js'
import { ensureFfmpeg, toVoiceNote } from '../../utils/media.js'
import { guarded, ToolError } from '../../utils/tool.js'

const CHUNK = 190
const MAX_CHARS = 600

/** Cuts text into pieces the voice service accepts, at spaces where possible. */
export function splitText(text, size = CHUNK) {
  const parts = []
  let rest = text.replace(/\s+/g, ' ').trim()
  while (rest.length > size) {
    let cut = Math.max(rest.lastIndexOf('. ', size), rest.lastIndexOf(', ', size), rest.lastIndexOf(' ', size))
    if (cut < size / 3) cut = size
    parts.push(rest.slice(0, cut + 1).trim())
    rest = rest.slice(cut + 1).trim()
  }
  if (rest) parts.push(rest)
  return parts.filter(Boolean)
}

const speechUrl = (text, lang, i, total) =>
  `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text)}&total=${total}&idx=${i}&textlen=${text.length}`

export default {
  name: 'tts',
  aliases: ['say', 'speak'],
  description: 'Turn text into a voice note',
  usage: 'tts Hello there · tts french Bonjour · tts lang es (set your default language)',

  run: guarded(async (ctx) => {
    const args = [...ctx.args]

    if ((args[0] ?? '').toLowerCase() === 'lang') {
      const lang = resolveLanguage(args[1])
      if (!lang || !VOICE_LANGUAGES.has(lang.code)) {
        await ctx.reply(`⚠️ Pick a language I can speak, for example: ${ctx.prefix}tts lang english`)
        return
      }
      ctx.setSetting('ttsLang', lang.code)
      await ctx.reply(`✅ Voice notes will now be in *${lang.name}*.`)
      return
    }

    let code = ctx.setting('ttsLang', 'en') ?? 'en'
    const lang = resolveLanguage(args[0])
    if (lang && args.length > 1) {
      if (!VOICE_LANGUAGES.has(lang.code)) throw new ToolError(`I can't speak ${lang.name} yet. Try another language, or ${ctx.prefix}translate it first.`)
      code = lang.code
      args.shift()
    }
    const text = (args.join(' ') || quotedText(ctx)).trim()
    if (!text) {
      await ctx.reply(`Type something after *${ctx.prefix}tts*, or reply to a message.\nExample: ${ctx.prefix}tts french Bonjour`)
      return
    }
    if (text.length > MAX_CHARS) {
      await ctx.reply(`⚠️ That is too long for one voice note (limit ${MAX_CHARS} characters).`)
      return
    }

    await ensureFfmpeg()
    const pieces = splitText(text)
    const clips = []
    for (const [i, piece] of pieces.entries()) {
      clips.push(await getBuffer(speechUrl(piece, code, i, pieces.length), { maxBytes: 2 * 1024 * 1024 }))
    }
    const audio = await toVoiceNote(Buffer.concat(clips))
    await ctx.reply({ audio, mimetype: 'audio/ogg; codecs=opus', ptt: true })
  }),
}
