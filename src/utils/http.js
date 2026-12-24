import { HttpError, ToolError } from './tool.js'

const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'

async function request(url, { timeoutMs = 15_000, headers = {} } = {}) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'user-agent': USER_AGENT, ...headers },
  })
  return res
}

export async function getJson(url, opts) {
  const res = await request(url, opts)
  if (!res.ok) throw new HttpError(res.status, url)
  return res.json()
}

export async function getBuffer(url, { maxBytes = 20 * 1024 * 1024, ...opts } = {}) {
  const res = await request(url, opts)
  if (!res.ok) throw new HttpError(res.status, url)
  const declared = Number(res.headers.get('content-length') ?? 0)
  if (declared > maxBytes) throw new ToolError('That file is too big for me to handle.')
  const buffer = Buffer.from(await res.arrayBuffer())
  if (buffer.length > maxBytes) throw new ToolError('That file is too big for me to handle.')
  return buffer
}
