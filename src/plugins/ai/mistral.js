import { guarded } from '../../utils/tool.js'
import { askAi } from './ai.js'

export default {
  name: 'mistral',
  category: 'ai',
  description: 'Ask the Mistral AI model',
  usage: 'mistral <question>',
  run: guarded((ctx) => askAi(ctx, 'mistral')),
}
