/**
 * A small, safe calculator. It never uses eval(): it reads the text itself.
 * Supports + - * / ^ ** % ! ( ), percent ("20% of 500", "50%"), constants and functions.
 */

const FUNCTIONS = {
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil,
  trunc: Math.trunc, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos,
  atan: Math.atan, ln: Math.log, log: Math.log10, log2: Math.log2, exp: Math.exp, min: Math.min, max: Math.max,
  pow: Math.pow,
}
const CONSTANTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, deg: Math.PI / 180 }

const MAX_LENGTH = 200
const MAX_DEPTH = 40

export class CalcError extends Error {}

function normalize(input) {
  return String(input)
    .toLowerCase()
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, ' pi ')
    .replace(/√\s*\(/g, ' sqrt(')
    .replace(/√\s*([\d.]+)/g, ' sqrt($1)')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/(\d)\s*x\s*(?=[\d.(])/g, '$1*')
    .replace(/([\d.]+)\s*%\s*of\s+/g, '($1/100)*')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokenize(text) {
  const tokens = []
  let i = 0
  while (i < text.length) {
    const c = text[i]
    if (c === ' ') {
      i += 1
    } else if (/[0-9.]/.test(c)) {
      const m = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/.exec(text.slice(i))
      if (!m) throw new CalcError(`I don't understand "${text.slice(i, i + 6)}".`)
      tokens.push({ t: 'num', v: Number(m[0]) })
      i += m[0].length
    } else if (/[a-z]/.test(c)) {
      const m = /^[a-z][a-z0-9]*/.exec(text.slice(i))
      tokens.push({ t: 'id', v: m[0] })
      i += m[0].length
    } else if (text.startsWith('**', i)) {
      tokens.push({ t: 'op', v: '^' })
      i += 2
    } else if ('+-*/^%!(),'.includes(c)) {
      tokens.push({ t: 'op', v: c })
      i += 1
    } else {
      throw new CalcError(`I don't understand "${c}".`)
    }
  }
  return tokens
}

class Parser {
  constructor(tokens) {
    this.tokens = tokens
    this.pos = 0
    this.depth = 0
  }

  peek(offset = 0) {
    return this.tokens[this.pos + offset]
  }

  isOp(v, offset = 0) {
    const tok = this.peek(offset)
    return tok?.t === 'op' && tok.v === v
  }

  eat(v) {
    if (!this.isOp(v)) throw new CalcError(v === ')' ? 'A bracket is not closed.' : `Expected "${v}".`)
    this.pos += 1
  }

  /** Can the token at `offset` start a new number, bracket, constant or function? */
  startsOperand(offset = 0) {
    const tok = this.peek(offset)
    return Boolean(tok) && (tok.t === 'num' || tok.t === 'id' || (tok.t === 'op' && tok.v === '('))
  }

  parse() {
    if (!this.tokens.length) throw new CalcError('Type something to calculate.')
    const value = this.expression()
    if (this.pos < this.tokens.length) throw new CalcError('I could not read the end of that.')
    return value
  }

  expression() {
    let left = this.term()
    while (this.isOp('+') || this.isOp('-')) {
      const op = this.tokens[this.pos++].v
      const right = this.term()
      left = op === '+' ? left + right : left - right
    }
    return left
  }

  term() {
    let left = this.unary()
    for (;;) {
      if (this.isOp('*') || this.isOp('/')) {
        const op = this.tokens[this.pos++].v
        const right = this.unary()
        if (op === '/' && right === 0) throw new CalcError("You can't divide by zero.")
        left = op === '*' ? left * right : left / right
      } else if (this.isOp('%') && this.startsOperand(1)) {
        this.pos += 1 // "10 % 3" is the remainder
        const right = this.unary()
        if (right === 0) throw new CalcError("You can't divide by zero.")
        left %= right
      } else if (this.startsOperand()) {
        left *= this.unary() // "2(3+4)", "2pi"
      } else return left
    }
  }

  unary() {
    if (this.isOp('-')) {
      this.pos += 1
      return -this.unary()
    }
    if (this.isOp('+')) {
      this.pos += 1
      return this.unary()
    }
    return this.power()
  }

  power() {
    const base = this.postfix()
    if (this.isOp('^')) {
      this.pos += 1
      if (++this.depth > MAX_DEPTH) throw new CalcError('That is too complicated.')
      const exponent = this.unary() // right-associative: 2^3^2 = 2^9
      this.depth -= 1
      return base ** exponent
    }
    return base
  }

  postfix() {
    let value = this.primary()
    for (;;) {
      if (this.isOp('!')) {
        this.pos += 1
        if (!Number.isInteger(value) || value < 0 || value > 170) throw new CalcError('Factorial needs a whole number from 0 to 170.')
        let f = 1
        for (let k = 2; k <= value; k += 1) f *= k
        value = f
      } else if (this.isOp('%') && !this.startsOperand(1)) {
        this.pos += 1 // "50%" on its own means 0.5
        value /= 100
      } else return value
    }
  }

  primary() {
    const tok = this.peek()
    if (!tok) throw new CalcError('That ended too soon.')
    if (++this.depth > MAX_DEPTH) throw new CalcError('That is too complicated.')
    try {
      if (tok.t === 'num') {
        this.pos += 1
        return tok.v
      }
      if (tok.t === 'op' && tok.v === '(') {
        this.pos += 1
        const value = this.expression()
        this.eat(')')
        return value
      }
      if (tok.t === 'id') {
        this.pos += 1
        if (this.isOp('(')) {
          const fn = FUNCTIONS[tok.v]
          if (!fn) throw new CalcError(`I don't know the function "${tok.v}".`)
          this.pos += 1
          const args = []
          if (!this.isOp(')')) {
            do args.push(this.expression())
            while (this.isOp(',') && (this.pos += 1))
          }
          this.eat(')')
          return fn(...args)
        }
        if (tok.v in CONSTANTS) return CONSTANTS[tok.v]
        throw new CalcError(`I don't know "${tok.v}".`)
      }
      throw new CalcError(`I did not expect "${tok.v}" there.`)
    } finally {
      this.depth -= 1
    }
  }
}

export function evaluate(input) {
  const text = normalize(input)
  if (text.length > MAX_LENGTH) throw new CalcError('That is too long to calculate.')
  const value = new Parser(tokenize(text)).parse()
  if (!Number.isFinite(value)) throw new CalcError('That has no usable answer (too big, or not a number).')
  return value
}

/** 0.1 + 0.2 -> "0.3", 1234567.891 -> "1,234,567.891", very big/small -> scientific. */
export function formatNumber(value) {
  const n = Number(value.toPrecision(12))
  if (n === 0) return '0'
  const abs = Math.abs(n)
  if (abs >= 1e15 || abs < 1e-9) return n.toExponential(8).replace(/\.?0+e/, 'e').replace('e+', 'e')

  const plain = abs < 1e-6 ? n.toFixed(15).replace(/0+$/, '') : String(n)
  const [whole, fraction] = plain.replace('-', '').split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${n < 0 ? '-' : ''}${grouped}${fraction ? `.${fraction}` : ''}`
}
