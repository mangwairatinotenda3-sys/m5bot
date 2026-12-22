import { config } from '../../config.js'
import { getPlugin, listPlugins } from '../../core/pluginLoader.js'

const CATEGORY_ORDER = ['general', 'group', 'pm', 'tools', 'ai', 'downloader']

const title = (text) => text.charAt(0).toUpperCase() + text.slice(1)

const canSee = (plugin, ctx) => !plugin.hidden && (!plugin.sudoOnly || ctx.isSudo)

function detail(plugin, prefix) {
  const lines = [`*${prefix}${plugin.name}*`]
  if (plugin.description) lines.push(plugin.description)
  lines.push('')
  lines.push(`*Usage:* ${prefix}${plugin.usage || plugin.name}`)
  if (plugin.aliases.length) lines.push(`*Also:* ${plugin.aliases.map((a) => prefix + a).join(', ')}`)
  if (plugin.groupOnly || plugin.botAdmin) {
    lines.push(`*Works in:* groups${plugin.botAdmin ? ' where you are an admin' : ''}`)
  }
  return lines.join('\n')
}

export default {
  name: 'menu',
  aliases: ['help', 'commands'],
  category: 'general',
  description: 'Show every command, or details about one',
  usage: 'menu [command]',

  async run(ctx) {
    const { prefix } = ctx

    if (ctx.args[0]) {
      const wanted = ctx.args[0].toLowerCase().replace(prefix, '')
      const plugin = getPlugin(wanted)
      if (!plugin || !canSee(plugin, ctx)) {
        await ctx.reply(`❌ I don't have a command called *${wanted}*.\nSend *${prefix}menu* to see the list.`)
        return
      }
      await ctx.reply(detail(plugin, prefix))
      return
    }

    const visible = listPlugins().filter((p) => canSee(p, ctx))
    const byCategory = new Map()
    for (const plugin of visible) {
      if (!byCategory.has(plugin.category)) byCategory.set(plugin.category, [])
      byCategory.get(plugin.category).push(plugin)
    }

    const categories = [...byCategory.keys()].sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a)
      const ib = CATEGORY_ORDER.indexOf(b)
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.localeCompare(b)
    })

    const out = [
      `*${config.botName}* · v${config.version}`,
      `Prefix: *${prefix}*   Commands: *${visible.length}*`,
      '',
    ]
    for (const category of categories) {
      out.push(`*${title(category).toUpperCase()}*`)
      for (const plugin of byCategory.get(category).sort((a, b) => a.name.localeCompare(b.name))) {
        out.push(`• ${prefix}${plugin.name}${plugin.description ? ` — ${plugin.description}` : ''}`)
      }
      out.push('')
    }
    out.push(`Tip: *${prefix}menu <command>* shows how to use one.`)

    await ctx.reply(out.join('\n'))
  },
}
