import { forgetGroup } from '../../core/messageHandler.js'
import { parseTargets, splitResults, userPart } from '../../utils/group.js'

export default {
  name: 'add',
  aliases: ['invite'],
  description: 'Add people to the group by their number',
  usage: 'add 263770000000 [another number]',
  botAdmin: true,

  async run(ctx) {
    const { jids } = parseTargets(ctx)
    if (!jids.length) {
      await ctx.reply(
        `❌ Type the number with its country code.\nExample: *${ctx.prefix}add 263770000000*\nSeveral numbers are fine: *${ctx.prefix}add 2637... 2639...*`,
      )
      return
    }

    // Only keep numbers that are really on WhatsApp.
    let toAdd = jids
    const notOnWhatsApp = []
    try {
      const checks = await ctx.sock.onWhatsApp(...jids.map(userPart))
      if (Array.isArray(checks)) {
        const found = new Map(checks.filter((c) => c?.exists).map((c) => [userPart(c.jid), c.jid]))
        toAdd = []
        for (const jid of jids) {
          const real = found.get(userPart(jid))
          if (real) toAdd.push(real)
          else notOnWhatsApp.push(userPart(jid))
        }
      }
    } catch {
      // The check is a nicety. If it fails, just try to add them.
    }

    const lines = []
    for (const number of notOnWhatsApp) lines.push(`⚠️ +${number} is not on WhatsApp.`)

    if (toAdd.length) {
      const result = await ctx.sock.groupParticipantsUpdate(ctx.jid, toAdd, 'add')
      forgetGroup(ctx.sock, ctx.jid)
      const { ok, failed } = splitResults(toAdd, result)
      if (ok.length) lines.push(`✅ Added ${ok.map((j) => `+${userPart(j)}`).join(', ')}`)

      // When privacy settings block a direct add, send them the invite link instead.
      const privacyBlocked = failed.filter((f) => f.status === '403')
      let code = null
      if (privacyBlocked.length) code = await ctx.sock.groupInviteCode(ctx.jid).catch(() => null)

      for (const f of failed) {
        const number = `+${userPart(f.target)}`
        if (f.status === '403' && code) {
          try {
            const group = await ctx.group()
            await ctx.sock.sendMessage(f.target, {
              text: `You're invited to join *${group.subject}*:\nhttps://chat.whatsapp.com/${code}`,
            })
            lines.push(`📨 ${number} can't be added directly, so I sent them the invite link.`)
            continue
          } catch {
            // fall through to the plain message
          }
        }
        lines.push(`⚠️ ${number} ${f.why}`)
      }
    }

    await ctx.reply(lines.join('\n'))
  },
}
