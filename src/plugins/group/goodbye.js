import { createGreeter } from '../../utils/greeter.js'

export default createGreeter({
  name: 'goodbye',
  emoji: '🚪',
  action: 'remove',
  description: 'Say goodbye when someone leaves',
  defaultText: '{user} left *{group}*. Goodbye! 👋',
})
