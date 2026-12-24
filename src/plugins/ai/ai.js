import { quotedText } from '../../utils/group.js'
import { knight } from '../../utils/knight.js'
import { guarded, ToolError } from '../../utils/tool.js'

export const MODELS = ['chat', 'gpt', 'gemini', 'mistral']
const MAX_QUESTION = 800
const ANSWER_KEYS = ['answer', 'response', 'text', 'reply', 'message', 'content', 'output', 'result']

function answerOf(result) {
  if (typeof result === 'string') return result
  for (const key of ANSWER_KEYS) {
    const v = result?.[key]
    if (typeof v === 'string' && v.trim()) return v
    if (v && typeof v === 'object') {
      const inner = answerOf(v)
      if (inner) return inner
    }
  }
  return null
}

/** Asks one of the AI models. Shared by .ai, .gpt, .gemini and .mistral. */
export async function askAi(ctx, model) {
  const question = (ctx.body || quotedText(ctx)).trim()
  if (!question) {
    await ctx.reply(`Ask me something after *${ctx.prefix}${ctx.command}*.\nExample: ${ctx.prefix}${ctx.command} explain how rain forms`)
    return
  }
  if (question.length > MAX_QUESTION) {
    await ctx.reply(`⚠️ Please keep the question under ${MAX_QUESTION} characters (yours is ${question.length}).`)
    return
  }
  await ctx.sock.sendPresenceUpdate('composing', ctx.jid).catch(() => {})
  const { result } = await knight('/api/ai/chat', { q: question, model })
  const answer = answerOf(result)?.trim()
  if (!answer) throw new ToolError('The AI answered in a format I did not expect. Owner: run the apitest command and send me the result.')
  await ctx.reply(answer)
}

export default {
  name: 'ai',
  aliases: ['ask', 'chat'],
  category: 'ai',
  description: 'Ask the AI anything (free, no limit set by me)',
  usage: 'ai <question> · ai model gemini (change the default) · ai models',

  run: guarded(async (ctx) => {
    const first = (ctx.args[0] ?? '').toLowerCase()
    const current = ctx.setting('aiModel', 'chat')

    if (first === 'models') {
      await ctx.reply(`🤖 *AI models*\n${MODELS.map((m) => `• ${m}${m === current ? '  ← default' : ''}`).join('\n')}\n\nChange: ${ctx.prefix}ai model gemini\nOr use directly: ${ctx.prefix}gpt, ${ctx.prefix}gemini, ${ctx.prefix}mistral`)
      return
    }
    if (first === 'model') {
      const wanted = (ctx.args[1] ?? '').toLowerCase()
      if (!MODELS.includes(wanted)) {
        await ctx.reply(`Pick one of: ${MODELS.join(', ')}.\nExample: ${ctx.prefix}ai model gemini`)
        return
      }
      ctx.setSetting('aiModel', wanted)
      await ctx.reply(`✅ *${ctx.prefix}ai* will now use *${wanted}*.`)
      return
    }
    await askAi(ctx, current)
  }),
}
