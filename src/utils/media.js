import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { downloadMediaMessage, normalizeMessageContent } from '@whiskeysockets/baileys'
import { ToolError } from './tool.js'
import { withStickerExif } from './webp.js'

// ---------- finding and downloading media ----------

const NODE_OF = { image: 'imageMessage', video: 'videoMessage', sticker: 'stickerMessage', audio: 'audioMessage' }
const VIEW_ONCE_WRAPPERS = ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension']

/**
 * Looks for media in the message itself first, then in the message it replies to.
 * Returns { kind, node, quoted, message } or null.
 */
export function findMedia(ctx, kinds) {
  const sources = [{ message: ctx.content, raw: ctx.msg?.message, quoted: false }]
  if (ctx.quoted?.message) {
    sources.push({ message: normalizeMessageContent(ctx.quoted.message) ?? {}, raw: ctx.quoted.message, quoted: true })
  }
  for (const src of sources) {
    for (const kind of kinds) {
      const node = src.message[NODE_OF[kind]]
      if (!node) continue
      const viewOnce = Boolean(node.viewOnce) || VIEW_ONCE_WRAPPERS.some((w) => src.raw?.[w])
      return { kind, node, quoted: src.quoted, message: src.message, viewOnce }
    }
  }
  return null
}

/** Downloads the media found by findMedia. Refuses view-once media and files that are too big. */
export async function downloadFound(ctx, found, maxBytes) {
  if (found.viewOnce) throw new ToolError("I don't use view-once media.")
  const size = Number(found.node.fileLength ?? 0)
  if (size > maxBytes) throw new ToolError(`That file is too big (limit ${Math.round(maxBytes / 1024 / 1024)} MB).`)

  const msg = found.quoted
    ? {
        key: { remoteJid: ctx.jid, id: ctx.quoted.id, participant: ctx.quoted.sender },
        message: found.message,
      }
    : ctx.msg
  try {
    const buffer = await downloadMediaMessage(msg, 'buffer', {}, { reuploadRequest: ctx.sock.updateMediaMessage })
    if (!buffer?.length) throw new Error('empty')
    return buffer
  } catch {
    throw new ToolError('I could not download that file. It may have expired. Please send it again.')
  }
}

// ---------- ffmpeg ----------

let ffmpegOk = false

function run(args, { timeoutMs }) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    child.stderr.on('data', (d) => {
      stderr = (stderr + d).slice(-4000)
    })
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs)
    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code, signal) => {
      clearTimeout(timer)
      resolve({ code, signal, stderr })
    })
  })
}

const MISSING = new ToolError(
  'This needs ffmpeg, which is not installed yet.\nIn Termux run:  pkg install ffmpeg\nThen restart me with: pm2 restart m5bot',
)

export async function ensureFfmpeg() {
  if (ffmpegOk) return
  try {
    const { code } = await run(['-version'], { timeoutMs: 8000 })
    if (code !== 0) throw new Error('bad')
    ffmpegOk = true
  } catch {
    throw MISSING
  }
}

export async function withTempDir(fn) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'm5-'))
  try {
    return await fn(dir)
  } finally {
    fs.rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

/** Runs ffmpeg on `input` and returns the content of the output file. */
export async function convert(input, { args, ext, timeoutMs = 90_000 }) {
  await ensureFfmpeg()
  return withTempDir(async (dir) => {
    const inFile = path.join(dir, 'input')
    const outFile = path.join(dir, `output.${ext}`)
    await fs.writeFile(inFile, input)
    const { code, signal, stderr } = await run(['-hide_banner', '-loglevel', 'error', '-y', '-i', inFile, ...args, outFile], {
      timeoutMs,
    })
    if (signal) throw new ToolError('That took too long to process. Try a smaller or shorter file.')
    if (code !== 0) {
      const err = new ToolError("I couldn't process that file. It may be damaged or in a format I can't read.")
      err.detail = stderr
      throw err
    }
    return fs.readFile(outFile)
  })
}

// ---------- stickers ----------

const STICKER_SIZE = 512
const MAX_STATIC_BYTES = 100 * 1024
const MAX_ANIMATED_BYTES = 500 * 1024
export const MAX_STICKER_SECONDS = 8

const fitFilter = (crop) =>
  crop
    ? `scale=${STICKER_SIZE}:${STICKER_SIZE}:force_original_aspect_ratio=increase,crop=${STICKER_SIZE}:${STICKER_SIZE},format=rgba`
    : `scale=${STICKER_SIZE}:${STICKER_SIZE}:force_original_aspect_ratio=decrease,format=rgba,pad=${STICKER_SIZE}:${STICKER_SIZE}:(ow-iw)/2:(oh-ih)/2:color=black@0`

/** Turns a picture, GIF or video into a WhatsApp sticker (WebP) with pack info inside. */
export async function makeSticker(input, { animated = false, crop = false, pack, author }) {
  const filter = fitFilter(crop)
  // Try a few quality levels until it is small enough for WhatsApp.
  const attempts = animated
    ? [
        { q: 55, fps: 15, scale: 1 },
        { q: 40, fps: 12, scale: 1 },
        { q: 30, fps: 10, scale: 0.8 },
        { q: 20, fps: 8, scale: 0.65 },
      ]
    : [{ q: 80 }, { q: 60 }, { q: 40 }, { q: 25 }]
  const limit = animated ? MAX_ANIMATED_BYTES : MAX_STATIC_BYTES

  let best = null
  for (const a of attempts) {
    const vf = animated
      ? `fps=${a.fps},${filter}${a.scale < 1 ? `,scale=${Math.round(STICKER_SIZE * a.scale)}:-1:flags=lanczos,pad=${STICKER_SIZE}:${STICKER_SIZE}:(ow-iw)/2:(oh-ih)/2:color=black@0` : ''}`
      : filter
    const args = animated
      ? ['-t', String(MAX_STICKER_SECONDS), '-vf', vf, '-c:v', 'libwebp', '-loop', '0', '-lossless', '0', '-quality', String(a.q), '-compression_level', '6', '-an']
      : ['-frames:v', '1', '-vf', vf, '-c:v', 'libwebp', '-lossless', '0', '-quality', String(a.q), '-compression_level', '6', '-an']
    const webp = await convert(input, { args, ext: 'webp', timeoutMs: animated ? 120_000 : 60_000 })
    best = webp
    if (webp.length <= limit) break
  }
  return withStickerExif(best, { pack, author })
}

/** A static sticker back to a PNG picture. */
export function stickerToPng(webp) {
  return convert(webp, { args: ['-frames:v', '1'], ext: 'png', timeoutMs: 30_000 })
}

/** Any audio to a WhatsApp voice note (Opus in an Ogg file). */
export function toVoiceNote(audio) {
  return convert(audio, { args: ['-vn', '-c:a', 'libopus', '-b:a', '32k', '-ar', '48000', '-ac', '1', '-f', 'ogg'], ext: 'ogg', timeoutMs: 60_000 })
}
