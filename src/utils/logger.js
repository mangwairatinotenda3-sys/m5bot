import util from 'node:util'
import { config } from '../config.js'

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 }
const threshold = LEVELS[config.logLevel] ?? LEVELS.info
const useColor = Boolean(process.stdout.isTTY)

const TAGS = {
  debug: ['90', 'DEBUG'],
  info: ['36', 'INFO '],
  warn: ['33', 'WARN '],
  error: ['31', 'ERROR'],
}

const paint = (code, text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text)
const stamp = () => new Date().toTimeString().slice(0, 8)

function render(args, level) {
  return args
    .map((arg) => {
      if (typeof arg === 'string') return arg
      if (arg instanceof Error) {
        return level === 'error' || threshold <= LEVELS.debug ? arg.stack : `${arg.name}: ${arg.message}`
      }
      return util.inspect(arg, { depth: 3, breakLength: 120 })
    })
    .join(' ')
}

export function createLogger(scope) {
  const write = (level) => (...args) => {
    if (LEVELS[level] < threshold) return
    const [color, tag] = TAGS[level]
    const line = `${paint('90', stamp())} ${paint(color, tag)} ${paint('35', `[${scope}]`)} ${render(args, level)}`
    if (level === 'warn' || level === 'error') console.error(line)
    else console.log(line)
  }

  return {
    debug: write('debug'),
    info: write('info'),
    warn: write('warn'),
    error: write('error'),
  }
}
