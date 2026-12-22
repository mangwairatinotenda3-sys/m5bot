import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

try {
  process.loadEnvFile(path.join(root, '.env'))
} catch {
  // No .env file: fall back to the real environment variables.
}

const digits = (value) => String(value ?? '').replace(/\D/g, '')

const number = (value, fallback, { min = 0 } = {}) => {
  if (value === undefined || value === '') return fallback
  const n = Number(value)
  return Number.isFinite(n) && n >= min ? n : fallback
}

const secret = process.env.SESSION_SECRET ?? ''
if (secret.length < 16) {
  throw new Error(
    'SESSION_SECRET is missing or too short in your .env file.\n' +
      "Generate one with:  node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"",
  )
}

// Never read a bare PREFIX variable: Termux sets PREFIX to its own install path.
const rawPrefix = (process.env.BOT_PREFIX ?? '').trim()
const prefix = rawPrefix.length >= 1 && rawPrefix.length <= 3 ? rawPrefix : '.'

const dataDir = path.resolve(root, process.env.DATA_DIR || './data')
fs.mkdirSync(dataDir, { recursive: true })

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))

export const config = Object.freeze({
  root,
  dataDir,
  dbPath: path.join(dataDir, 'm5bot.db'),
  botName: process.env.BOT_NAME || 'M5 Bot',
  version: pkg.version,
  prefix,
  sudo: (process.env.OWNER_NUMBER ?? '').split(',').map(digits).filter(Boolean),
  secret,
  maxSessions: number(process.env.MAX_SESSIONS, 10, { min: 1 }),
  pairingTimeoutMs: number(process.env.PAIRING_TIMEOUT_SECONDS, 180, { min: 30 }) * 1000,
  logLevel: (process.env.LOG_LEVEL || 'info').toLowerCase(),
})
