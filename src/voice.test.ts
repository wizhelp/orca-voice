import { Snapshot, targets, answerText, type Notice, type Read } from './bots'
import { voices } from './piper/assets.mjs'
import { assert, test, mockHost, mountWorker } from 'orca/testing'
import { announcement, cleanup, language, sentences } from './text'
import { inUse } from './mac'
import type { OrcaWorkerApi } from 'orca/worker'
import { Queue, lifetime } from './queue'
import * as worker from './worker'

test('reads the entire answer including headings, ordered lists, tables and the last paragraph', () => {
  const text = [
    '# Results',
    '**First.** Second. Third.',
    '1. Point one',
    '- Point two',
    '| Item | Result |',
    '| --- | --- |',
    '| Panel | Passed |',
    'Everything is ready.'
  ].join('\n')
  assert.deepEqual(
    [...announcement('Builder', 'done', text)].map((x) => x.text),
    [
      'Builder replied.',
      'Results',
      'First.',
      'Second.',
      'Third.',
      'Point one.',
      'Point two.',
      'Item, Result',
      'Panel, Passed',
      'Everything is ready.'
    ]
  )
  const long = 'one '.repeat(400) + 'last.'
  const chunks = [...sentences([long])]
  assert(chunks.every((x) => x.text.length <= 210))
  assert.equal(chunks.map((x) => x.text).join(' '), long)
})

test('drops markdown, fenced and inline code, shell lines, URLs, paths and hashes', () => {
  const tick = String.fromCharCode(96)
  const text = [
    '# Status',
    'See [the docs](https://example.invalid/ref).',
    tick.repeat(3) + 'js',
    'doStuff()',
    tick.repeat(3),
    'npm test',
    'Fixed ' + tick + 'source' + tick + ' today.',
    'Updated /tmp/example and abcdef12 yesterday.',
    'https://example.invalid',
    'Done.'
  ].join('\n')
  assert.deepEqual(cleanup(text), [
    'Status',
    'See the docs.',
    'Fixed today.',
    'Updated and yesterday.',
    'Done.'
  ])
})
test('suppresses sensitive lines, detached values and key blocks', () => {
  assert.deepEqual(
    cleanup(
      'Password:\nexample\nAPI_KEY = placeholder\nBearer placeholder\n-----BEGIN PRIVATE KEY-----\nexample\n-----END PRIVATE KEY-----\nReady.'
    ),
    ['Ready.']
  )
})
test('English and Spanish detection switches within a reply', () => {
  assert.equal(language('¿Quieres que continúe?'), 'es')
  assert.equal(language('Las pruebas han terminado.'), 'es')
  assert.equal(language('The checks passed.'), 'en')
  assert.deepEqual(
    [...sentences(['Hola. The review is done.'])].map((s) => s.language),
    ['es', 'en']
  )
})
test('questions and Needs you stay short', () => {
  assert.equal([...announcement('Builder', 'item', '')][0].text, 'Builder has an item that needs you.')
  assert.equal(
    [...announcement('Builder', 'waiting', 'Can I continue?')][0].text,
    'Builder asks, Can I continue?'
  )
  assert.equal(
    [...announcement('Worker', 'blocked', '')][0].text,
    'Worker is blocked and needs your help.'
  )
})
test('idle, unknown, locked and another console user all fail closed', () => {
  const root =
    '"IOConsoleLocked" = No\n"IOConsoleUsers" = ({"kCGSSessionOnConsoleKey"=Yes,"kCGSessionLoginDoneKey"=Yes,"kCGSSessionUserIDKey"=42})'
  const hid = '"HIDIdleTime" = 3000000000'
  assert(inUse(root, hid, 42, 4))
  assert(!inUse(root, hid, 42, 3))
  assert(!inUse(root.replace('No', 'Yes'), hid, 42, 5))
  assert(!inUse(root, hid, 12, 5))
  assert(!inUse(root, '', 42, 5))
  assert(!inUse('', hid, 42, 5))
})
test('queue serializes jobs, coalesces pending duplicates and skips stale alerts', async () => {
  let now = 1
  const order: string[] = []
  const q = new Queue(
    () => order.push('error'),
    () => now
  )
  q.add({
    key: 'active',
    at: 1,
    run: (signal) =>
      new Promise<void>((resolve) => {
        order.push('start')
        signal.addEventListener('abort', () => {
          order.push('stop')
          resolve()
        })
      })
  })
  const add = (key: string, name: string) =>
    q.add({
      key,
      at: now,
      async run() {
        order.push(name)
      }
    })
  add('old', 'stale')
  now += lifetime + 1
  add('b', 'first')
  add('b', 'second')
  add('c', 'last')
  assert.deepEqual(order, ['start'])
  q.skip()
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.deepEqual(order, ['start', 'stop', 'second', 'last'])
})

test('turning a bot off drops its pending alerts and stops its current one', async () => {
  const order: string[] = []
  const q = new Queue(() => order.push('error'))
  const job = (key: string, wait = false) => ({
    key,
    at: Date.now(),
    run: (signal: AbortSignal) =>
      new Promise<void>((resolve) => {
        order.push(key)
        if (!wait) return resolve()
        signal.addEventListener('abort', () => {
          order.push('stop ' + key)
          resolve()
        })
      })
  })
  q.add(job('bot-a:chat-1', true))
  q.add(job('bot-a:chat-2'))
  q.add(job('bot-b:chat-3'))
  q.cancel('bot-a:')
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.deepEqual(order, ['bot-a:chat-1', 'stop bot-a:chat-1', 'bot-b:chat-3'])
})

test('each available model and configuration has its own pinned hash', () => {
  for (const { model, config } of Object.values(voices)) {
    assert.equal(String(model[1]).length, 64)
    assert.equal(String(config[1]).length, 64)
    assert(Number(model[0]) > 1_000_000)
  }
})

const id = '00000000-0000-0000-0000-000000000001'
const session = '00000000-0000-0000-0000-000000000002'
const bot = { id, name: 'Builder', paired: false }
const chat = {
  id: session,
  closed: false,
  lastAsked: 'Review this',
  lastSaid: 'Ready',
  lastActivityAt: Date.now()
}
const answer = {
  kind: 'chat',
  orcaSessionId: session,
  state: 'done',
  entries: [
    { kind: 'message', role: 'user', text: 'Review this' },
    { kind: 'tool', text: 'Output' },
    { kind: 'message', role: 'assistant', text: 'Ready. ' + 'All points. '.repeat(60) }
  ]
}

test('bot identities must be unique and addressable', () => {
  const row = { ...bot, chats: { home: true } }
  assert.deepEqual(targets([row]), [{ ...bot, environment: 'local' }])
  assert.deepEqual(targets([row, row]), [])
  assert.deepEqual(targets([{ ...row, client: true }]), [])
  assert.equal(targets([{ ...row, server: { on: 'paired' } }])[0].paired, true)
})

test('only matching completed bot replies with a preceding user turn qualify', () => {
  assert.equal(answerText(chat, answer), answer.entries[2].text)
  assert.equal(answerText(chat, { ...answer, kind: 'terminal' }), '')
  assert.equal(answerText(chat, { ...answer, orcaSessionId: id }), '')
  assert.equal(answerText(chat, { ...answer, state: 'working' }), '')
  assert.equal(answerText({ ...chat, lastAsked: 'Different request' }, answer), '')
  assert.equal(answerText(chat, { ...answer, entries: answer.entries.slice(1) }), '')
  assert.equal(answerText(chat, { ...answer, entries: [...answer.entries, answer.entries[0]] }), '')
})

test('per-bot monitor ignores history, closed chats and unrelated items, reads each fresh reply once', async () => {
  const notices: Notice[] = []
  const observed = { ...chat, lastSaid: 'Old' }
  const items: any[] = []
  let reads = 0
  const call: Read = async (_environment, command, method, ...args) => {
    if (method === 'item') {
      assert(args.includes('needs-you'))
      return { botId: id, items }
    }
    if (method === 'chats')
      return { bot: bot.name, chats: [observed, { ...observed, id, closed: true }] }
    assert.equal(command, 'agent')
    assert.equal(method, 'read')
    assert.equal(args[0], 'orca_session_id:' + session)
    reads++
    return answer
  }
  const monitor = new Snapshot(bot, call, (n) => notices.push(n))
  await monitor.poll('local')
  assert.equal(notices.length, 0)
  observed.lastSaid = 'Ready'
  observed.lastActivityAt = Date.now()
  items.push(
    { uid: 'new', owner: { botId: id }, updatedAt: Date.now() },
    { uid: 'other', owner: { botId: session }, updatedAt: Date.now() }
  )
  await monitor.poll('local')
  await monitor.poll('local')
  assert.equal(reads, 1)
  assert.deepEqual(
    notices.map((n) => n.kind),
    ['item', 'done']
  )
  assert.equal(notices[1].text, answer.entries[2].text)
})

test('off by default, per-bot selection and global mute persist without any agent or terminal grant', async () => {
  const call: Read = async (_environment, command, method) => {
    assert.equal(command, 'bot')
    if (method === 'list') return { bots: [{ ...bot, chats: { home: true } }] }
    if (method === 'item') return { botId: id, items: [] }
    return { bot: bot.name, chats: [] }
  }
  const host = mockHost({ storage: { options: { es: 'es_retired' } } })
  const main = {
    default: (orca: OrcaWorkerApi) =>
      worker.start(
        orca,
        {
          present: async () => false,
          play: async () => {
            throw Error('unexpected audio')
          }
        },
        call
      ),
    deactivate: worker.deactivate
  }
  const live = await mountWorker(main, { host })
  assert.deepEqual((await live.request('voice.state')).options.bots, [])
  assert.equal((await live.request('voice.state')).options.es, 'es_ES-davefx-medium')
  assert.equal(Object.keys(voices).filter((v) => v.startsWith('es_')).length, 2)
  assert.deepEqual(await live.request('voice.bots'), [bot])
  const toggle = { type: 'toggle' as const, id }
  assert.deepEqual((await live.request('voice.action', toggle)).options.bots, [bot])
  await live.command('voice.mute')
  assert.equal((await live.request('voice.state')).options.muted, true)
  assert.deepEqual((await live.request('voice.action', toggle)).options.bots, [])
  assert.deepEqual(live.refusals, [])
  await live.deactivate()
})

test('activity without changed previews retries unknown and waiting turns, then speaks the final answer once', async () => {
  const notices: Notice[] = []
  const observed = { ...chat, lastSaid: 'An older reply', lastActivityAt: Date.now() - 100 }
  let state: string | undefined
  const poll = new Snapshot(
    bot,
    async (_, command, method) => {
      if (method === 'item') return { botId: id, items: [] }
      if (method === 'chats') return { bot: bot.name, chats: [observed] }
      if (method === 'show')
        return { places: [{ kind: 'chat', orcaSessionId: session, state: 'waiting' }] }
      return { ...answer, state }
    },
    (n) => notices.push(n)
  )
  await poll.poll('local')
  observed.lastActivityAt = Date.now()
  await poll.poll('local')
  state = 'working'
  await poll.poll('local')
  await poll.poll('local')
  state = 'done'
  await poll.poll('local')
  observed.lastActivityAt++
  observed.lastSaid = 'Ready'
  await poll.poll('local')
  assert.deepEqual(
    notices.map((n) => n.kind),
    ['waiting', 'done']
  )
  assert.equal(notices[1].text, answer.entries[2].text)
})

test('mail requires opt-in and never speaks prompts, tool output or NO_REPLY', () => {
  const prompt = '──── From: Sample'
  const data = {
    ...answer,
    entries: [{ kind: 'message', role: 'user', text: prompt }, answer.entries[1], answer.entries[2]]
  }
  const row = { ...chat, lastAsked: prompt, lastSaid: undefined }
  assert.equal(answerText(row, data), '')
  assert.equal(answerText(row, data, true), answer.entries[2].text)
  const silent = {
    ...data,
    entries: [...data.entries, { kind: 'message', role: 'assistant', text: 'NO_REPLY' }]
  }
  assert.equal(answerText(row, silent, true), '')
  assert.deepEqual(
    cleanup('First.\n\x60source()\x60 and /tmp/example and https://example.invalid\nLast.'),
    ['First.', 'Last.']
  )
})

// Synthetic addresses only. The address itself must never reach an engine.
const address = ['sample+reports', 'example.invalid'].join('@')
const paragraph = 'The review is complete. I notified ' + address + '. All checks passed.'

test('redacts addresses without losing prose and keeps credential lines private', () => {
  assert.deepEqual(cleanup(paragraph), ['The review is complete. I notified. All checks passed.'])
  assert.deepEqual(cleanup('Listo. <' + address + '> Todo va bien.'), ['Listo. Todo va bien.'])
  assert.deepEqual(cleanup(address), [])
  assert.deepEqual(cleanup(address + ':\nprivate value\nDone.'), ['Done.'])
  assert.deepEqual(cleanup('Password for ' + address + ':\nprivate value\nDone.'), ['Done.'])
  assert.deepEqual(cleanup('Keep this p@ssphrase private.'), [])
  assert.deepEqual(cleanup('Token: something ' + address), [])
})

const pairedBot = { ...bot, paired: true }
const pairedRow = { ...pairedBot, server: { on: 'paired' } }
function pairedHistory(history: () => unknown, done = true) {
  const calls: string[] = []
  const notices: Notice[] = []
  const issues: string[] = []
  const current = { ...chat, lastSaid: 'Earlier reply' }
  const read: Read = async (env, command, method, ...args) => {
    calls.push(env + ' ' + command + ' ' + method)
    if (method === 'list') return { bots: [pairedRow] }
    if (method === 'item') return { botId: id, items: [] }
    if (method === 'chats') return { bot: bot.name, chats: [current] }
    assert.equal(args[0], 'orca_session_id:' + session)
    if (method === 'show')
      return { places: [{ kind: 'chat', orcaSessionId: session, state: done ? 'done' : 'working' }] }
    return history()
  }
  const monitor = new Snapshot(
    pairedBot,
    read,
    (n) => notices.push(n),
    (issue) => issues.push(issue)
  )
  const poll = () => monitor.poll(pairedRow.server.on)
  function change(preview = 'New preview') {
    current.lastActivityAt = Date.now() + 1
    current.lastSaid = preview
  }
  return { calls, read, notices, issues, poll, change }
}

test('paired history retries a delayed final message and speaks the full reply once', async () => {
  let attempt = 0
  const fixture = pairedHistory(() => {
    if (++attempt === 1) throw Error('temporary')
    if (attempt === 2) return { ...answer, entries: [] }
    return { ...answer, entries: [answer.entries[0], { ...answer.entries[2], text: paragraph }] }
  })
  await fixture.poll()
  fixture.change('The review')
  for (let i = 0; i < 4; i++) await fixture.poll()
  assert.equal(fixture.notices.length, 1)
  assert.deepEqual(fixture.issues, [])
  const n = fixture.notices[0]
  assert.equal(n.text, paragraph)
  assert.deepEqual(
    [...announcement(n.bot.name, n.kind, n.text)].map((p) => p.text),
    ['Builder replied.', 'The review is complete.', 'I notified.', 'All checks passed.']
  )
})

test('paired fallback requires a fresh preview and confirmed completion and never reads the preview', async () => {
  for (const failure of ['failed', 'incomplete']) {
    const f = pairedHistory(() => {
      if (failure === 'failed') throw Error('private failure details')
      return { ...answer, entries: [] }
    })
    await f.poll()
    f.change()
    for (let i = 0; i < 5; i++) await f.poll()
    assert.deepEqual(
      f.notices.map((n) => [n.text, n.fallback]),
      [['', failure]]
    )
    assert(f.calls.every((c) => c.startsWith('paired ')))
  }
  for (const [fresh, done] of [
    [false, true],
    [true, false]
  ]) {
    const f = pairedHistory(() => {
      throw Error('private failure details')
    }, done)
    await f.poll()
    f.change(fresh ? 'Fresh' : 'Earlier reply')
    for (let i = 0; i < 4; i++) await f.poll()
    assert.deepEqual(f.notices, [])
    assert.deepEqual(f.issues, ['failed'])
  }
})

test('paired mismatches, automation and NO_REPLY never trigger a short alert', async () => {
  for (const result of [
    { ...answer, orcaSessionId: id },
    { ...answer, entries: [{ ...answer.entries[0], text: 'Wrong turn' }, answer.entries[2]] },
    { ...answer, entries: [{ ...answer.entries[0], text: '[automation] Run' }, answer.entries[2]] },
    { ...answer, entries: [answer.entries[0], { ...answer.entries[2], text: 'NO_REPLY' }] }
  ]) {
    const f = pairedHistory(() => result)
    await f.poll()
    f.change()
    for (let i = 0; i < 4; i++) await f.poll()
    assert.deepEqual(f.notices, [])
  }
})

test('worker routes the paired bot through its environment and explains short alerts without leaking text', async () => {
  const text = 'Password: hidden'
  const f = pairedHistory(() => ({
    ...answer,
    entries: [answer.entries[0], { ...answer.entries[2], text }]
  }))
  const spoken: string[] = []
  const host = mockHost({ storage: { options: { bots: [pairedBot], readReplies: true } } })
  const live = await mountWorker(
    {
      default: (orca: OrcaWorkerApi) =>
        worker.start(
          orca,
          {
            present: async () => true,
            play: async (source) => {
              for await (const _ of source) {
              }
            }
          },
          f.read,
          async function* (parts) {
            for (const p of parts) spoken.push(p.text)
          }
        ),
      deactivate: worker.deactivate
    },
    { host }
  )
  try {
    await new Promise((resolve) => setImmediate(resolve))
    f.change()
    // Changing the mail preference starts an immediate poll, without waiting for the timer.
    await live.request('voice.action', { type: 'update', values: { mail: true } })
    await new Promise((resolve) => setImmediate(resolve))
    const result = await live.request('voice.state')
    assert.deepEqual(f.calls, [
      'local bot list',
      'paired bot item',
      'paired bot chats',
      'paired bot item',
      'paired bot chats',
      'paired agent read'
    ])
    assert.deepEqual(spoken, ['Builder replied.'])
    assert.match(result.warning || '', /Short alert only.*filtering/)
    assert(live.logs.includes(result.warning!))
    assert(!JSON.stringify(live.logs).includes(text))
    assert(!JSON.stringify(live.logs).includes(bot.name))
  } finally {
    await live.deactivate()
  }
})

test('a saved bot starts monitoring and playing on activation without a panel request', async () => {
  const f = pairedHistory(() => answer)
  const spoken: string[] = []
  const live = await mountWorker(
    {
      default: (orca: OrcaWorkerApi) =>
        worker.start(
          orca,
          {
            present: async () => true,
            play: async (source, _settings, _signal, done, progress) => {
              for await (const clip of source) {
                progress?.(clip.text, 0.5)
                spoken.push(clip.text)
                done(clip.text)
              }
            }
          },
          f.read,
          async function* (parts) {
            for (const part of parts)
              yield { ...part, audio: { sampleRate: 24000, samples: new Float32Array(2) } }
          }
        ),
      deactivate: worker.deactivate
    },
    { host: mockHost({ storage: { options: { bots: [pairedBot] } } }) }
  )
  try {
    await new Promise((resolve) => setImmediate(resolve))
    assert(f.calls.includes('paired bot chats'))
    assert.deepEqual(spoken, [])
    f.change('Ready')
    await new Promise((resolve) => setTimeout(resolve, 5200))
    assert.deepEqual(spoken.slice(0, 2), ['Builder replied.', 'Ready.'])
    assert(live.logs.some((line) => line.includes('Playback complete')))
  } finally {
    await live.deactivate()
  }
})
