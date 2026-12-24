import { apiBase, apiKey, knight } from '../../utils/knight.js'

const sample = (result) => {
  if (typeof result === 'string') return `"${result.slice(0, 60)}"`
  const keys = Object.keys(result ?? {})
  const text = ['answer', 'response', 'text', 'reply', 'message', 'content', 'output'].map((k) => result?.[k]).find((v) => typeof v === 'string')
  return `fields: ${keys.slice(0, 8).join(', ') || '(none)'}${text ? ` · "${text.slice(0, 50).replace(/\s+/g, ' ')}"` : ''}`
}

const PROBES = [
  ['usage', '/api/usage', {}],
  ['ai chat', '/api/ai/chat', { q: 'Reply with the single word OK', model: 'chat' }],
  ['ai gpt', '/api/ai/chat', { q: 'Reply with the single word OK', model: 'gpt' }],
  ['ai gemini', '/api/ai/chat', { q: 'Reply with the single word OK', model: 'gemini' }],
  ['ai mistral', '/api/ai/chat', { q: 'Reply with the single word OK', model: 'mistral' }],
  ['lyrics', '/api/lyrics', { q: 'perfect ed sheeran', query: 'perfect ed sheeran', song: 'perfect ed sheeran' }],
  ['youtube info', '/api/youtube/info', { url: 'https://youtu.be/dQw4w9WgXcQ' }],
]

export default {
  name: 'apitest',
  category: 'general',
  description: 'Check which KnightBot API features work (owner only)',
  usage: 'apitest',
  hidden: true,
  sudoOnly: true,

  async run(ctx) {
    await ctx.reply(`🔎 Testing the API at ${apiBase()} (key: ${apiKey() === 'knight' ? 'shared demo key' : 'your own key'}). This takes about a minute…`)
    const lines = []
    for (const [name, path, params] of PROBES) {
      try {
        const out = await knight(path, params, { timeoutMs: 45_000 })
        lines.push(`✅ ${name}: ${out.binary ? `file (${out.type})` : sample(out.result)}`)
      } catch (err) {
        lines.push(`❌ ${name}: ${err?.message ?? err}`)
      }
    }
    lines.push('', 'Downloaders (.play, .ytmp3, .ytmp4, .tiktok ...) are tested by using them once.')
    await ctx.reply(lines.join('\n'))
  },
}
