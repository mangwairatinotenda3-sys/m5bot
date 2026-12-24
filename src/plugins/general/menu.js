import { config } from '../../config.js'
import { getPlugin, listPlugins } from '../../core/pluginLoader.js'
import { CREDIT } from '../../utils/branding.js'
import { formatDuration } from '../../utils/format.js'

const CATEGORY_ORDER = ['general', 'group', 'pm', 'tools', 'ai', 'downloader']
const CATEGORY_ICON = { general: '🏠', group: '👥', pm: '💬', tools: '🛠️', ai: '🤖', downloader: '📥' }

const title = (text) => text.charAt(0).toUpperCase() + text.slice(1)

const canSee = (plugin, ctx) => !plugin.hidden && (!plugin.sudoOnly || ctx.isSudo)

const footer = `⚡ _${CREDIT}_`

function detail(plugin, prefix) {
  const lines = [`╭─❖ *${prefix}${plugin.name}*`]
  if (plugin.description) lines.push(`│ ${plugin.description}`)
  lines.push('│')
  lines.push(`│ 📝 *Usage:* ${prefix}${plugin.usage || plugin.name}`)
  if (plugin.aliases.length) lines.push(`│ 🔁 *Also:* ${plugin.aliases.map((a) => prefix + a).join(', ')}`)
  if (plugin.groupOnly || plugin.botAdmin) {
    lines.push(`│ 👥 *Works in:* groups${plugin.botAdmin ? ' where you are an admin' : ''}`)
  }
  lines.push('╰──────────────', '', footer)
  return lines.join('\n')
}

const byName = (a, b) => a.name.localeCompare(b.name)
const heading = (category, count) => `╭─❖ ${CATEGORY_ICON[category] ?? '📂'} *${title(category).toUpperCase()}* (${count})`

export default {
  name: 'menu',
  aliases: ['help', 'commands'],
  category: 'general',
  description: 'Show every command, a whole category, or details about one command',
  usage: 'menu [command or category]',

  async run(ctx) {
    const { prefix } = ctx

    const visible = listPlugins().filter((p) => canSee(p, ctx))
    const byCategory = new Map()
    for (const plugin of visible) {
      if (!byCategory.has(plugin.category)) byCategory.set(plugin.category, [])
      byCategory.get(plugin.category).push(plugin)
    }

    if (ctx.args[0]) {
      const wanted = ctx.args[0].toLowerCase().replace(prefix, '')
      const plugin = getPlugin(wanted)
      if (plugin && canSee(plugin, ctx)) {
        await ctx.reply(detail(plugin, prefix))
        return
      }
      if (byCategory.has(wanted)) {
        const list = byCategory.get(wanted).sort(byName)
        const lines = [heading(wanted, list.length)]
        for (const p of list) lines.push(`│ ◦ *${prefix}${p.name}*${p.description ? `\n│    ${p.description}` : ''}`)
        lines.push('╰──────────────', '', footer)
        await ctx.reply(lines.join('\n'))
        return
      }
      await ctx.reply(`❌ I don't have a command or category called *${wanted}*.\nSend *${prefix}menu* to see the list.`)
      return
    }

    const categories = [...byCategory.keys()].sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a)
      const ib = CATEGORY_ORDER.indexOf(b)
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b)
    })

    const now = new Date()
    const date = now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    const name = (ctx.pushName || '').trim()

    const out = [
      `╭─❖ 🤖 *${config.botName.toUpperCase()}* · v${config.version}`,
      `│ 👋 ${name ? `Hi, ${name}` : 'Hello'}`,
      `│ 🔑 Prefix: *${prefix}*`,
      `│ 📦 Commands: *${visible.length}*`,
      `│ ⏱️ Uptime: ${formatDuration(process.uptime() * 1000)}`,
      `│ 📅 ${date} · ${time}`,
      '│ 🔒 Private: only you can use me',
      '╰──────────────',
      '',
    ]
    for (const category of categories) {
      const list = byCategory.get(category).sort(byName)
      out.push(heading(category, list.length))
      for (const plugin of list) out.push(`│ ◦ ${prefix}${plugin.name}`)
      out.push('╰──────────────', '')
    }
    out.push(
      `💡 *${prefix}menu <command>* shows how to use one`,
      `💡 *${prefix}menu <category>* lists a category with details, e.g. *${prefix}menu tools*`,
      '',
      footer,
    )

    await ctx.reply(out.join('\n'))
  },
}
