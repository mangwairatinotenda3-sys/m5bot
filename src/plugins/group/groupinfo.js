import { formatDate, isAdminRole, mentionTag } from '../../utils/group.js'

const antilinkLabel = (cfg) =>
  !cfg || cfg.action === 'off' || !cfg.action ? 'off' : `${cfg.action} (${cfg.scope === 'all' ? 'any link' : 'invite links'})`

export default {
  name: 'groupinfo',
  aliases: ['ginfo', 'gcinfo'],
  description: 'Show details about this group',
  usage: 'groupinfo',
  groupOnly: true,

  async run(ctx) {
    const group = await ctx.group()
    const admins = group.participants.filter(isAdminRole)
    const owner = group.owner || group.ownerPn || group.participants.find((p) => p.admin === 'superadmin')?.id

    const welcome = ctx.groupSetting('welcome')
    const goodbye = ctx.groupSetting('goodbye')
    const muted = ctx.groupSetting('muted', []) ?? []

    const lines = [
      `👥 *${group.subject}*`,
      '',
      `*Members:* ${group.participants.length}`,
      `*Admins:* ${admins.length}`,
      owner ? `*Creator:* ${mentionTag(owner)}` : null,
      `*Created:* ${formatDate(group.creation)}`,
      `*Who can send:* ${group.announce ? 'only admins (closed)' : 'everyone (open)'}`,
      '',
      '*Bot settings here*',
      `• Antilink: ${antilinkLabel(ctx.groupSetting('antilink'))}`,
      `• Welcome: ${welcome?.on ? 'on' : 'off'}   Goodbye: ${goodbye?.on ? 'on' : 'off'}`,
      `• Muted members: ${muted.length}`,
      `• Warning limit: ${ctx.groupSetting('warnLimit', 3)}`,
    ]
    if (group.desc) lines.push('', '*Description*', String(group.desc).slice(0, 600))

    await ctx.reply(lines.filter((l) => l !== null).join('\n'), { mentions: owner ? [owner] : [] })
  },
}
