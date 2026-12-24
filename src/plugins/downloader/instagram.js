import { linkDownloader } from '../../utils/linkDownloader.js'

export default linkDownloader({
  name: 'instagram',
  aliases: ['ig', 'insta'],
  description: 'Download an Instagram reel, post or story',
  path: '/api/download/instagram',
  example: 'https://www.instagram.com/reel/xxxx/',
})
