import { randomInt } from 'node:crypto'

const LETTERS = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ'
const DIGITS = '23456789'
const SYMBOLS = '!@#$%^&*-_=+?'

export function makePassword(length, simple = false) {
  const sets = simple ? [LETTERS, DIGITS] : [LETTERS, DIGITS, SYMBOLS]
  const all = sets.join('')
  const chars = sets.map((set) => set[randomInt(set.length)]) // at least one of each kind
  while (chars.length < length) chars.push(all[randomInt(all.length)])
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

export default {
  name: 'password',
  aliases: ['pass', 'genpass'],
  description: 'Make a strong random password (sent only to your own chat)',
  usage: 'password [length 8-64] [simple]',

  async run(ctx) {
    const simple = ctx.args.some((a) => a.toLowerCase() === 'simple')
    const number = ctx.args.find((a) => /^\d+$/.test(a))
    const length = number ? Number(number) : 16
    if (length < 8 || length > 64) {
      await ctx.reply('⚠️ Choose a length from 8 to 64.')
      return
    }
    const password = makePassword(length, simple)
    // Passwords go to your own "message yourself" chat, not into the group you are in.
    await ctx.sendToSelf(`🔑 *Your password* (${length} characters${simple ? ', letters and numbers' : ''})\n\n${password}`)
    if (ctx.jid !== ctx.selfJid) await ctx.reply('🔑 Done. I sent it to your own chat (Message yourself).')
  },
}
