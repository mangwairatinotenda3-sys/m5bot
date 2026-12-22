import { mentionTag, userPart } from './group.js'

const MAX_TEXT = 1000

function render(template, { jids, group, count }) {
  return template
    .replace(/\{user\}/gi, jids.map(mentionTag).join(' '))
    .replace(/\{group\}/gi, group.subject || 'this group')
    .replace(/\{count\}/gi, String(count))
    .replace(/\{desc\}/gi, group.desc || '')
    .trim()
}

/**
 * Builds a welcome/goodbye style plugin.
 * `action` is the group event it reacts to ("add" or "remove").
 */
export function createGreeter({ name, description, action, defaultText, emoji }) {
  return {
    name,
    description,
    usage: `${name} [on | off | set <text> | reset | test]`,
    botAdmin: true,

    async run(ctx) {
      const cfg = ctx.groupSetting(name, { on: false, text: null }) ?? { on: false, text: null }
      const sub = (ctx.args[0] || '').toLowerCase()
      const p = ctx.prefix

      const save = (patch) => ctx.setGroupSetting(name, { ...cfg, ...patch })

      if (sub === 'on') {
        save({ on: true })
        await ctx.reply(`✅ ${emoji} *${name}* messages are now *on* in this group.`)
        return
      }
      if (sub === 'off') {
        save({ on: false })
        await ctx.reply(`✅ ${emoji} *${name}* messages are now *off* in this group.`)
        return
      }
      if (sub === 'reset') {
        save({ text: null })
        await ctx.reply(`✅ The ${name} text is back to the default.`)
        return
      }
      if (sub === 'set') {
        const text = ctx.body.replace(/^set\s*/i, '').trim()
        if (!text) {
          await ctx.reply(`❌ Write the message after *${p}${name} set*.\nExample: *${p}${name} set ${defaultText}*`)
          return
        }
        if (text.length > MAX_TEXT) {
          await ctx.reply(`❌ That message is too long (maximum ${MAX_TEXT} characters).`)
          return
        }
        save({ text })
        await ctx.reply(`✅ ${name} text saved. Send *${p}${name} test* to preview it.`)
        return
      }
      if (sub === 'test') {
        const group = await ctx.group()
        const text = render(cfg.text || defaultText, { jids: [ctx.sender], group, count: group.participants.length })
        await ctx.send({ text, mentions: [ctx.sender] })
        return
      }

      await ctx.reply(
        [
          `${emoji} *${name[0].toUpperCase()}${name.slice(1)} message*`,
          `*Status:* ${cfg.on ? 'on' : 'off'}`,
          `*Text:* ${cfg.text || defaultText}`,
          '',
          `*${p}${name} on* / *off*`,
          `*${p}${name} set <text>*`,
          `*${p}${name} reset*`,
          `*${p}${name} test*`,
          '',
          'In the text you can use {user}, {group}, {count} and {desc}.',
        ].join('\n'),
      )
    },

    async onParticipants(ctx) {
      if (ctx.action !== action) return
      const cfg = ctx.groupSetting(name, null)
      if (!cfg?.on) return

      const jids = ctx.participants.filter((jid) => !ctx.botIds.includes(userPart(jid)))
      if (!jids.length) return

      const group = await ctx.group().catch(() => ({ subject: '', desc: '', participants: [] }))
      const text = render(cfg.text || defaultText, { jids, group, count: group.participants.length })
      if (text) await ctx.send({ text, mentions: jids })
    },
  }
}
