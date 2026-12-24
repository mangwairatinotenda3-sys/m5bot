import { getJson } from '../../utils/http.js'
import { guarded } from '../../utils/tool.js'

const CODES = {
  0: ['☀️', 'Clear sky'], 1: ['🌤️', 'Mostly clear'], 2: ['⛅', 'Partly cloudy'], 3: ['☁️', 'Overcast'],
  45: ['🌫️', 'Fog'], 48: ['🌫️', 'Freezing fog'],
  51: ['🌦️', 'Light drizzle'], 53: ['🌦️', 'Drizzle'], 55: ['🌦️', 'Heavy drizzle'], 56: ['🌧️', 'Freezing drizzle'], 57: ['🌧️', 'Freezing drizzle'],
  61: ['🌧️', 'Light rain'], 63: ['🌧️', 'Rain'], 65: ['🌧️', 'Heavy rain'], 66: ['🌧️', 'Freezing rain'], 67: ['🌧️', 'Freezing rain'],
  71: ['🌨️', 'Light snow'], 73: ['🌨️', 'Snow'], 75: ['❄️', 'Heavy snow'], 77: ['🌨️', 'Snow grains'],
  80: ['🌦️', 'Light showers'], 81: ['🌧️', 'Showers'], 82: ['⛈️', 'Violent showers'], 85: ['🌨️', 'Snow showers'], 86: ['🌨️', 'Heavy snow showers'],
  95: ['⛈️', 'Thunderstorm'], 96: ['⛈️', 'Thunderstorm with hail'], 99: ['⛈️', 'Severe thunderstorm with hail'],
}
const describe = (code) => CODES[code] ?? ['🌡️', 'Unknown']
const round = (n) => Math.round(Number(n))

export default {
  name: 'weather',
  aliases: ['w', 'forecast'],
  description: 'Weather now and the next 3 days for any city',
  usage: 'weather <city>',

  run: guarded(async (ctx) => {
    const city = ctx.body.trim()
    if (!city || city.length > 80) {
      await ctx.reply(`Type a city after *${ctx.prefix}weather*. Example: ${ctx.prefix}weather Harare`)
      return
    }
    const geo = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`)
    const place = geo.results?.[0]
    if (!place) {
      await ctx.reply(`🔎 I couldn't find a place called "${city}".`)
      return
    }
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
      '&timezone=auto&forecast_days=4'
    const w = await getJson(url)
    const cur = w.current
    const [icon, text] = describe(cur.weather_code)
    const where = [place.name, place.admin1, place.country].filter(Boolean).join(', ')

    const lines = [
      `${icon} *${where}*`,
      `${text}, *${round(cur.temperature_2m)}°C* (feels ${round(cur.apparent_temperature)}°C)`,
      `💧 Humidity ${round(cur.relative_humidity_2m)}%   💨 Wind ${round(cur.wind_speed_10m)} km/h`,
      '',
      '*Next days*',
    ]
    const d = w.daily
    for (let i = 1; i < d.time.length; i += 1) {
      const [dayIcon] = describe(d.weather_code[i])
      const day = new Date(`${d.time[i]}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
      lines.push(`${dayIcon} ${day}: ${round(d.temperature_2m_min[i])}° / ${round(d.temperature_2m_max[i])}°C, rain ${round(d.precipitation_probability_max[i] ?? 0)}%`)
    }
    await ctx.reply(lines.join('\n'))
  }),
}
