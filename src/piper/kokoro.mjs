import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { kokoroRoot, kokoroModel } from './assets.mjs'
import { assembleSentences, splitClauses } from './phonemize.mjs'

// The ONNX export uses a character vocabulary and a 256-float style
// embedding for each possible phoneme count. Reserve two boundary tokens.
export async function loadKokoro(ort, espeak) {
  const file = (name) => join(kokoroModel(), name)
  const vocab = JSON.parse(await readFile(file('tokenizer.json'), 'utf8')).model.vocab
  const session = await ort.InferenceSession.create(file('model.onnx'), {
    executionProviders: ['cpu'],
    intraOpNumThreads: 3,
    interOpNumThreads: 1
  })
  const styles = new Map()
  return async (id, text, speed) => {
    if (!styles.has(id)) styles.set(id, await readFile(join(kokoroRoot, id, 'style.bin')))
    const voice = { a: 'en-us', b: 'en', e: 'es' }[id[0]]
    const ipa = assembleSentences(
      splitClauses(text).map((c) => ({ ...c, ipa: espeak.ipa(c.text, voice) }))
    ).join(' ')
    // Kokoro has dedicated English diphthong and affricate tokens.
    const phones =
      id[0] === 'e'
        ? ipa
        : ipa
            .replace(/tʃ/g, 'ʧ')
            .replace(/dʒ/g, 'ʤ')
            .replace(/eɪ/g, 'A')
            .replace(/aɪ/g, 'I')
            .replace(/ɔɪ/g, 'Y')
            .replace(/aʊ/g, 'W')
            .replace(/əʊ/g, 'Q')
            .replace(/oʊ/g, 'O')
            .replace(/ɜː/g, 'ɜɹ')
            .replace(/ɚ/g, 'əɹ')
    const ids = Array.from(phones, (c) => vocab[c]).filter((n) => n !== undefined)
    if (!ids.length) return {}
    const audio = []
    while (ids.length) {
      const space = ids.length > 510 ? ids.lastIndexOf(vocab[' '], 509) : -1
      const chunk = ids.splice(0, space > 0 ? space + 1 : 510)
      const offset = (chunk.length - 1) * 1024
      const bytes = styles.get(id).subarray(offset, offset + 1024)
      const input = [0, ...chunk, 0]
      const output = await session.run({
        input_ids: new ort.Tensor('int64', BigInt64Array.from(input, BigInt), [1, input.length]),
        style: new ort.Tensor(
          'float32',
          new Float32Array(bytes.buffer, bytes.byteOffset, 256),
          [1, 256]
        ),
        speed: new ort.Tensor('float32', Float32Array.of(speed), [1])
      })
      audio.push(trimPadding(output[session.outputNames[0]].data))
    }
    const samples = new Float32Array(audio.reduce((n, a) => n + a.length, 0))
    let pos = 0
    for (const a of audio) {
      samples.set(a, pos)
      pos += a.length
    }
    return { samples, sampleRate: 24000 }
  }
}

// Quantized Kokoro can add hundreds of milliseconds of padding on both
// sides of a sentence. Keep 60 ms around speech, including soft consonants.
export function trimPadding(samples) {
  let start = 0,
    end = samples.length
  while (start < end && Math.abs(samples[start]) < 0.003) start++
  while (end > start && Math.abs(samples[end - 1]) < 0.003) end--
  return samples.subarray(Math.max(0, start - 1440), end + 1440)
}
