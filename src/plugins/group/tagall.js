import { jidsOf, mentionTag } from '../../utils/group.js'

const CHUNK = 100
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export default {
  name: 'tagall',
  aliases: ['everyone', 'all'],
  description: 'Mention every member of the group',
  usage: 'tagall [message]',
  botAdmin: true,

  async run(ctx) {
    const group = await ctx.group()
    const everyone = jidsOf(group.participants)
    const note = ctx.body

    for (let i = 0; i < everyone.length; i += CHUNK) {
      const slice = everyone.slice(i, i + CHUNK)
      const lines = []
      if (i === 0) {
        lines.push(`📢 *${note || 'Attention everyone'}*`)
        lines.push(`${everyone.length} members`)
        lines.push('')
      }
      for (const jid of slice) lines.push(`• ${mentionTag(jid)}`)

      await ctx.send({ text: lines.join('\n'), mentions: slice })
      if (i + CHUNK < everyone.length) await sleep(1500) // gentle on WhatsApp for big groups
    }
  },
}
