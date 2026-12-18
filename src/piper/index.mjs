import { fork } from 'node:child_process'
import { existsSync } from 'node:fs'
import { cached, prepare } from './assets.mjs'

// One reusable native process per Voice worker. Serialize warm-up with
// speech so an IPC response can never be mistaken for another request.
let current
let pending = Promise.resolve()
const warmed = new Set()

export function release() {
  current?.kill('SIGKILL')
  current = undefined
  warmed.clear()
}

function launch() {
  // macOS library validation in Orca rejects third-party native
  // addons. Use the local Node installation, with private IPC.
  const execPath = ['/opt/homebrew/bin/node', '/usr/local/bin/node'].find(existsSync)
  if (!execPath) throw new Error('Node required')
  const worker = fork(new URL('./synth.mjs', import.meta.url), [], {
    execPath,
    silent: true,
    serialization: 'json',
    execArgv: [],
    env: { HOME: process.env.HOME, PATH: '/usr/bin:/bin' }
  })
  worker.stdout.resume()
  worker.stderr.resume()
  worker.on('error', () => {})
  worker.once('exit', () => {
    if (worker === current) {
      current = undefined
      warmed.clear()
    }
  })
  return worker
}
function request(id, text, speed, signal) {
  const result = pending.then(async () => {
    signal.throwIfAborted()
    const worker = (current ??= launch())
    const stop = () => {
      if (current === worker) release()
    }
    signal.addEventListener('abort', stop, { once: true })
    try {
      return await new Promise((resolve, reject) => {
        function cleanup() {
          worker.off('error', failed).off('exit', failed).off('message', receive)
        }
        function failed(reason) {
          cleanup()
          reject(new Error('Speech unavailable ' + String(reason?.code || reason)))
        }
        function receive(result) {
          if (!result) return failed()
          cleanup()
          if (result.empty) return resolve(null)
          const bytes = Buffer.from(result.samples, 'base64')
          resolve({
            samples: new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4),
            sampleRate: result.sampleRate
          })
        }
        worker.once('error', failed).once('exit', failed).once('message', receive)
        worker.send({ id, text, speed }, (err) => {
          if (err) failed()
        })
      })
    } finally {
      signal.removeEventListener('abort', stop)
    }
  })
  pending = result.then(
    () => {},
    () => {}
  )
  return result
}

// Never fetch assets or send reply text for warm-up.
export async function warm(ids, signal) {
  for (const id of ids) {
    if (signal.aborted || warmed.has(id) || !cached(id)) continue
    warmed.add(id)
    try {
      await request(id, 'A.', 1, signal)
    } catch {
      warmed.delete(id)
    }
  }
}

export async function* render(sentences, settings, report, signal) {
  const loaded = new Set()
  for (const { text, language, pause } of sentences) {
    signal.throwIfAborted()
    const id = settings[language]
    if (!loaded.has(id)) {
      await prepare(id, report, signal)
      loaded.add(id)
    }
    const audio = await request(id, text, settings.speed / 100, signal)
    warmed.add(id)
    if (audio) yield { audio, text, pause }
  }
}
