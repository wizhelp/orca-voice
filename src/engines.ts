import type { Options } from './protocol'
import type { Sentence } from './text'
import { render, warm, release } from './piper/index.mjs'
import { systemSpeech, installed } from './system'
import { cloudSentence, reason } from './cloud'

function localVoices(o: Options) {
  return o.engine === 'piper'
    ? o
    : {
        get speed() {
          return o.speed
        },
        en: o.kokoroEn,
        es: o.kokoroEs === 'piper' ? o.es : o.kokoroEs
      }
}
export function keepWarm(o: Options, signal: AbortSignal) {
  if (o.engine === 'kokoro' || o.engine === 'piper') {
    const { en, es } = localVoices(o)
    return warm([en, es], signal)
  }
  release()
  if (o.engine === 'mac') return installed().catch(() => {})
}

// A long first sentence can take much longer to synthesize than the
// spoken bot label. Give the player one phrase of runway in that case.
// Prefer a clause boundary and keep the original pause on the last piece.
export function* phrases(part: Sentence, opening: boolean) {
  let text = part.text
  let limit = opening ? 48 : 88
  while (text.length > limit + 12) {
    const prefix = text.slice(0, limit + 1)
    const punctuation = [...prefix.matchAll(/[,;:] /g)].at(-1)?.index ?? 0
    const connective =
      [...prefix.matchAll(/ (?=(?:and|or|but|when|with|for|to|y|o|pero|cuando|con|para) )/gi)].at(-1)
        ?.index ?? 0
    const at = punctuation > limit / 2 ? punctuation : connective
    const cut = at > limit / 2 ? at + 1 : prefix.lastIndexOf(' ')
    if (cut < 1) break
    yield { ...part, text: text.slice(0, cut).trim(), pause: 40 }
    text = text.slice(cut).trim()
    limit = 88
  }
  yield { ...part, text }
}

async function* localSpeech(
  parts: Iterable<Sentence>,
  o: Options,
  report: (s: string) => void,
  signal: AbortSignal
) {
  const it = parts[Symbol.iterator]()
  const intro = it.next()
  if (intro.done) return
  const body = it.next()
  function* chunks() {
    yield intro.value
    if (!body.done) yield* phrases(body.value, true)
    for (const part of { [Symbol.iterator]: () => it }) yield* phrases(part, false)
  }
  const clips = render(chunks(), localVoices(o), report, signal)
  if (body.done || body.value.text.length <= 32) return yield* clips
  const first = await clips.next()
  if (first.done) return
  const second = await clips.next()
  try {
    yield first.value
    if (!second.done) yield second.value
    yield* clips
  } finally {
    await clips.return()
  }
}

export async function* speech(
  parts: Iterable<Sentence>,
  o: Options,
  report: (s: string) => void,
  warn: (s: string) => void,
  signal: AbortSignal,
  getKey: () => Promise<string | null>,
  fallback = systemSpeech
) {
  if (o.engine === 'mac') return yield* systemSpeech(parts, o, signal)
  if (o.engine !== 'eleven') return yield* localSpeech(parts, o, report, signal)
  // Keep already played sentences out of the fallback, and stop sending
  // text for the rest of the announcement after any failure.
  const it = parts[Symbol.iterator]()
  while (true) {
    const next = it.next()
    if (next.done) return
    try {
      const key = await getKey()
      signal.throwIfAborted()
      yield* cloudSentence(next.value, o, key || '', signal)
    } catch (e) {
      signal.throwIfAborted()
      warn('ElevenLabs · ' + reason(e) + ' Using macOS voices locally.')
      function* remaining() {
        yield next.value
        yield* { [Symbol.iterator]: () => it }
      }
      return yield* fallback(remaining(), o, signal)
    }
  }
}
