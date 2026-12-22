import { forgetGroup } from '../../core/messageHandler.js'
import { findParticipant, isAdminRole, mentionTag } from '../../utils/group.js'
import { applyWarn } from '../../utils/warns.js'

const ACTIONS = ['off', 'delete', 'warn', 'kick']
const DEFAULTS = { action: 'off', scope: 'whatsapp' }

const WHATSAPP_INVITE = /chat\.whatsapp\.com\/[A-Za-z0-9]{10,}/i
const ANY_LINK =
  /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]{2,}\.(?:com|net|org|io|me|co|xyz|app|gg|tv|ly|link|info|biz|site|online|club|top|dev)\b(?:\/\S*)?/i

const settingOf = (ctx) => ({ ...DEFAULTS, ...(ctx.groupSetting('antilink', {}) ?? {}) })

const describe = (cfg) =>
  cfg.action === 'off'
    ? 'off'
    : `${cfg.action} (${cfg.scope === 'all' ? 'any link' : 'WhatsApp group invite links'})`

export default {
  name: 'antilink',
  description: 'Stop members from posting links',
  usage: 'antilink <off | delete | warn | kick>   |   antilink scope <whatsapp | all>',
  botAdmin: true,

  async run(ctx) {
    const cfg = settingOf(ctx)
    const sub = (ctx.args[0] || '').toLowerCase()
    const p = ctx.prefix

    if (sub === 'scope') {
      const scope = (ctx.args[1] || '').toLowerCase()
      if (scope !== 'whatsapp' && scope !== 'all') {
        await ctx.reply(`❌ Use *${p}antilink scope whatsapp* (group invite links only) or *${p}antilink scope all* (every link).`)
        return
      }
      ctx.setGroupSetting('antilink', { ...cfg, scope })
      await ctx.reply(`✅ Antilink now checks ${scope === 'all' ? '*every link*' : '*WhatsApp group invite links*'}.`)
      return
    }

    if (ACTIONS.includes(sub)) {
      ctx.setGroupSetting('antilink', { ...cfg, action: sub })
      const text = {
        off: '🔗 Antilink is now *off*.',
        delete: '🔗 Antilink is *on*: links are deleted.',
        warn: '🔗 Antilink is *on*: links are deleted and the sender gets a warning.',
        kick: '🔗 Antilink is *on*: links are deleted and the sender is removed.',
      }[sub]
      await ctx.reply(`${text}\nAdmins are never affected.`)
      return
    }

    await ctx.reply(
      [
        '🔗 *Antilink*',
        `*Status:* ${describe(cfg)}`,
        '',
        `*${p}antilink delete* — delete the link`,
        `*${p}antilink warn* — delete it and warn the sender`,
        `*${p}antilink kick* — delete it and remove the sender`,
        `*${p}antilink off* — turn it off`,
        `*${p}antilink scope all* — check every link, not only group invites`,
      ].join('\n'),
    )
  },

  /** Watches what other people send. */
  async onMessage(ctx) {
    if (!ctx.isGroup || !ctx.text) return
    const cfg = settingOf(ctx)
    if (cfg.action === 'off') return

    const pattern = cfg.scope === 'all' ? ANY_LINK : WHATSAPP_INVITE
    if (!pattern.test(ctx.text)) return

    // Deleting other people's messages needs admin rights.
    if (!(await ctx.isBotAdmin())) return
    const group = await ctx.group().catch(() => null)
    if (!group) return
    const member = findParticipant(group, ctx.senderIds)
    if (!member || isAdminRole(member)) return

    await ctx.sock.sendMessage(ctx.jid, { delete: ctx.key }).catch(() => {})
    const tag = mentionTag(member.id)
    const mentions = [member.id]

    if (cfg.action === 'delete') {
      await ctx.send({ text: `🔗 ${tag}, links are not allowed in this group. Your message was removed.`, mentions })
    } else if (cfg.action === 'warn') {
      const r = await applyWarn({ ctx, participant: member, reason: 'Sent a link' })
      const text = r.kicked
        ? `🚫 ${tag} was removed after ${r.limit} warnings.`
        : `⚠️ ${tag}, links are not allowed here. Warning ${r.count}/${r.limit}.`
      await ctx.send({ text, mentions })
    } else if (cfg.action === 'kick') {
      const result = await ctx.sock.groupParticipantsUpdate(ctx.jid, [member.id], 'remove').catch(() => null)
      forgetGroup(ctx.sock, ctx.jid)
      const done = String(result?.[0]?.status ?? '') === '200'
      await ctx.send({
        text: done ? `🚫 ${tag} was removed for sending a link.` : `🔗 ${tag}, links are not allowed in this group.`,
        mentions,
      })
    }
    return true
  },
}
