import { normalizeSpeech } from './pacing'
import { findSentenceEnd } from './sentence.mjs'

const spanish = new Set(
  (
    'el la los las un una unos unas de del al y o pero que en por para con sin sobre entre hasta desde hacia ' +
    'es son está están estoy estás estamos era fue ser estar hay tengo tiene tienen tienes puedo puede puedes pueden ' +
    'quiero quieres necesito dónde donde cómo como qué cuál cuándo cuánto quién porque mi mis tu tus su sus me te se nos le les lo yo tú él ella ellos ' +
    'este esta esto estos estas ese esa eso aquí ahí allí muy más menos también ya sí hola gracias vale bueno ahora hacer hice voy vas vamos ayuda ' +
    'listo lista hecho completado terminado corregido actualizado cambios pruebas permiso continuar siguiente paso funciona falló'
  ).split(' ')
)
const english = new Set(
  'the a an of and or but that this these those in on at by for with without from to into about is are am was were be been being do does did have has had can could will would should shall may might must i you he she it we they my your our their what where when why how which who there here not yes'.split(
    ' '
  )
)

export type Language = 'es' | 'en'
export function language(text: string, fallback: Language = 'en'): Language {
  let score = /[¿¡ñ]/i.test(text) ? 3 : /[áéíóú]/i.test(text) ? 2 : 0
  for (const word of text.toLowerCase().match(/\p{L}+/gu) ?? [])
    score += Number(spanish.has(word)) - Number(english.has(word))
  return score === 0 ? fallback : score > 0 ? 'es' : 'en'
}

const sensitive =
  /(?:password|passwd|passphrase|contrase[ñn]a|credencial|credential|secret|token|clave|api[ _-]?key|private[ _-]?key|bearer|authorization|cookie|recovery phrase|seed phrase|one.time|verification code|código de acceso|\bpin\b|\botp\b|BEGIN [A-Z ]*KEY|(?:sk|ghp|github_pat|xox\w|AKIA)[_-][\w-]+|\S+@\S+|\d{5,}|[A-Za-z0-9+_-]{24,}(?![a-z]))/i
// Remove complete address tokens before the conservative credential check.
// Unrecognised @ tokens and other credential markers still suppress the line.
const address =
  /(?<!\S)[<(*\[]*[\p{L}\d._%+-]+@(?:[\p{L}\d-]+\.)+[\p{L}]{2,}[>)*\]]*(?=[.,;:!?]?(?:\s|$))/gu

const command =
  /^(?:[$%>]\s|(?:sudo|git|gh|npm|npx|pnpm|yarn|bun|node|python\d*|curl|wget|bash|zsh|sh|cd|ls|rm|cp|mv|mkdir|chmod|cat|echo|docker|brew|cargo|make|pip|orca(?= (?:plugin|agent|bot|terminal|orchestration)\b)|export|import|const|let|var|function|class|select .* from)\s)/i

export function cleanup(raw: string, pauses: number[] = []): string[] {
  const clean: string[] = []
  let soft = false
  let redactNext = false
  let privateKey = false
  let fence = ''
  for (let line of raw.normalize('NFKC').split(/\r?\n/)) {
    const hardBreak = /  $/.test(line)
    line = line.trim()
    if (!line && !fence && clean.length) pauses[clean.length - 1] = 400
    const join = soft
    soft = false
    const heading = /^#{1,6}\s/.test(line)
    const item = /^(?:[-*+•]|\d+[.)])\s/.test(line)
    const structured = item || line.includes('|')
    const block = /^(\x60{3,}|~{3,})/.exec(line)?.[1]
    if (block) {
      if (!fence) fence = block
      else if (block.startsWith(fence)) fence = ''
      continue
    }
    if (/BEGIN .*PRIVATE KEY/.test(line)) privateKey = true
    if (/END .*PRIVATE KEY/.test(line)) {
      privateKey = false
      continue
    }
    if (fence || privateKey || !line) continue
    if (redactNext) {
      redactNext = false
      continue
    }
    const redacted = line.replace(address, ' ')
    if (redacted !== line && /(?:[:=]| is| es)\s*$/i.test(line)) redactNext = true
    line = redacted
    if (sensitive.test(line.replace(/(?:https?:\/\/|www\.)\S+|\S*[\\/]\S*|\b[\da-f]{7,}\b/gi, ' '))) {
      redactNext = /(?:[:=]| is| es)\s*$/i.test(line)
      continue
    }
    line = line.replace(/^>\s+/, '')
    line = line
      .replace(/\be\.g\./gi, 'for example')
      .replace(/\bi\.e\./gi, 'that is')
      .replace(/\bp\.\s*ej\./gi, 'por ejemplo')
      .replace(/!?\[([^\]]*)\]\([^)\n]+\)/g, '$1')
      .replace(/\x60+[^\x60]*(?:\x60+|$)/g, ' ')
      .replace(
        /(?:https?:\/\/|www\.)\S+|\S*[\\/]\S*|\b[\da-f]{7,}\b|\b[\w-]+(?:\.[a-z][\w-]*)+\b/gi,
        ' '
      )
      .replace(/^\s*(?:#+|[-*+•]|\d+[.)])\s+/, '')
      .replace(/\[[ xX]\]\s*/g, '')
      .replace(/[*~]/g, '')
      .trim()
      .replace(
        /(?:run|execute|ejecuta)\s+(?:sudo|git|gh|npm|npx|pnpm|yarn|bun|node|python\d*|curl|wget|bash|docker|brew|cargo|make|pip|orca)\s+[^.!?]*/gi,
        ''
      )
    if (
      sensitive.test(line) ||
      command.test(line) ||
      /[{}<>=$\\]|--\w|\w_\w|\w+\(.*\)|\b\w+\d+\w+[A-Z]\w*/.test(line)
    )
      continue
    line = line
      .replace(/;/g, ',')
      .replace(/\s*\|\s*/g, ', ')
      .replace(/[^\p{L}\p{N}.,:?!¡¿'’% &+\-]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .replace(/\s+([.,!?])/g, '$1')
      .replace(/^[, ]+|[, ]+$/g, '')
    if (/(?:\p{L}|\d%)/u.test(line) && !/^(?:(?:and|or|y|o)\b[ .,]*)+$/i.test(line)) {
      if (item && !/[.!?]$/.test(line)) line += '.'
      // Merge soft wraps only after filtering each source line independently.
      const last = clean.length - 1
      if (join && !heading && !structured) clean[last] += ' ' + line
      else {
        if (last >= 0 && (heading || structured))
          pauses[last] = Math.max(pauses[last], heading ? 400 : 250)
        clean.push(line)
        pauses.push(0)
      }
      soft = !heading && !structured && !hardBreak && !/[.!?:]$/.test(line)
      pauses[clean.length - 1] = heading
        ? 400
        : structured || hardBreak || line.endsWith(':')
          ? 250
          : 150
    }
  }
  return clean
}

export type Sentence = { text: string; language: Language; pause?: number }
export function* sentences(
  rows: string[],
  fallback: Language = 'en',
  pauses: number[] = []
): Generator<Sentence> {
  for (const [index, row] of rows.entries()) {
    let rest = row
    while (rest) {
      let end = findSentenceEnd(rest, 0, true)
      if (end < 1) end = rest.length
      if (end > 210) end = rest.lastIndexOf(' ', 210) > 0 ? rest.lastIndexOf(' ', 210) : 210
      const text = rest.slice(0, end).trim()
      rest = rest.slice(end).trim()
      fallback = language(text, fallback)
      if (text)
        yield {
          text: normalizeSpeech(text, fallback),
          language: fallback,
          pause: rest ? (/[.!?]$/.test(text) ? 150 : 40) : (pauses[index] ?? 400)
        }
    }
  }
}

export function speaker(name: string) {
  // Only short, plain labels. Never read a task title, arbitrary prompt, or identifier.
  return /^[\p{L}][\p{L} \-]{1,28}$/u.test(name) && !sensitive.test(name)
    ? name.replace(/-/g, ' ')
    : 'Orca'
}

export function announcement(name: string, state: string, body: string, filtered?: () => void) {
  const pauses: number[] = []
  const rows = cleanup(body, pauses)
  if (state === 'done' && body && !rows.length) filtered?.()
  if (state === 'item' || state === 'waiting' || state === 'blocked') {
    const question = rows.filter((s) => s.length <= 125 && /^[^.!?]+\?$/.test(s)).pop()
    if (question) {
      const lang = language(question)
      return sentences([speaker(name) + (lang === 'es' ? ' pregunta, ' : ' asks, ') + question], lang)
    }
    rows.length = 0
  }
  const lang = language(rows.slice(0, 3).join(' '))
  const who = speaker(name)
  const intro =
    lang === 'es'
      ? who + ' respondió.'
      : state === 'waiting'
        ? who + ' needs your input.'
        : state === 'blocked'
          ? who + ' is blocked and needs your help.'
          : state === 'item'
            ? who + ' has an item that needs you.'
            : who + ' replied.'
  return sentences([intro, ...rows], lang, [150, ...pauses])
}
