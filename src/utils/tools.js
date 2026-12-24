/** An error whose message is safe and useful to show to the user as it is. */
export class ToolError extends Error {
  constructor(message) {
    super(message)
    this.name = 'ToolError'
  }
}

export class HttpError extends Error {
  constructor(status, url) {
    super(`HTTP ${status}`)
    this.name = 'HttpError'
    this.status = status
    this.url = url
  }
}

/**
 * Wraps a command so that expected problems (no internet, tool missing, bad input)
 * become a short friendly reply instead of the generic "ran into a problem".
 */
export const guarded = (fn) => async (ctx) => {
  try {
    await fn(ctx)
  } catch (err) {
    if (err instanceof ToolError) {
      await ctx.reply(`⚠️ ${err.message}`)
    } else if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      await ctx.reply('⚠️ That took too long to answer. Please try again in a moment.')
    } else if (err instanceof HttpError) {
      await ctx.reply(`⚠️ The service answered with an error (${err.status}). Please try again later.`)
    } else if (err?.name === 'TypeError' && /fetch failed/i.test(String(err.message))) {
      await ctx.reply("⚠️ I couldn't reach the internet service right now. Check the connection and try again.")
    } else {
      throw err
    }
  }
}

/** The text after the command, or the text of the message you replied to. */
export function textInput(ctx, quotedTextOf) {
  return ctx.body || quotedTextOf(ctx) || ''
}
