import { test, assert, mockHost, mountWorker } from 'orca/testing'
import { announcement, type Sentence } from './text'
import { normalizeSpeech } from './pacing'
import { trimPadding } from './piper/kokoro.mjs'
import { parseVoices, pcm } from './system'
import { defaults } from './protocol'
import { account, cloudSentence } from './cloud'
import { speech, phrases } from './engines'
import * as worker from './worker'

test('speech marks list items as sentences and spaces headings, paragraphs and items', () => {
  const parts = [
    ...announcement(
      'Builder',
      'done',
      '# Results\nAll done. It took 12 ms.\n\n1. Review the API\n- Try 25% more'
    )
  ]
  assert.deepEqual(
    parts.slice(1).map((p) => [p.text, p.pause]),
    [
      ['Results', 400],
      ['All done.', 150],
      ['It took twelve milliseconds.', 400],
      ['Review the A P I.', 250],
      ['Try twenty five percent more.', 250]
    ]
  )
  assert.deepEqual(
    [...announcement('Builder', 'done', 'It took 25 ms. Ready.')].slice(1).map((p) => p.text),
    ['It took twenty five milliseconds.', 'Ready.']
  )
  assert.equal(
    normalizeSpeech('CPU & GPU: 1.5 GB + 2 GB', 'en'),
    'C P U and G P U: one point five gigabytes plus two gigabytes'
  )
  assert.equal(
    normalizeSpeech('Aprox. 1 h y 15 min, 2,5%', 'es'),
    'aproximadamente una hora y quince minutos, dos coma cinco por ciento'
  )
  assert.equal(
    normalizeSpeech('1,024 MB in 100 ms', 'en'),
    'one thousand twenty four megabytes in one hundred milliseconds'
  )
  assert.equal([...announcement('Builder', 'done', 'The key is 123456.')].length, 1)
})

test('a long local opening breaks at a clause without losing text or adding a sentence pause', () => {
  const opening = 'The first group has passed, and the second group is now ready for another review.'
  const pieces = [...phrases({ text: opening, language: 'en', pause: 400 }, true)]
  assert.equal(pieces.length, 2)
  assert.equal(pieces[0].text, 'The first group has passed,')
  assert.deepEqual(
    pieces.map((p) => p.pause),
    [40, 400]
  )
  assert.equal(pieces.map((p) => p.text).join(' '), opening)
  assert.equal([...phrases({ text: opening, language: 'en' }, false)].length, 1)
})

test('Kokoro keeps quiet margins and internal pauses', () => {
  const a = new Float32Array(24000)
  a[8000] = 0.5
  a[16000] = -0.5
  const result = trimPadding(a)
  assert.equal(result.length, 8001 + 2880)
  assert.equal(result[1440], 0.5)
  assert.equal(result[9440], -0.5)
})
test('system voices keep installed variants and exclude unsupported languages and Siri', () => {
  assert.deepEqual(
    parseVoices(
      'Studio (Enhanced)  en_US # hello\nSiri en_US # hi\nVoice es_ES # hola\nAlt fr_FR # bonjour'
    ),
    {
      en: [{ id: 'Studio (Enhanced)', name: 'US · Studio (Enhanced)' }],
      es: [{ id: 'Voice', name: 'ES · Voice' }]
    }
  )
  assert.throws(() => pcm(Buffer.alloc(1)))
})

const options = { ...defaults, engine: 'eleven' as const, elevenEn: 'voice-en', elevenEs: 'voice-es' }
const part: Sentence = { text: 'Hola.', language: 'es', pause: 350 }
const signal = new AbortController().signal
const fake = 'test-only-placeholder'
async function mocked(fetcher: typeof fetch, body: () => Promise<void>) {
  const original = globalThis.fetch
  try {
    globalThis.fetch = fetcher
    await body()
  } finally {
    globalThis.fetch = original
  }
}
test('local defaults do not require a key and a cloud selection without a key is refused', async () => {
  const live = await mountWorker(worker, { host: mockHost() })
  try {
    const state = await live.request('voice.state')
    assert.deepEqual(state, JSON.parse(JSON.stringify(state)))
    assert.equal(state.options.engine, 'kokoro')
    assert.equal(state.options.kokoroEs, 'piper')
    assert.equal(state.options.speed, 95)
    assert.equal(state.options.pauses, 'natural')
    const update = await live.request('voice.action', { type: 'update', values: { pauses: 'short' } })
    assert.equal(update.options.pauses, 'short')
    assert.deepEqual(await live.request('voice.account'), { connected: false, voices: [] })
    await assert.rejects(live.request('voice.action', { type: 'update', values: options }))
    assert.equal((await live.request('voice.state')).options.engine, 'kokoro')
  } finally {
    await live.deactivate()
  }
})

test('voice discovery paginates without leaking the secret or fetching subscription information', async () => {
  const urls: string[] = []
  await mocked(
    async (url, init) => {
      urls.push(String(url))
      assert.equal(new Headers(init?.headers).get('xi-api-key'), fake)
      assert.equal(init?.redirect, 'error')
      return Response.json({
        voices: [
          { name: 'Voice', voice_id: 'v' + urls.length },
          { name: 'invalid', voice_id: '../' }
        ],
        has_more: urls.length === 1,
        next_page_token: 'a b'
      })
    },
    async () => {
      const live = await mountWorker(worker, { host: mockHost({ secrets: { elevenlabs: fake } }) })
      try {
        const result = await live.request('voice.account')
        assert.deepEqual(
          result.voices.map((v) => v.id),
          ['v1', 'v2']
        )
        const updated = await live.request('voice.action', { type: 'update', values: options })
        assert.equal(updated.options.engine, 'eleven')
        assert(!JSON.stringify([updated, result]).includes(fake))
        assert.deepEqual(urls, [
          'https://api.elevenlabs.io/v2/voices?page_size=100',
          'https://api.elevenlabs.io/v2/voices?page_size=100&next_page_token=a%20b'
        ])
      } finally {
        await live.deactivate()
      }
    }
  )
})

test('ElevenLabs yields PCM before EOF, keeps every sample and pauses once', async () => {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c
      c.enqueue(new Uint8Array(48001))
    }
  })
  await mocked(
    async (url, init) => {
      assert.equal(
        String(url),
        'https://api.elevenlabs.io/v1/text-to-speech/voice-es/stream?output_format=pcm_24000'
      )
      assert.equal(init?.redirect, 'error')
      assert.deepEqual(JSON.parse(String(init?.body)), {
        model_id: 'eleven_flash_v2_5',
        language_code: 'es',
        text: 'Hola.',
        voice_settings: { speed: 0.95 }
      })
      return new Response(stream)
    },
    async () => {
      const audio = cloudSentence(part, options, fake, signal)
      const first = await audio.next()
      assert(!first.done)
      assert.equal(first.value.pause, 0)
      controller.enqueue(new Uint8Array(999))
      controller.close()
      const last = await audio.next()
      assert(!last.done)
      assert.equal(first.value.audio.samples.length + last.value.audio.samples.length, 24500)
      assert.equal(last.value.pause, 350)
      assert.equal((await audio.next()).done, true)
    }
  )
})

test('errors are redacted and the rest of the reply stays local after failure', async () => {
  let requests = 0
  await mocked(
    async () => {
      requests++
      return requests === 1 ? new Response(new Uint8Array(16)) : new Response(fake, { status: 429 })
    },
    async () => {
      const parts = [part, { ...part, text: 'Dos.' }, { ...part, text: 'Tres.' }]
      let warning = ''
      const remaining: string[] = []
      async function* fallback(rows: Iterable<Sentence>) {
        for (const row of rows) {
          remaining.push(row.text)
          yield { ...row, audio: pcm(Buffer.alloc(2)) }
        }
      }
      const result = []
      for await (const row of speech(
        parts,
        options,
        () => {},
        (s) => (warning = s),
        signal,
        async () => fake,
        fallback
      ))
        result.push(row.text)
      assert.equal(requests, 2)
      assert.deepEqual(remaining, ['Dos.', 'Tres.'])
      assert.deepEqual(result, ['Hola.', ...remaining])
      assert.match(warning, /limit/)
      assert(!warning.includes(fake))
    }
  )
})
test('cancellation never starts a fallback or another request', async () => {
  const controller = new AbortController()
  controller.abort()
  let warned = false
  const output = speech(
    [part],
    options,
    () => {},
    () => (warned = true),
    controller.signal,
    async () => fake
  )
  await assert.rejects(output.next())
  assert(!warned)
})
