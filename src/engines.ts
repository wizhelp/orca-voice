import type { Options } from './protocol'
import type { Sentence } from './text'
import { render } from './piper/index.mjs'
import { systemSpeech } from './system'
import { cloudSentence, reason } from './cloud'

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
  if (o.engine === 'piper') return yield* render(parts, o, report, signal)
  const local = { ...o, en: o.kokoroEn, es: o.kokoroEs === 'piper' ? o.es : o.kokoroEs }
  if (o.engine === 'kokoro') return yield* render(parts, local, report, signal)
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
