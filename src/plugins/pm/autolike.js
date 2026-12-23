/**
 * Auto-like: reacts to your contacts' statuses with an emoji.
 * With no emojis chosen it picks a random one from DEFAULT_EMOJIS every time.
 */

const DEFAULT_EMOJIS = [
  '❤️', '🔥', '😍', '👏', '🙌', '💯', '😂', '🥰', '😎', '🤩',
  '👍', '💖', '✨', '🎉', '😊', '🥳', '💪', '🙏', '😮', '🤣',
  '💕', '😘', '🌹', '👌', '🫶', '💙', '💚', '💛', '🧡', '💜',
  '🤍', '🖤', '💫', '⭐', '🌟', '😁', '😄', '😆', '🤗', '🥹',
  '😻', '🤝', '👑', '🏆', '🎯', '🚀', '⚡', '🌈', '🍀', '🌸',
  '🦋', '💥', '🤯', '😇', '🥂', '🎊', '🫡', '💐',
]

const MAX_CHOSEN = 30
const MAX_PENDING = 40 // if a lot of statuses arrive at once, the extra ones are skipped
const MAX_PER_HOUR = 60 // a safety limit so the account never looks like a spam bot
const MIN_DELAY_MS = 2000
const MAX_DELAY_MS = 7000
const SKIPPED_TYPES = new Set(['protocolMessage', 'senderKeyDistributionMessage'])

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const pick = (list) => list[Math.floor(Math.random() * list.length)]

const configOf = (ctx) => ({ on: false, emojis: [], ...(ctx.setting('autolike', {}) ?? {}) })

let segmenter = null
try {
  segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })
} catch {
  // older runtimes: fall back to splitting by code point below
}

const IS_EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|^[0-9#*]\uFE0F?\u20E3$/u

/** Every emoji in a piece of text, in order, without repeats. */
export function emojisIn(text) {
  const pieces = segmenter ? [...segmenter.segment(text)].map((s) => s.segment) : Array.from(text)
  return [...new Set(pieces.filter((piece) => IS_EMOJI.test(piece)))]
}

/** userId -> { chain, pending, stamps } : statuses are answered one at a time, with human-like pauses. */
const queues = new Map()

function enqueue(userId, job) {
  let q = queues.get(userId)
  if (!q) {
    q = { chain: Promise.resolve(), pending: 0, stamps: [] }
    queues.set(userId, q)
  }
  if (q.pending >= MAX_PENDING) return
  q.pending += 1
  q.chain = q.chain
    .then(() => job(q))
    .catch(() => {})
    .finally(() => {
      q.pending -= 1
    })
}

const describe = (cfg) =>
  cfg.emojis.length ? cfg.emojis.join(' ') : `a random one from ${DEFAULT_EMOJIS.length} emojis`

export default {
  name: 'autolike',
  aliases: ['likestatus'],
  description: "Like (react to) your contacts' statuses with the emojis you choose",
  usage: 'autolike <on | off | set <emojis> | add <emojis> | remove <emojis> | reset | list>',

  async run(ctx) {
    const cfg = configOf(ctx)
    const sub = (ctx.args[0] || '').toLowerCase()
    const p = ctx.prefix
    const rest = ctx.body.replace(/^\S+\s*/, '')
    const save = (patch) => ctx.setSetting('autolike', { ...cfg, ...patch })

    if (sub === 'on') {
      save({ on: true })
      await ctx.reply(
        `❤️ Auto-like is *on*.\nI like every new status with: ${describe(cfg)}\n\nPeople can see which statuses you liked. Choose your own emojis with *${p}autolike set 😍 🔥 👏*.`,
      )
      return
    }
    if (sub === 'off') {
      save({ on: false })
      await ctx.reply('❤️ Auto-like is *off*.')
      return
    }
    if (sub === 'list') {
      await ctx.reply(
        cfg.emojis.length
          ? `❤️ *Your emojis (${cfg.emojis.length})*\n${cfg.emojis.join(' ')}`
          : `❤️ *Random mode.* I pick from these ${DEFAULT_EMOJIS.length}:\n${DEFAULT_EMOJIS.join(' ')}`,
      )
      return
    }
    if (sub === 'reset') {
      save({ emojis: [] })
      await ctx.reply(`✅ Back to random mode: I pick a different emoji from ${DEFAULT_EMOJIS.length} every time.`)
      return
    }

    if (sub === 'set' || sub === 'add' || sub === 'remove') {
      const found = emojisIn(rest)
      if (!found.length) {
        await ctx.reply(`❌ Add some emojis after the command.\nExample: *${p}autolike ${sub} 😍 🔥 👏*`)
        return
      }
      let next
      if (sub === 'set') next = found
      else if (sub === 'add') next = [...new Set([...cfg.emojis, ...found])]
      else next = cfg.emojis.filter((e) => !found.includes(e))

      if (next.length > MAX_CHOSEN) {
        await ctx.reply(`❌ You can choose up to ${MAX_CHOSEN} emojis. Remove some first with *${p}autolike remove*.`)
        return
      }
      save({ emojis: next })
      await ctx.reply(
        next.length
          ? `✅ Your emojis (${next.length}): ${next.join(' ')}${next.length === 1 ? '\nEvery status gets this one.' : ''}`
          : `✅ Your list is empty, so I'm back to random mode (${DEFAULT_EMOJIS.length} emojis).`,
      )
      return
    }

    await ctx.reply(
      [
        '❤️ *Auto-like*',
        `*Status:* ${cfg.on ? 'on' : 'off'}`,
        `*Emojis:* ${describe(cfg)}`,
        '',
        `*${p}autolike on* / *off*`,
        `*${p}autolike set 😍 🔥 👏*  — only use these`,
        `*${p}autolike add 🎉*  /  *remove 🎉*`,
        `*${p}autolike list*  — see them all`,
        `*${p}autolike reset*  — random from ${DEFAULT_EMOJIS.length} emojis`,
        '',
        `I wait a few seconds before each like and do at most ${MAX_PER_HOUR} an hour, so it looks natural.`,
      ].join('\n'),
    )
  },

  /** Likes a status that was just posted. */
  async onStatus(ctx) {
    if (SKIPPED_TYPES.has(ctx.type)) return
    const cfg = configOf(ctx)
    if (!cfg.on) return

    const { key } = ctx
    const audience = [...new Set([key.participant, key.participantAlt, ctx.selfJid].filter(Boolean))]

    enqueue(ctx.user.id, async (q) => {
      await sleep(MIN_DELAY_MS + Math.floor(Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS)))

      // Check the settings again: you may have turned it off while this was waiting.
      const live = configOf(ctx)
      if (!live.on) return

      const now = Date.now()
      q.stamps = q.stamps.filter((at) => now - at < 3600 * 1000)
      if (q.stamps.length >= MAX_PER_HOUR) return
      q.stamps.push(now)

      await ctx.sock.readMessages([key]).catch(() => {})
      const emoji = pick(live.emojis.length ? live.emojis : DEFAULT_EMOJIS)
      await ctx.sock.sendMessage(
        'status@broadcast',
        { react: { text: emoji, key } },
        { statusJidList: audience },
      )
    })
  },
}
