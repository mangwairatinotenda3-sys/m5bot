import { forgetGroup } from '../../core/messageHandler.js'
import {
  isAdminRole,
  jidsOf,
  mentionTag,
  parseTargets,
  resolveMembers,
  splitResults,
  tagsOf,
} from '../../utils/group.js'

export default {
  name: 'demote',
  aliases: ['unadmin'],
  description: 'Take admin rights away from members',
  usage: 'demote @user   (or reply to their message)',
  botAdmin: true,

  async run(ctx) {
    const { jids, selfRemoved } = parseTargets(ctx)
    if (!jids.length) {
      await ctx.reply(
        selfRemoved
          ? "❌ I won't demote your own number."
          : `❌ Tell me who to demote.\nExample: *${ctx.prefix}demote @name*`,
      )
      return
    }

    const group = await ctx.group()
    const { members, missing } = resolveMembers(group, jids)
    const admins = members.filter((p) => isAdminRole(p))
    const notAdmins = members.filter((p) => !isAdminRole(p))
    const lines = []

    if (admins.length) {
      const result = await ctx.sock.groupParticipantsUpdate(ctx.jid, jidsOf(admins), 'demote')
      forgetGroup(ctx.sock, ctx.jid)
      const { ok, failed } = splitResults(admins, result)
      if (ok.length) lines.push(`⬇️ ${tagsOf(ok)} ${ok.length > 1 ? 'are' : 'is'} no longer ${ok.length > 1 ? 'admins' : 'an admin'}.`)
      for (const f of failed) lines.push(`⚠️ ${mentionTag(f.target.id)} ${f.why}`)
    }
    for (const p of notAdmins) lines.push(`ℹ️ ${mentionTag(p.id)} is not an admin.`)
    for (const jid of missing) lines.push(`⚠️ ${mentionTag(jid)} is not in this group.`)

    await ctx.reply(lines.join('\n'), { mentions: [...jidsOf(members), ...missing] })
  },
}
