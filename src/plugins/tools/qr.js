import QRCode from 'qrcode'
import { quotedText } from '../../utils/group.js'
import { guarded } from '../../utils/tool.js'

const MAX_CHARS = 1000

export default {
  name: 'qr',
  aliases: ['qrcode'],
  description: 'Make a QR code from text or a link',
  usage: 'qr <text or link> (or reply to a message)',

  run: guarded(async (ctx) => {
    const text = (ctx.body || quotedText(ctx)).trim()
    if (!text) {
      await ctx.reply(`Type something after *${ctx.prefix}qr*, or reply to a message. Example: ${ctx.prefix}qr https://example.com`)
      return
    }
    if (text.length > MAX_CHARS) {
      await ctx.reply(`⚠️ That is too long for a QR code (limit ${MAX_CHARS} characters).`)
      return
    }
    const image = await QRCode.toBuffer(text, { type: 'png', width: 600, margin: 2, errorCorrectionLevel: 'M' })
    await ctx.reply({ image, caption: text.length > 120 ? `${text.slice(0, 117)}…` : text })
  }),
}
