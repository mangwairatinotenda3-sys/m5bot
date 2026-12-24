import { guarded } from '../../utils/tool.js'
import { askAi } from './ai.js'

export default {
  name: 'gemini',
  category: 'ai',
  description: 'Ask the Gemini AI model',
  usage: 'gemini <question>',
  run: guarded((ctx) => askAi(ctx, 'gemini')),
}
