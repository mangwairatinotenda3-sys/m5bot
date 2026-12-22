import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { config } from '../config.js'
import { createLogger } from '../utils/logger.js'

const log = createLogger('plugins')

const PLUGINS_DIR = path.join(config.root, 'src', 'plugins')
const NAME_PATTERN = /^[a-z0-9_-]+$/

let version = 0
let plugins = []
let commands = new Map()
let hooks = []
let participantHooks = []

function walk(dir) {
  const files = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...walk(full))
    else if (entry.name.endsWith('.js') && !entry.name.startsWith('_')) files.push(full)
  }
  return files.sort()
}

function normalize(raw, file) {
  if (!raw || typeof raw !== 'object') throw new Error('plugin must export a default object')
  if (typeof raw.name !== 'string' || !NAME_PATTERN.test(raw.name)) {
    throw new Error('"name" must be lowercase letters, digits, "-" or "_"')
  }
  if (
    typeof raw.run !== 'function' &&
    typeof raw.onMessage !== 'function' &&
    typeof raw.onParticipants !== 'function'
  ) {
    throw new Error('plugin needs a run(ctx), onMessage(ctx) or onParticipants(ctx) function')
  }

  const aliases = (raw.aliases ?? []).map(String)
  for (const alias of aliases) {
    if (!NAME_PATTERN.test(alias)) throw new Error(`bad alias "${alias}"`)
  }

  return {
    category: path.basename(path.dirname(file)),
    description: '',
    usage: '',
    groupOnly: false,
    botAdmin: false,
    sudoOnly: false,
    hidden: false,
    ...raw,
    aliases,
    file,
  }
}

/** Loads (or reloads) every plugin under src/plugins. A broken plugin is skipped, never fatal. */
export async function loadPlugins() {
  version += 1
  const nextPlugins = []
  const nextCommands = new Map()
  const nextHooks = []
  const nextParticipantHooks = []

  for (const file of walk(PLUGINS_DIR)) {
    const label = path.relative(PLUGINS_DIR, file)
    try {
      const mod = await import(`${pathToFileURL(file).href}?v=${version}`)
      const plugin = normalize(mod.default, file)

      if (typeof plugin.run === 'function') {
        const names = [plugin.name, ...plugin.aliases]
        const clash = names.find((n) => nextCommands.has(n))
        if (clash) throw new Error(`command name "${clash}" is already used by another plugin`)
        for (const n of names) nextCommands.set(n, plugin)
      }
      if (typeof plugin.onMessage === 'function') nextHooks.push(plugin)
      if (typeof plugin.onParticipants === 'function') nextParticipantHooks.push(plugin)
      nextPlugins.push(plugin)
    } catch (err) {
      log.error(`Skipped plugin ${label}:`, err)
    }
  }

  plugins = nextPlugins
  commands = nextCommands
  hooks = nextHooks
  participantHooks = nextParticipantHooks
  const commandCount = plugins.filter((p) => typeof p.run === 'function').length
  log.info(`Loaded ${commandCount} commands and ${hooks.length + participantHooks.length} passive hooks`)
  return commandCount
}

export const getPlugin = (nameOrAlias) => commands.get(nameOrAlias)
export const getHooks = () => hooks
export const getParticipantHooks = () => participantHooks
export const listPlugins = () => plugins.filter((p) => typeof p.run === 'function')
