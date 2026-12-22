/** Helpers shared by the group commands. Pure functions: no WhatsApp calls in here. */

/** "263770000000:12@s.whatsapp.net" -> "263770000000" (also works for @lid ids) */
export const userPart = (jid) => String(jid ?? '').split('@')[0].split(':')[0]

/** The text WhatsApp turns into a tappable mention when the same jid is in `mentions`. */
export const mentionTag = (jid) => `@${userPart(jid)}`

export const isAdminRole = (p) => p.admin === 'admin' || p.admin === 'superadmin'

/** Every id a participant can be known by (phone id, LID, phone number). */
export const participantIds = (p) => [p.id, p.lid, p.phoneNumber, p.jid].filter(Boolean).map(userPart)

/** A stable key for a member, used to store warnings and the mute list. */
export const memberKey = (p) => userPart(p.phoneNumber || p.id)

export function findParticipant(group, ids) {
  const wanted = (Array.isArray(ids) ? ids : [ids]).filter(Boolean).map(userPart)
  if (!wanted.length) return null
  return group.participants.find((p) => participantIds(p).some((id) => wanted.includes(id))) ?? null
}

export const selfIds = (sock) => [sock.user?.id, sock.user?.lid].filter(Boolean).map(userPart)

const TARGET_TOKEN = /^[@+]?\d{7,20}$/

/**
 * Works out who a command is aimed at.
 * People come from @mentions, the author of a replied-to message, and plain numbers in the text.
 * `rest` is whatever is left of the arguments (for example a warning reason).
 * Your own account is always removed from the list.
 */
export function parseTargets(ctx) {
  const jids = [...ctx.targets]
  const rest = []

  for (const token of ctx.args) {
    if (!TARGET_TOKEN.test(token)) {
      rest.push(token)
      continue
    }
    const digits = token.replace(/\D/g, '')
    const alreadyThere = jids.some((j) => userPart(j) === digits)
    if (!alreadyThere && digits.length <= 15) jids.push(`${digits}@s.whatsapp.net`)
  }

  const me = selfIds(ctx.sock)
  const seen = new Set()
  const unique = []
  let selfRemoved = false
  for (const jid of jids) {
    const id = userPart(jid)
    if (me.includes(id) || ctx.senderIds?.includes(id)) {
      selfRemoved = true
      continue
    }
    if (seen.has(id)) continue
    seen.add(id)
    unique.push(jid)
  }
  return { jids: unique, rest, selfRemoved }
}

/** Splits jids into people who are in the group (as participant objects) and people who are not. */
export function resolveMembers(group, jids) {
  const members = []
  const missing = []
  for (const jid of jids) {
    const p = findParticipant(group, jid)
    if (!p) missing.push(jid)
    else if (!members.some((m) => m.id === p.id)) members.push(p)
  }
  return { members, missing }
}

export const statusOf = (result, index) => String(result?.[index]?.status ?? '200')

export const STATUS_TEXT = {
  401: 'has blocked this number',
  403: "isn't allowed (privacy settings, or not enough rights)",
  404: "wasn't found",
  408: 'is not in the group or left recently',
  409: 'is already in the group',
  410: 'invite link was reset',
  421: "can't be added to groups",
  500: 'could not be updated',
}

/** Turns a groupParticipantsUpdate result into { ok: [participant], failed: [{ target, why }] }. */
export function splitResults(targets, result) {
  const ok = []
  const failed = []
  targets.forEach((target, i) => {
    const status = statusOf(result, i)
    if (status === '200') ok.push(target)
    else failed.push({ target, status, why: STATUS_TEXT[status] || `failed (code ${status})` })
  })
  return { ok, failed }
}

export const tagsOf = (items) => items.map((item) => mentionTag(item.id ?? item)).join(' ')
export const jidsOf = (items) => items.map((item) => item.id ?? item)

export function formatDate(seconds) {
  if (!seconds) return 'unknown'
  return new Date(Number(seconds) * 1000).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/** Text of the replied-to message, if it has any. */
export function quotedText(ctx) {
  const m = ctx.quoted?.message
  if (!m) return ''
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    ''
  )
}
