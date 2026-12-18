import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Choice, Options } from './protocol'
import type { Sentence } from './text'
const exec = promisify(execFile)

export function parseVoices(list: string) {
  const result: { en: Choice[]; es: Choice[] } = { en: [], es: [] }
  for (const row of list.split('\n')) {
    const match = /^(.+?)\s+(en|es)_([A-Z]+)\s+#/.exec(row)
    if (!match || /\bsiri\b/i.test(match[1])) continue
    const [, id, lang, region] = match
    result[lang as 'en' | 'es'].push({ id, name: region + ' · ' + id })
  }
  return result
}
let available: ReturnType<typeof parseVoices> | undefined
export async function installed() {
  if (process.platform !== 'darwin') return parseVoices('')
  return (available = parseVoices((await exec('/usr/bin/say', ['-v', '?'], { timeout: 5000 })).stdout))
}
export function pcm(bytes: Buffer) {
  if (!bytes.length || bytes.length % 2) throw Error('Invalid audio')
  const samples = new Float32Array(bytes.length / 2)
  for (let i = 0; i < samples.length; i++) samples[i] = bytes.readInt16LE(i * 2) / 32768
  return { samples, sampleRate: 24000 }
}
export async function* systemSpeech(parts: Iterable<Sentence>, options: Options, signal: AbortSignal) {
  const choices = available ?? (await installed())
  const folder = await mkdtemp(join(tmpdir(), 'voice-'))
  const controller = new AbortController()
  const combined = AbortSignal.any([signal, controller.signal])
  async function generate(part: Sentence, index: number) {
    combined.throwIfAborted()
    const path = join(folder, String(index % 2) + '.wav')
    const en = part.language === 'en'
    const list = choices[part.language]
    const id =
      list.find((v) => v.id === (en ? options.macEn : options.macEs))?.id ||
      list.find((v) => v.id === (en ? 'Samantha' : 'Mónica'))?.id ||
      list[0]?.id
    if (!id) throw Error('No system voice')
    const job = exec(
      '/usr/bin/say',
      [
        '-v',
        id,
        '-r',
        String(Math.round(1.75 * options.speed)),
        '-o',
        path,
        '--file-format=WAVE',
        '--data-format=LEI16@24000'
      ],
      { signal: combined, timeout: 30000 }
    )
    job.child.stdin?.on('error', () => {}).end(part.text)
    await job
    const wav = await readFile(path)
    let offset = 12
    while (offset + 8 <= wav.length) {
      const size = wav.readUInt32LE(offset + 4)
      if (wav.toString('ascii', offset, offset + 4) === 'data') {
        return { ...part, audio: pcm(wav.subarray(offset + 8, offset + 8 + size)) }
      }
      offset += 8 + size + (size % 2)
    }
    throw Error('Invalid system audio')
  }
  // say startup can take longer than a short sentence at high speed.
  // Run at most two conversions, always yielding in source order.
  const queue: Promise<Awaited<ReturnType<typeof generate>>>[] = []
  let index = 0
  try {
    for (const part of parts) {
      const job = generate(part, index++)
      job.catch(() => {})
      queue.push(job)
      if (queue.length === 2) yield await queue.shift()!
    }
    if (queue.length) yield await queue.shift()!
  } finally {
    controller.abort()
    await Promise.allSettled(queue)
    await rm(folder, { recursive: true, force: true })
  }
}
