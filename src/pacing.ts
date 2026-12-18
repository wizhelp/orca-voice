import type { Language } from './text'

const counts = {
  en: 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(
    ' '
  ),
  es: 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(
    ' '
  )
}
const tens = {
  en: '_ _ twenty thirty forty fifty sixty seventy eighty ninety'.split(' '),
  es: '_ _ veinte treinta cuarenta cincuenta sesenta setenta ochenta noventa'.split(' ')
}
const hundreds =
  'cero ciento doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos'.split(
    ' '
  )
const units: Record<string, string[]> = {
  ms: ['millisecond', 'milisegundo'],
  s: ['second', 'segundo'],
  min: ['minute', 'minuto'],
  h: ['hour', 'hora'],
  km: ['kilometer', 'kilómetro'],
  kg: ['kilogram', 'kilogramo'],
  kb: ['kilobyte', 'kilobyte'],
  mb: ['megabyte', 'megabyte'],
  gb: ['gigabyte', 'gigabyte']
}

// The credential filter already drops long digit strings. Keep the same
// reading for short counts and decimals across all four speech engines.
function cardinal(n: number, lang: Language): string {
  const es = lang === 'es'
  if (counts[lang][n]) return counts[lang][n]
  if (n < 100)
    return tens[lang][Math.floor(n / 10)] + (n % 10 ? (es ? ' y ' : ' ') + counts[lang][n % 10] : '')
  if (es && n === 100) return 'cien'
  const scale = n >= 1000 ? 1000 : 100
  const lead = Math.floor(n / scale)
  const prefix =
    scale === 1000
      ? es && lead === 1
        ? 'mil'
        : counts[lang][lead] + (es ? ' mil' : ' thousand')
      : es
        ? hundreds[lead]
        : counts.en[lead] + ' hundred'
  return prefix + (n % scale ? ' ' + cardinal(n % scale, lang) : '')
}
export function normalizeSpeech(text: string, language: Language) {
  const es = language === 'es'
  return text
    .replace(/\b(?:API|CPU|GPU|UI|PR|URL|HTML|CSS)\b/g, (word) => word.split('').join(' '))
    .replace(/\betc\./gi, es ? 'etcétera' : 'et cetera')
    .replace(/\b(?:approx|aprox)\./gi, es ? 'aproximadamente' : 'approximately')
    .replace(/\bvs\./gi, es ? 'contra' : 'versus')
    .replace(/\s*&\s*/g, es ? ' y ' : ' and ')
    .replace(/\s*\+\s*(?=\d)/g, es ? ' más ' : ' plus ')
    .replace(/\s+\+\s+/g, es ? ' más ' : ' plus ')
    .replace(
      /(?<![\p{L}\d])(\d{1,4})(?:([.,])(\d{1,4}))?(?:\s*(ms|s|min|h|km|kg|kb|mb|gb)\b|\s*(%))?(?![\p{L}\d])/giu,
      (_, whole, separator, fraction, unit, percent) => {
        const grouped = fraction?.length === 3 && separator === (es ? '.' : ',') && whole !== '0'
        const integer = grouped ? whole + fraction : whole
        if (integer.length > 4) return _
        const digits = (s: string) => Array.from(s, (d) => counts[language][Number(d)]).join(' ')
        let words = integer.startsWith('0') ? digits(integer) : cardinal(Number(integer), language)
        if (fraction && !grouped) words += (es ? ' coma ' : ' point ') + digits(fraction)
        if (percent) return words + (es ? ' por ciento' : ' percent')
        if (!unit) return words
        const name = units[unit.toLowerCase()][Number(es)]
        if (es) words = words.replace(/uno$/, name === 'hora' ? 'una' : 'un')
        return words + ' ' + name + (integer === '1' && !fraction ? '' : 's')
      }
    )
    .trim()
}
