import { CalcError, evaluate, formatNumber } from '../../utils/calc.js'
import { quotedText } from '../../utils/group.js'

export default {
  name: 'calc',
  aliases: ['calculate', 'math'],
  description: 'Calculator: + - * / ^ % ! brackets, sqrt, sin, pi, "20% of 500"',
  usage: 'calc 12*(3+4) · calc 20% of 500 · calc sqrt(144) · calc 5!',

  async run(ctx) {
    const expr = (ctx.body || quotedText(ctx)).trim()
    if (!expr) {
      await ctx.reply(`Type a sum after *${ctx.prefix}calc*. Examples:\n${ctx.prefix}calc 12*(3+4)\n${ctx.prefix}calc 20% of 500\n${ctx.prefix}calc sqrt(144)`)
      return
    }
    try {
      await ctx.reply(`🧮 ${expr.slice(0, 120)}\n= *${formatNumber(evaluate(expr))}*`)
    } catch (err) {
      if (err instanceof CalcError) {
        await ctx.reply(`⚠️ ${err.message}`)
        return
      }
      throw err
    }
  },
}
