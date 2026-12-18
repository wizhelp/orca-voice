import { test, assert } from 'orca/testing'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { defaults } from './protocol'
import { announcement } from './text'
import { frames, gain, pauseMs, pump } from './playback'

const settings = { ...defaults, speed: 100, volume: 100 }

test('a soft wrap keeps the same phrase and structural breaks replace sentence pauses', () => {
  const parts = [
    ...announcement(
      'Builder',
      'done',
      'This is a soft\nwrap.\nNext.\n- One\n- Two.\n\n# Notes\nFirst line  \nLast line.'
    )
  ]
  assert.deepEqual(
    parts.slice(1).map(({ text, pause }) => [text, pause]),
    [
      ['This is a soft wrap.', 150],
      ['Next.', 250],
      ['One.', 250],
      ['Two.', 400],
      ['Notes', 400],
      ['First line', 250],
      ['Last line.', 150]
    ]
  )
  assert.equal(pauseMs(150, settings), 150)
  assert.equal(pauseMs(150, { ...settings, speed: 150 }), 100)
  assert.equal(pauseMs(250, { ...settings, speed: 150 }), 167)
  assert.equal(pauseMs(400, { ...settings, speed: 150 }), 267)
  assert.equal(pauseMs(150, { ...settings, pauses: 'short' }), 90)
  assert.equal(pauseMs(150, { ...settings, pauses: 'long' }), 240)
  assert.equal(pauseMs(0, settings), 0)
})

const audio = { samples: new Float32Array(4800).fill(0.5, 1200, 3600), sampleRate: 24000 }
async function* clips() {
  for (const text of ['one', 'two', 'three', 'four']) yield { audio, text, pause: 150 }
}

test('device timing counts existing edge silence once and preserves streamed seams', async () => {
  async function* source() {
    yield { audio, text: 'first', pause: 150 }
    yield { audio, text: '', pause: 0 }
    yield { audio, text: 'second', pause: 250 }
    yield { audio: { sampleRate: 22050, samples: new Float32Array(2205).fill(0.5) }, text: 'last' }
  }
  const output = []
  for await (const part of frames(source(), settings)) output.push(part)
  assert.deepEqual(
    output.map((p) => p.wait / 24),
    [45, 130, 0, 240]
  )
  assert.deepEqual(
    output.map((p) => p.pcm.length),
    [2880, 3840, 3840, 2400]
  )
  assert.equal(output[3].pcm[2399], 0.5)
})

function device() {
  const stdin = new PassThrough()
  const stdout = new PassThrough()
  const child = Object.assign(new EventEmitter(), {
    stdin,
    stdout,
    kill: () => child.emit('close', null)
  })
  let level = -1
  let sent = 0
  stdin.on('data', (data) => {
    if (data.length !== 16) return
    if (parseInt(data.toString('ascii', 0, 8), 16)) sent++
    else level = parseInt(data.toString('ascii', 8), 16) / 1e6
  })
  stdin.on('end', () => child.emit('close', 0))
  return {
    child: child as unknown as Parameters<typeof pump>[0],
    sent: () => sent,
    gain: () => level,
    progress: (percent: number) => stdout.write(Buffer.of(2 + percent)),
    ack: () => stdout.write(Buffer.of(1))
  }
}
const tick = () => new Promise((resolve) => setImmediate(resolve))
test('one player queues ahead, applies backpressure and reports only rendered segments', async () => {
  const { child, sent, ack } = device()
  const played: string[] = []
  const running = pump(child, clips(), settings, new AbortController().signal, (t) => played.push(t))
  await tick()
  assert.equal(sent(), 3)
  assert.equal(played.length, 0)
  ack()
  await tick()
  assert.equal(sent(), 4)
  assert.deepEqual(played, ['one'])
  ack()
  ack()
  ack()
  await running
  assert.deepEqual(played, ['one', 'two', 'three', 'four'])
})
test('skip while backpressured stops production and discards buffered notifications', async () => {
  const { child, sent, ack } = device()
  const controller = new AbortController()
  let played = 0
  const running = pump(child, clips(), settings, controller.signal, () => played++)
  await tick()
  controller.abort()
  child.kill()
  ack()
  await assert.rejects(running)
  assert.equal(sent(), 3)
  assert.equal(played, 0)
})

test('the perceptual fader has true silence, extra resolution near zero and unity at full volume', () => {
  assert.equal(gain(0), 0)
  assert.equal(gain(50), 0.25)
  assert.equal(gain(100), 1)
  for (let i = 1; i <= 100; i++) assert(gain(i) > gain(i - 1))
})

test('volume changes reach a full queue and progress belongs to the audible clip', async () => {
  const player = device()
  const live = { ...settings }
  const seen: [string, number][] = []
  const running = pump(
    player.child,
    clips(),
    live,
    new AbortController().signal,
    () => {},
    (text, fraction) => seen.push([text, fraction])
  )
  await tick()
  assert.equal(player.gain(), 1)
  live.volume = 50
  player.progress(25)
  await new Promise((resolve) => setTimeout(resolve, 65))
  assert.equal(player.gain(), 0.25)
  assert.equal(player.sent(), 3)
  player.ack()
  await tick()
  player.progress(50)
  player.ack()
  player.ack()
  player.ack()
  await running
  assert.deepEqual(seen, [
    ['one', 0.25],
    ['two', 0.5]
  ])
})

test('streamed audio continues the same sentence instead of restarting the caret', async () => {
  const player = device()
  const positions: number[] = []
  async function* split() {
    yield { audio, text: 'Streamed sentence.', pause: 0 }
    yield { audio, text: 'Streamed sentence.', pause: 150 }
  }
  const running = pump(
    player.child,
    split(),
    settings,
    new AbortController().signal,
    () => {},
    (_, fraction) => positions.push(fraction)
  )
  await tick()
  player.progress(95)
  player.ack()
  player.progress(0)
  player.progress(75)
  player.ack()
  await running
  assert(positions[0] > 0 && positions[0] < positions[1] && positions[1] < positions[2])
})
