import { guarded } from '../../utils/tool.js'
import { askAi } from './ai.js'

export default {
  name: 'gpt',
  category: 'ai',
  description: 'Ask the GPT AI model',
  usage: 'gpt <question>',
  run: guarded((ctx) => askAi(ctx, 'gpt')),
}
