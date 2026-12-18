import { loadKokoro } from './kokoro.mjs'
import { root, models, voices } from './assets.mjs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { PiperRuntime } from './runtime.mjs'
import { EspeakBackend } from './phonemize.mjs'

const require = createRequire(join(root, 'engine.cjs'))
const engine = new PiperRuntime({
  loadSherpa: () => require('sherpa-onnx-node'),
  loadEspeak: () =>
    EspeakBackend.load({ importer: (name) => import(pathToFileURL(require.resolve(name)).href) })
})
let kokoro
async function synthesize(id, text, speed) {
  if (!Object.hasOwn(voices, id)) {
    kokoro ??= await loadKokoro(require('onnxruntime-node'), await engine.espeak())
    return kokoro(id, text, speed)
  }
  await engine.load({ id, dir: join(models, id) })
  return engine.synth({ id, text, speed })
}
process.on('message', async ({ id, text, speed }) => {
  try {
    const { samples, sampleRate } = await synthesize(id, text, speed)
    // A segment with no speakable phonemes is skipped, not treated as a failure.
    if (!samples?.length) return process.send({ empty: true })
    process.send({ samples: Buffer.from(samples.buffer).toString('base64'), sampleRate })
  } catch {
    process.send(null)
  }
})
process.on('disconnect', () => process.exit())
