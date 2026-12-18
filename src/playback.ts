import { spawn, type ChildProcessByStdio } from 'node:child_process'
import type { Readable, Writable } from 'node:stream'
import type { Options } from './protocol'
import type { Audio } from './mac'

export type Clip = { audio: Audio; text: string; pause?: number }
type Timing = Pick<Options, 'speed' | 'pauses' | 'volume'>
export function pauseMs(base: number, options: Timing) {
  const scale = { short: 0.6, natural: 1, long: 1.6 }[options.pauses]
  return Math.round((base * scale * 100) / options.speed)
}

// Keep soft consonants, accounting for the retained margins in the *total*
// gap. A streamed sentence can span two clips. Never trim its interior seam.
export async function* frames(source: AsyncIterable<Clip>, options: Timing) {
  let gap = 55
  let continuation = false
  for await (const {
    audio: { samples, sampleRate },
    text,
    pause
  } of source) {
    const ratio = sampleRate / 24000
    const guard = Math.round(sampleRate * 0.01)
    let first = 0,
      end = samples.length
    if (!continuation) while (first < end && Math.abs(samples[first]) < 0.003) first++
    if (pause !== 0) while (end > first && Math.abs(samples[end - 1]) < 0.003) end--
    const left = Math.max(0, first - guard)
    const right = Math.min(samples.length, end + guard)
    const wait = Math.max(0, Math.round(24 * gap - (first - left) / ratio))
    const pcm = new Float32Array(Math.round((right - left) / ratio))
    // One 24 kHz graph for the whole announcement, including bilingual
    // switches to Piper's 22.05 kHz output.
    for (let i = 0; i < pcm.length; i++) {
      const pos = left + i * ratio
      const j = Math.floor(pos)
      const sample = samples[j] + ((samples[j + 1] ?? samples[j]) - samples[j]) * (pos - j)
      pcm[i] = sample * (options.volume / 100)
    }
    yield { pcm, wait, text }
    continuation = pause === 0
    gap = pauseMs(pause ?? 0, options) - ((right - end) * 1000) / sampleRate
  }
}

// Static JavaScript for Automation. Only framed Float32 audio and numeric
// lengths cross stdin. Schedule against the device clock, not a JS timer.
// Pass a native null completion pointer. JXA otherwise bridges even null
// to a JavaScript block, which cannot run safely on the audio thread.
const player = `
ObjC.import('AVFoundation')
ObjC.bindFunction('objc_msgSend', ['void', ['id', 'SEL', 'id', 'id', 'unsigned long', 'void *']])
const schedule = $.NSSelectorFromString('scheduleBuffer:atTime:options:completionHandler:')
const engine = $.AVAudioEngine.alloc.init
const node = $.AVAudioPlayerNode.alloc.init
const format = $.AVAudioFormat.alloc.initStandardFormatWithSampleRateChannels(24000, 1)
engine.attachNode(node)
engine.connectToFormat(node, engine.mainMixerNode, format)
engine.prepare
if (!engine.startAndReturnError(null)) throw Error('Audio unavailable')
const input = $.NSFileHandle.fileHandleWithStandardInput
const output = $.NSFileHandle.fileHandleWithStandardOutput
const ack = $('1').dataUsingEncoding($.NSUTF8StringEncoding)
const pending = []
let end = 0
function clock() {
  const time = node.lastRenderTime
  return time && time.isSampleTimeValid ? Number(node.playerTimeForNodeTime(time).sampleTime) : 0
}
function complete() {
  const until = pending.shift() + Math.ceil(node.outputPresentationLatency * 24000)
  const deadline = Date.now() + 120000
  while (clock() < until) {
    if (!engine.isRunning || Date.now() > deadline) throw Error('Audio stopped')
    $.NSThread.sleepForTimeInterval(0.01)
  }
  output.writeData(ack)
}
function read(size) {
  const data = $.NSMutableData.dataWithCapacity(size)
  while (data.length < size) {
    const chunk = input.readDataOfLength(size - data.length)
    if (!Number(chunk.length)) break
    data.appendData(chunk)
  }
  return data
}
while (true) {
  const header = read(16)
  if (!Number(header.length)) break
  const fields = ObjC.unwrap($.NSString.alloc.initWithDataEncoding(header, $.NSUTF8StringEncoding))
  const length = parseInt(fields.slice(0, 8), 16)
  const gap = parseInt(fields.slice(8), 16)
  const data = read(length * 4)
  if (Number(data.length) !== length * 4) throw Error('Incomplete audio')
  const buffer = $.AVAudioPCMBuffer.alloc.initWithPCMFormatFrameCapacity(format, length)
  buffer.frameLength = length
  data.getBytesLength(buffer.floatChannelData[0], data.length)
  // A slow producer can miss its deadline. Leave a render quantum to
  // schedule a late buffer instead of clipping the start of the word.
  const start = Math.max(end + gap, end ? clock() + 1024 : 0)
  const at = $.AVAudioTime.timeWithSampleTimeAtRate(start, 24000)
  $.objc_msgSend(node, schedule, buffer, at, 0, null)
  if (!end) node.play
  end = start + length
  pending.push(end)
  if (pending.length >= 3) complete()
}
while (pending.length) complete()
node.stop
engine.stop
`

export async function play(
  source: AsyncIterable<Clip>,
  options: Timing,
  signal: AbortSignal,
  done: (text: string) => void
) {
  signal.throwIfAborted()
  const child = spawn('/usr/bin/osascript', ['-l', 'JavaScript', '-e', player], {
    stdio: ['pipe', 'pipe', 'ignore'],
    signal,
    killSignal: 'SIGKILL'
  })
  return pump(child, source, options, signal, done)
}

export async function pump(
  child: ChildProcessByStdio<Writable, Readable, null>,
  source: AsyncIterable<Clip>,
  options: Timing,
  signal: AbortSignal,
  done: (text: string) => void
) {
  const pending: string[] = []
  let wake: (() => void) | undefined
  let closed = false
  child.stdin.on('error', () => child.kill('SIGKILL'))
  child.stdout.on('data', (acks: Buffer) => {
    for (let i = 0; i < acks.length && pending.length; i++) {
      const text = pending.shift()!
      if (!signal.aborted) done(text)
    }
    wake?.()
  })
  const exit = new Promise<boolean>((resolve) => {
    child.on('error', () => {
      closed = true
      wake?.()
      resolve(false)
    })
    child.once('close', (code) => {
      closed = true
      wake?.()
      resolve(code === 0)
    })
  })
  const hex = (n: number) => n.toString(16).padStart(8, '0')
  try {
    for await (const { pcm, wait, text } of frames(source, options)) {
      signal.throwIfAborted()
      if (closed) throw Error('Audio output failed')
      pending.push(text)
      child.stdin.write(hex(pcm.length) + hex(wait))
      child.stdin.write(Buffer.from(pcm.buffer))
      // At most three scheduled segments. The player acknowledges each
      // only once the output device has passed its last frame.
      if (pending.length >= 3) {
        await new Promise<void>((resolve) => {
          wake = resolve
        })
        wake = undefined
        signal.throwIfAborted()
        if (closed) throw Error('Audio output failed')
      }
    }
    signal.throwIfAborted()
    child.stdin.end()
    if (!(await exit) || pending.length) throw Error('Audio output failed')
  } finally {
    if (!closed) child.kill('SIGKILL')
  }
}
