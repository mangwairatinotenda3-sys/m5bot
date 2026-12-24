import { linkDownloader } from '../../utils/linkDownloader.js'

export default linkDownloader({
  name: 'twitter',
  aliases: ['x', 'tw'],
  description: 'Download the video or images of a post on X (Twitter)',
  path: '/api/download/twitter',
  example: 'https://x.com/user/status/123',
})
