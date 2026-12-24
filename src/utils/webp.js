/**
 * Tiny WebP helpers (no dependencies): put WhatsApp sticker info (pack name, author)
 * inside a .webp file, and detect animated stickers.
 */
import { randomUUID } from 'node:crypto'

const FOURCC = (buf, at) => buf.toString('ascii', at, at + 4)

function chunksOf(webp) {
  if (webp.length < 20 || FOURCC(webp, 0) !== 'RIFF' || FOURCC(webp, 8) !== 'WEBP') {
    throw new Error('not a WebP file')
  }
  const chunks = []
  let at = 12
  while (at + 8 <= webp.length) {
    const size = webp.readUInt32LE(at + 4)
    const end = Math.min(at + 8 + size, webp.length)
    chunks.push({ id: FOURCC(webp, at), data: webp.subarray(at + 8, end) })
    at += 8 + size + (size % 2)
  }
  return chunks
}

function chunk(id, data) {
  const head = Buffer.alloc(8)
  head.write(id, 0, 'ascii')
  head.writeUInt32LE(data.length, 4)
  return Buffer.concat([head, data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)])
}

const uint24 = (n) => Buffer.from([n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff])

/** The EXIF block WhatsApp reads sticker pack info from. */
export function stickerExif({ pack, author, emojis = [] }) {
  const json = Buffer.from(
    JSON.stringify({
      'sticker-pack-id': randomUUID(),
      'sticker-pack-name': pack,
      'sticker-pack-publisher': author,
      emojis,
    }),
    'utf8',
  )
  const header = Buffer.from([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16,
    0x00, 0x00, 0x00,
  ])
  header.writeUInt32LE(json.length, 14)
  return Buffer.concat([header, json])
}

export function isAnimatedWebp(webp) {
  try {
    return chunksOf(webp).some((c) => c.id === 'ANIM')
  } catch {
    return false
  }
}

function dimensionsOf(c) {
  if (c.id === 'VP8 ') {
    // keyframe: 3-byte tag, start code 9d 01 2a, then 14-bit width and height
    return { width: c.data.readUInt16LE(6) & 0x3fff, height: c.data.readUInt16LE(8) & 0x3fff, alpha: false }
  }
  if (c.id === 'VP8L') {
    const bits = c.data.readUInt32LE(1)
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, alpha: Boolean((bits >> 28) & 1) }
  }
  throw new Error('unsupported WebP')
}

/** Returns a copy of the WebP with the sticker info embedded (replacing any older info). */
export function withStickerExif(webp, info) {
  const chunks = chunksOf(webp).filter((c) => c.id !== 'EXIF')
  let vp8x = chunks.find((c) => c.id === 'VP8X')

  if (!vp8x) {
    const image = chunks.find((c) => c.id === 'VP8 ' || c.id === 'VP8L')
    if (!image) throw new Error('unsupported WebP')
    const { width, height, alpha } = dimensionsOf(image)
    const data = Buffer.alloc(10)
    data[0] = alpha ? 0x10 : 0
    uint24(width - 1).copy(data, 4)
    uint24(height - 1).copy(data, 7)
    vp8x = { id: 'VP8X', data }
    chunks.unshift(vp8x)
  } else {
    vp8x = { id: 'VP8X', data: Buffer.from(vp8x.data) }
    chunks[chunks.findIndex((c) => c.id === 'VP8X')] = vp8x
  }
  vp8x.data[0] |= 0x08 // "has EXIF" flag

  const body = Buffer.concat([...chunks.map((c) => chunk(c.id, c.data)), chunk('EXIF', stickerExif(info))])
  const head = Buffer.alloc(12)
  head.write('RIFF', 0, 'ascii')
  head.writeUInt32LE(body.length + 4, 4)
  head.write('WEBP', 8, 'ascii')
  return Buffer.concat([head, body])
}
