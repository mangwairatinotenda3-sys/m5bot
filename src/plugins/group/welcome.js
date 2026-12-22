import { createGreeter } from '../../utils/greeter.js'

export default createGreeter({
  name: 'welcome',
  emoji: '👋',
  action: 'add',
  description: 'Greet new members when they join',
  defaultText: 'Welcome {user} to *{group}*! 🎉\nYou are member number {count}.',
})
