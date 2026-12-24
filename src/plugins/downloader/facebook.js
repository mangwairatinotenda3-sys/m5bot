import { linkDownloader } from '../../utils/linkDownloader.js'

export default linkDownloader({
  name: 'facebook',
  aliases: ['fb'],
  description: 'Download a public Facebook video or reel',
  path: '/api/download/facebook',
  example: 'https://www.facebook.com/reel/xxxx',
})
