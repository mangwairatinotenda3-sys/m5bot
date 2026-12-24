/**
 * Client for the free KnightBot API (https://knightbotapi.stream).
 * The key and address come from .env (KNIGHT_API_KEY, KNIGHT_API_BASE). Every command uses the
 * same key, so nothing is stored per person.
 */
import { ToolError } from './tool.js'

const EXT = {
  image: /\.(jpe?g|png|webp|gif)(\?|$)/i,
  audio: /\.(mp3|m4a|ogg|opus|wav|aac)(\?|$)/i,
  video: /\.(mp4|webm|mov|mkv)(\?|$)/i,
}
const MAX_BYTES = 100 * 1024 * 1024
const DOCUMENT_BYTES = 60 * 1024 * 1024 // bigger files go as documents so WhatsApp accepts them

export const apiBase = () => (process.env.KNIGHT_API_BASE || 'https://knightbotapi.stream').replace(/\/+$/, '')
export const apiKey = () => process.env.KNIGHT_API_KEY || 'knight'

export const absolute = (url) => (/^https?:/i.test(url) ? url : `${apiBase()}${url.startsWith('/') ? '' : '/'}${url}`)

const clip = (text, n = 140) => String(text).replace(/\s+/g, ' ').trim().slice(0, n)

function friendly(status, json) {
  const said = clip(json?.error ?? json?.message ?? '')
  switch (Number(status)) {
    case 401:
      return 'The API key was rejected. Check KNIGHT_API_KEY in your .env file.'
    case 403:
      return 'The API key is disabled, or its free limit for this feature was reached.'
    case 404:
      return said || 'Nothing was found for that.'
    case 429:
      return 'The service is busy right now (rate limit). Wait a minute and try again.'
    case 400:
      return said || 'The service did not accept that input. Check the link or text.'
    case 502:
      return 'The service could not get that from the source site. Try another link.'
    default:
      return said || `The service had a problem (${status}). Please try again later.`
  }
}

/** GET an API route. Returns { json, result } for JSON, or { binary, type } when the route answers with a file. */
export async function knight(pathname, params = {}, { timeoutMs = 60_000 } = {}) {
  const url = new URL(apiBase() + pathname)
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
  }
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'X-API-Key': apiKey(), 'user-agent': 'M5Bot/1.2', accept: 'application/json, image/*' },
  })

  const type = (res.headers.get('content-type') || '').split(';')[0].trim()
  if (res.ok && /^(image|audio|video)\//.test(type)) return { binary: Buffer.from(await res.arrayBuffer()), type }

  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    // not JSON
  }
  if (!res.ok || json?.success === false) throw new ToolError(friendly(res.ok ? json?.status ?? 400 : res.status, json))
  if (!json) throw new ToolError('The service sent a reply I could not read. Please try again.')
  return { json, result: json.result ?? json }
}

/** All media links in a result: result.download, or lists like images / items / media. */
export function pickMedia(result) {
  const out = []
  const add = (u) => {
    if (typeof u === 'string' && u) out.push(absolute(u))
    else if (u && typeof u === 'object') add(u.download ?? u.url ?? u.src)
  }
  if (typeof result === 'string') add(result)
  else if (result && typeof result === 'object') {
    const lists = ['images', 'items', 'media', 'medias', 'urls'].map((k) => result[k]).filter((v) => Array.isArray(v) && v.length)
    const photoPost = result.type === 'image' || result.type === 'photo'
    if (lists.length && (photoPost || !result.download)) lists.forEach((list) => list.forEach(add))
    else add(result.download ?? result.image ?? result.url)
  }
  return [...new Set(out)]
}

const safeName = (title, ext) => `${clip(title || 'file', 60).replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'file'}.${ext}`

async function probe(url) {
  try {
    const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(12_000) })
    return { size: Number(res.headers.get('content-length') || 0), type: (res.headers.get('content-type') || '').split(';')[0].trim() }
  } catch {
    return { size: 0, type: '' }
  }
}

/** Sends a hosted file to the chat. WhatsApp itself downloads it from the link, so big files do not fill the phone's memory. */
export async function sendFromUrl(ctx, url, { caption, kind, title } = {}) {
  const { size, type } = await probe(url)
  if (size > MAX_BYTES) throw new ToolError('That file is too big to send (limit 100 MB).')

  kind ??=
    (type.startsWith('image/') && 'image') ||
    (type.startsWith('audio/') && 'audio') ||
    (type.startsWith('video/') && 'video') ||
    Object.entries(EXT).find(([, re]) => re.test(url))?.[0] ||
    'video'

  const text = caption ? clip(caption, 900) : undefined
  let body
  if (size > DOCUMENT_BYTES) {
    const ext = kind === 'audio' ? 'mp3' : 'mp4'
    body = { document: { url }, mimetype: type || (kind === 'audio' ? 'audio/mpeg' : 'video/mp4'), fileName: safeName(title, ext), caption: text }
  } else if (kind === 'image') body = { image: { url }, caption: text }
  else if (kind === 'audio') body = { audio: { url }, mimetype: type.startsWith('audio/') ? type : 'audio/mpeg' }
  else body = { video: { url }, caption: text, mimetype: 'video/mp4' }

  try {
    await ctx.reply(body)
  } catch {
    throw new ToolError('I could not send that file. It may have expired. Please try again.')
  }
}

/** First web link in some text. */
export function firstUrl(text) {
  const m = /(https?:\/\/[^\s]+|www\.[^\s]+)/i.exec(text || '')
  return m ? (m[1].startsWith('www.') ? `https://${m[1]}` : m[1]) : null
}

/** Shows ⏳ while working, then ✅ or ❌. */
export async function withProgress(ctx, fn) {
  await ctx.react('⏳')
  try {
    const out = await fn()
    await ctx.react('✅')
    return out
  } catch (err) {
    await ctx.react('❌').catch(() => {})
    throw err
  }
}
