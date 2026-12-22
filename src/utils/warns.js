import { forgetGroup } from '../core/messageHandler.js'
import { warns } from '../db/index.js'
import { memberKey, statusOf } from './group.js'

export const DEFAULT_WARN_LIMIT = 3

export const warnLimitOf = (ctx) => {
  const n = Number(ctx.groupSetting('warnLimit', DEFAULT_WARN_LIMIT))
  return Number.isInteger(n) && n >= 1 && n <= 20 ? n : DEFAULT_WARN_LIMIT
}

/**
 * Adds a warning to a member. When they reach the limit they are removed
 * and their warnings are cleared.
 * Returns { count, limit, kicked, kickFailed }.
 */
export async function applyWarn({ ctx, participant, reason }) {
  const userId = ctx.user.id
  const key = memberKey(participant)
  const limit = warnLimitOf(ctx)

  warns.add(userId, ctx.jid, key, reason)
  const count = warns.count(userId, ctx.jid, key)
  if (count < limit) return { count, limit, kicked: false, kickFailed: false }

  try {
    const result = await ctx.sock.groupParticipantsUpdate(ctx.jid, [participant.id], 'remove')
    forgetGroup(ctx.sock, ctx.jid)
    if (statusOf(result, 0) === '200') {
      warns.clearMember(userId, ctx.jid, key)
      return { count, limit, kicked: true, kickFailed: false }
    }
  } catch {
    // fall through
  }
  return { count, limit, kicked: false, kickFailed: true }
}
