import { linkDownloader } from '../../utils/linkDownloader.js'

export default linkDownloader({
  name: 'pinterest',
  aliases: ['pin'],
  description: 'Download a Pinterest image or video',
  path: '/api/download/pinterest',
  example: 'https://pin.it/xxxx',
})
