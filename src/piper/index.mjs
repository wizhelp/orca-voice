import { fork } from 'node:child_process'
import { existsSync } from 'node:fs'
import { prepare } from './assets.mjs'

// A single request at a time. Native inference stays off the plugin's event loop.
export async function* render(sentences, settings, report, signal) {
  let worker
  const loaded = new Set()
  const stop = () => worker?.kill()
  signal.addEventListener('abort', stop, { once: true })
  try {
    for (const { text, language, pause } of sentences) {
      signal.throwIfAborted()
      const id = settings[language]
      if (!loaded.has(id)) {
        await prepare(id, report, signal)
        signal.throwIfAborted()
        loaded.add(id)
      }
      if (!worker) {
        report('Preparing speech')
        // macOS library validation in Orca rejects third-party native
        // addons. Use the local Node installation, with private IPC.
        const execPath = ['/opt/homebrew/bin/node', '/usr/local/bin/node'].find(existsSync)
        if (!execPath) throw new Error('Node required')
        worker = fork(new URL('./synth.mjs', import.meta.url), [], {
          execPath,
          silent: true,
          serialization: 'json',
          execArgv: [],
          env: { HOME: process.env.HOME, PATH: '/usr/bin:/bin' }
        })
        worker.stdout.resume()
        worker.stderr.resume()
        worker.on('error', () => {})
      }
      const audio = await new Promise((resolve, reject) => {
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
        worker.send({ id, text, speed: settings.speed / 100 }, (err) => {
          if (err) failed()
        })
      })
      if (audio) yield { audio, text, pause }
    }
  } finally {
    signal.removeEventListener('abort', stop)
    stop()
  }
}
