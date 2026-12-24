/** Languages for .translate and .tts. */

export const LANGUAGES = {
  af: 'Afrikaans', sq: 'Albanian', am: 'Amharic', ar: 'Arabic', hy: 'Armenian', az: 'Azerbaijani', eu: 'Basque',
  be: 'Belarusian', bn: 'Bengali', bs: 'Bosnian', bg: 'Bulgarian', ca: 'Catalan', ceb: 'Cebuano', ny: 'Chichewa',
  'zh-CN': 'Chinese', 'zh-TW': 'Chinese (Traditional)', co: 'Corsican', hr: 'Croatian', cs: 'Czech', da: 'Danish',
  nl: 'Dutch', en: 'English', eo: 'Esperanto', et: 'Estonian', tl: 'Filipino', fi: 'Finnish', fr: 'French',
  fy: 'Frisian', gl: 'Galician', ka: 'Georgian', de: 'German', el: 'Greek', gu: 'Gujarati', ht: 'Haitian Creole',
  ha: 'Hausa', haw: 'Hawaiian', iw: 'Hebrew', hi: 'Hindi', hmn: 'Hmong', hu: 'Hungarian', is: 'Icelandic',
  ig: 'Igbo', id: 'Indonesian', ga: 'Irish', it: 'Italian', ja: 'Japanese', jw: 'Javanese', kn: 'Kannada',
  kk: 'Kazakh', km: 'Khmer', rw: 'Kinyarwanda', ko: 'Korean', ku: 'Kurdish', ky: 'Kyrgyz', lo: 'Lao', la: 'Latin',
  lv: 'Latvian', lt: 'Lithuanian', lb: 'Luxembourgish', mk: 'Macedonian', mg: 'Malagasy', ms: 'Malay',
  ml: 'Malayalam', mt: 'Maltese', mi: 'Maori', mr: 'Marathi', mn: 'Mongolian', my: 'Burmese', ne: 'Nepali',
  no: 'Norwegian', or: 'Odia', ps: 'Pashto', fa: 'Persian', pl: 'Polish', pt: 'Portuguese', pa: 'Punjabi',
  ro: 'Romanian', ru: 'Russian', sm: 'Samoan', gd: 'Scots Gaelic', sr: 'Serbian', st: 'Sesotho', sn: 'Shona',
  sd: 'Sindhi', si: 'Sinhala', sk: 'Slovak', sl: 'Slovenian', so: 'Somali', es: 'Spanish', su: 'Sundanese',
  sw: 'Swahili', sv: 'Swedish', tg: 'Tajik', ta: 'Tamil', tt: 'Tatar', te: 'Telugu', th: 'Thai', tr: 'Turkish',
  tk: 'Turkmen', uk: 'Ukrainian', ur: 'Urdu', ug: 'Uyghur', uz: 'Uzbek', vi: 'Vietnamese', cy: 'Welsh',
  xh: 'Xhosa', yi: 'Yiddish', yo: 'Yoruba', zu: 'Zulu',
}

/** Languages Google's voice can speak. */
export const VOICE_LANGUAGES = new Set([
  'af', 'sq', 'ar', 'hy', 'bn', 'bs', 'ca', 'zh-CN', 'zh-TW', 'hr', 'cs', 'da', 'nl', 'en', 'eo', 'fi', 'fr', 'de',
  'el', 'gu', 'hi', 'hu', 'is', 'id', 'it', 'ja', 'jw', 'kn', 'km', 'ko', 'la', 'lv', 'mk', 'ml', 'mr', 'my', 'ne',
  'no', 'pl', 'pt', 'ro', 'ru', 'sr', 'si', 'sk', 'es', 'su', 'sw', 'sv', 'ta', 'te', 'th', 'tr', 'uk', 'ur', 'vi',
  'cy', 'tl',
])

// Two-letter codes that are also everyday English words. Typing "my name is..." must not
// pick Burmese, so these need a leading dash: -my, -it, -no ...
const AMBIGUOUS = new Set(['am', 'be', 'is', 'it', 'my', 'no', 'or', 'so'])

const byCode = new Map(Object.keys(LANGUAGES).map((code) => [code.toLowerCase(), code]))
const byName = new Map(Object.entries(LANGUAGES).map(([code, name]) => [name.toLowerCase(), code]))
const ALIASES = { he: 'iw', jv: 'jw', zh: 'zh-CN', chinese: 'zh-CN', burmese: 'my', myanmar: 'my', tagalog: 'tl', farsi: 'fa', 'chinese simplified': 'zh-CN' }

/** "french", "fr", "-it" -> { code, name }, or null when it is not a language. */
export function resolveLanguage(token) {
  if (!token) return null
  let t = String(token).toLowerCase().trim()
  const forced = t.startsWith('-')
  if (forced) t = t.slice(1)
  if (!t) return null

  const code = byName.get(t) ?? ALIASES[t] ?? (!forced && AMBIGUOUS.has(t) ? null : byCode.get(t))
  return code ? { code, name: LANGUAGES[code] } : null
}

export const languageList = () =>
  Object.entries(LANGUAGES)
    .map(([code, name]) => `${name} (${code})`)
    .join(', ')
