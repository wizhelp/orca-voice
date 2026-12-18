import type { Account, Options } from './protocol'
import type { Sentence } from './text'
import { pcm } from './system'

const origin = 'https://api.elevenlabs.io'
export const validVoice = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id)
async function request(key: string, path: string, signal: AbortSignal, body?: object) {
  const response = await fetch(origin + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(20000)])
  })
  if (!response.ok) {
    await response.body?.cancel().catch(() => {})
    throw new CloudError(response.status)
  }
  return response
}
class CloudError extends Error {
  constructor(status: number) {
    super(
      status === 401 || status === 403
        ? 'Check key and permissions.'
        : status === 429
          ? 'Rate or credit limit reached.'
          : 'Request failed (' + status + ').'
    )
  }
}
export const reason = (e: unknown) => (e instanceof CloudError ? e.message : 'Service unavailable.')
export async function account(key: string | null): Promise<Account> {
  const data: Account = { connected: !!key, voices: [] }
  if (!key) return data
  const signal = AbortSignal.timeout(20000)
  try {
    let path = '/v2/voices?page_size=100'
    while (true) {
      const page = await (await request(key, path, signal)).json()
      for (const v of page.voices)
        if (validVoice(v.voice_id) && typeof v.name === 'string')
          data.voices.push({ id: v.voice_id, name: v.name })
      if (!page.has_more || !page.next_page_token) break
      signal.throwIfAborted()
      path = '/v2/voices?page_size=100&next_page_token=' + encodeURIComponent(page.next_page_token)
    }
    if (!data.voices.length) data.error = 'No voices available.'
  } catch (e) {
    data.error = reason(e)
    return data
  }
  return data
}

// Start playback as soon as the first second arrives, then collect the
// remaining PCM for this sentence while that first segment plays.
export async function* cloudSentence(part: Sentence, o: Options, key: string, signal: AbortSignal) {
  const voice = part.language === 'en' ? o.elevenEn : o.elevenEs
  if (!validVoice(voice) || !key) throw new CloudError(401)
  const r = await request(
    key,
    '/v1/text-to-speech/' + voice + '/stream?output_format=pcm_24000',
    signal,
    {
      text: part.text,
      model_id: 'eleven_flash_v2_5',
      language_code: part.language,
      voice_settings: { speed: Math.min(1.2, Math.max(0.7, o.speed / 100)) }
    }
  )
  if (!r.body) throw Error('No audio')
  const reader = r.body.getReader()
  let total = 0,
    started = false
  let buffers: Buffer[] = []
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > 48000 * 90) throw Error('Audio too large')
      buffers.push(Buffer.from(value))
      if (!started && total >= 48000) {
        const bytes = Buffer.concat(buffers)
        // Choose the quietest 10 ms window near the one-second mark.
        // A single zero crossing can land in the middle of a loud vowel.
        let end = 0,
          low = Infinity
        for (let i = 33600; i + 480 <= 48000; i += 480) {
          let level = 0
          for (let j = i; j < i + 480; j += 2) level += Math.abs(bytes.readInt16LE(j))
          if (level <= low) {
            low = level
            end = i + 240
          }
        }
        buffers = [bytes.subarray(end)]
        started = true
        yield { text: part.text, audio: pcm(bytes.subarray(0, end)), pause: 0 }
      }
    }
    const tail = Buffer.concat(buffers)
    if (tail.length) yield { ...part, audio: pcm(tail) }
    else if (!started) throw Error('Empty response')
  } finally {
    await reader.cancel().catch(() => {})
  }
}
