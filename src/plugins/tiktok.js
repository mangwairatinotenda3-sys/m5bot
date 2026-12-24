import { linkDownloader } from '../../utils/linkDownloader.js'

export default linkDownloader({
  name: 'tiktok',
  aliases: ['tt'],
  description: 'Download a TikTok video without watermark (or photo post)',
  path: '/api/download/tiktok',
  example: 'https://vt.tiktok.com/ZSbF9V9Eh/',
})
