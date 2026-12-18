import { existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  mkdir,
  mkdtemp,
  open,
  rename,
  rm,
  stat,
  appendFile,
  readFile,
  writeFile
} from 'node:fs/promises'

export const root = join(homedir(), 'Library', 'Caches', 'orca-voice', 'v1')
const packages = {
  'onnxruntime-node': [
    '1.21.1',
    'YThL/YYeGAeytecOvRcTKUORTIE2f8/iSo/JZgHFawWrV4zOY7fWLEaNuscgjmY5C5/VE/Wr7tm+ucSsc/AysQ=='
  ],
  'onnxruntime-common': [
    '1.21.1',
    'E0q8+fMyJ+F8dvlwVsXcujrOc96lkPIDAZh3p6pjrZS4bzjowIcUMv48W5zOcFLtlWyycUlRPJWUUK2+3IL1eA=='
  ],
  'sherpa-onnx-node': [
    '2.0.1',
    '1PSACfQgPXAD7ExwCv1QW09EXTjcNlpZKBqDY+jxSdIzlyOSq0M13SILBoUQUfeJqiTTXnqp6Ha9jjMUQ6efXg=='
  ],
  'sherpa-onnx-darwin-arm64': [
    '2.0.1',
    'agXmbbwiVPUSMViMhWhYAt59iG21ui7x6HxQFU35XzHOfQe9x6Pg9V160Pzak/66x0ePMjixsLUtMaaUrLfCwQ=='
  ],
  'sherpa-onnx-darwin-x64': [
    '2.0.1',
    'SBnHa3LDOSI/5/rpBHGxKQDFq+yIdxowYY0InLzfojTUx+yGgqu7cYBrRxjzvHOiOKi0O4rmlFVZboyhIqpDgA=='
  ],
  '@echogarden/espeak-ng-emscripten': [
    '0.3.5',
    'Izbkm7NWccwb//RKgOp1/0k21StKN1DFIn+K7GU1XN7n6pmSi4bsk/0tYUsgQbysC4GVyrVompNmLInU/BFE+A=='
  ]
}
const revision = '890beba2eedb4aa016bdea94cd4f8b0b47dfd359'
export const voices = {
  'es_ES-davefx-medium': {
    model: [63221984, 'd2c9224e122321aac3c33343957fff4d0f465226cb74c66b0f520ca3f8c0dd07'],
    config: [6175, '7d82d069eccca0f87963bd23c33166fe1ef6d24a6b231543931bfe692397f256']
  },
  'es_MX-ald-medium': {
    model: [63221984, '6ca4b9bc22b3fa19792c212822186fa0f34cb73c1bdced6be83e4038aa946e10'],
    config: [6173, '94bd0137c7736b2b13ec5c04943e4a0a121b2793ad4bf20c64d625365839edc9']
  },
  'en_GB-cori-high': {
    model: [114219352, '470b4dd634c98f8a4850d7626ffc3dfc90774628eeef6605a6dd8f88f30a5903'],
    config: [4963, '9e7fb5b5671612c22f3c81cbe46c1ae87b031a4632bcb509e499dad6f1e2adec']
  },
  'en_US-ljspeech-high': {
    model: [114199011, '5d4f08ba6a2a48c44592eed3ce56bf85e9de3dd4e20df90541ae68a8310c029a'],
    config: [4970, '7e1f4634af596d83cca997fb7a931ba80b70f8a316a2655ee69c55365e0ace14']
  },
  'en_US-kristin-medium': {
    model: [63531379, '5849957f929cbf720c258f8458692d6103fff2f0e3d3b19c8259474bb06a18d4'],
    config: [4968, '5681426d4aead22195de70531eeeeddb46493cfaffc5764b2ea3db73428b651c']
  },
  'en_US-ljspeech-medium': {
    model: [63531379, '6f52a751e2349abe7a76735eb09dc1875298c77ea2342ffd2fef79ff81b87f22'],
    config: [4972, '141d612cc0a95ed7efc1ca936b845c2364967f2e9217c5dbfcf69fc4d6c65860']
  }
}
export const models = join(root, revision)

async function download(url, path, [bytes, expected], report, signal) {
  report(0)
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(120000)]) })
  if (!response.ok || !response.body) throw new Error('Download failed')
  const total = bytes || Number(response.headers.get('content-length'))
  const hash = createHash(bytes ? 'sha256' : 'sha512')
  const file = await open(path, 'wx', 0o600)
  let size = 0,
    last = 0
  try {
    for await (const chunk of response.body) {
      size += chunk.length
      if (size > (bytes || 125_000_000)) throw new Error('Unexpected size')
      hash.update(chunk)
      await file.writeFile(chunk)
      const percent = total ? Math.floor((size / total) * 100) : 0
      if (percent >= last + 5) report((last = percent))
    }
  } finally {
    await file.close()
  }
  if ((bytes && size !== bytes) || hash.digest(bytes ? 'hex' : 'base64') !== expected)
    throw new Error('Integrity check failed')
}

async function install(destination, populate) {
  if ((await stat(destination).catch(() => null))?.isDirectory()) return
  await mkdir(dirname(destination), { recursive: true, mode: 0o700 })
  const stage = await mkdtemp(join(root, 'incoming-'))
  try {
    const unpacked = join(stage, 'content')
    await mkdir(unpacked)
    await populate(unpacked, stage)
    await rename(unpacked, destination).catch(async (error) => {
      // Another Voice process finished the same verified install first.
      if (!(await stat(destination).catch(() => null))?.isDirectory()) throw error
    })
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}

// ONNX ModelProto metadata_props is repeated field 14. These pinned Piper
// exports have no metadata. Append sherpa's UTF-8 string pairs to the local
// copy without rewriting the graph or importing a second inference stack.
function metadata(key, value) {
  const k = Buffer.from(key),
    v = Buffer.from(String(value))
  if (k.length + v.length + 4 >= 128) throw new Error('Unexpected metadata')
  return Buffer.concat([
    Buffer.from([114, k.length + v.length + 4, 10, k.length]),
    k,
    Buffer.from([18, v.length]),
    v
  ])
}

export async function adapt(dir, id) {
  const model = join(dir, id + '.onnx')
  const config = JSON.parse(await readFile(model + '.json', 'utf8'))
  const props = {
    model_type: 'vits',
    comment: 'piper',
    language: config.language.name_english,
    voice: config.espeak.voice,
    version: 1,
    has_espeak: 1,
    has_g2pw: 0,
    n_speakers: config.num_speakers,
    sample_rate: config.audio.sample_rate
  }
  await appendFile(model, Buffer.concat(Object.entries(props).map(([k, v]) => metadata(k, v))))
  const tokens = Object.entries(config.phoneme_id_map)
    .filter(([key]) => [...key].length === 1 && key !== '\n')
    .map(([key, ids]) => key + ' ' + ids[0])
    .join('\n')
  await writeFile(join(dir, 'tokens.txt'), tokens + '\n')
}

const kokoroRevision = '1939ad2a8e416c0acfeecc08a694d14ef25f2231'
export const kokoroRoot = join(root, kokoroRevision)
const styles = {
  af_heart: 'd583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b',
  am_michael: '1d1f21dd8da39c30705cd4c75d039d265e9bc4a2a93ed09bc9e1b1225eb95ba1',
  bf_emma: '669fe0647f9dd04fcab92f1439a40eeb4c8b4ab1f82e4996fe3d918ce4a63b73',
  bm_george: 'c4b235a4c1f2cd3b939fed08b899ce9385638b763f7b73a59616c4fc9bd6c9bc',
  ef_dora: 'f66ec66bd295acb18372e37008533a9a3228483ccd294e7538d5d9294ac9a532',
  em_alex: '27809e9eafdcbcfff90a3016c697568676531de2a2c39cee29c96c7bd6b83e95'
}
// The uint8 export is substantially faster on Apple silicon. Keep an
// existing installation usable offline if the upgrade cannot be fetched.
const legacy = join(kokoroRoot, 'model')
const preferred = process.arch === 'arm64' ? join(kokoroRoot, 'model-uint8') : legacy
let useLegacy = false
export function kokoroModel() {
  return existsSync(preferred) ? preferred : legacy
}
export function cached(id) {
  return Object.hasOwn(voices, id)
    ? existsSync(join(models, id))
    : existsSync(preferred) && existsSync(join(kokoroRoot, id))
}
async function kokoro(id, report, signal) {
  const url =
    'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/' + kokoroRevision + '/'
  if (!useLegacy)
    await install(preferred, async (dir) => {
      await download(
        url + 'tokenizer.json',
        join(dir, 'tokenizer.json'),
        [3497, '77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34'],
        () => {},
        signal
      )
      await download(
        url + (preferred === legacy ? 'onnx/model_quantized.onnx' : 'onnx/model_uint8.onnx'),
        join(dir, 'model.onnx'),
        preferred !== legacy
          ? [177464632, '6607a397d77b8514065420b7c1e7320117f7aabfdb45ce15f0050c5b0fe75aea']
          : [92361116, 'fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478'],
        (p) => report('Kokoro · ' + p + '%'),
        signal
      )
    }).catch((error) => {
      if (signal.aborted || !existsSync(legacy)) throw error
      useLegacy = true
      report('Using cached Kokoro model')
    })
  await install(join(kokoroRoot, id), (dir) =>
    download(
      url + 'voices/' + id + '.bin',
      join(dir, 'style.bin'),
      [522240, styles[id]],
      () => {},
      signal
    )
  )
}

export async function prepare(id, report, signal) {
  const isKokoro = Object.hasOwn(styles, id)
  if (process.platform !== 'darwin' || (!isKokoro && !Object.hasOwn(voices, id)))
    throw new Error('Unsupported')
  for (const name of [
    ...(isKokoro
      ? ['onnxruntime-node', 'onnxruntime-common']
      : ['sherpa-onnx-node', 'sherpa-onnx-darwin-' + process.arch]),
    '@echogarden/espeak-ng-emscripten'
  ]) {
    const [version, digest] = packages[name]
    const url =
      'https://registry.npmjs.org/' + name + '/-/' + name.split('/').pop() + '-' + version + '.tgz'
    await install(join(root, 'node_modules', name), async (dir, stage) => {
      const archive = join(stage, 'archive')
      await download(url, archive, [0, digest], (p) => report('Speech engine · ' + p + '%'), signal)
      await promisify(execFile)(
        '/usr/bin/tar',
        ['-xf', archive, '-C', dir, '--strip-components', '1'],
        {
          signal
        }
      )
    })
  }
  if (isKokoro) return kokoro(id, report, signal)
  await install(join(models, id), async (dir) => {
    const location = [id.slice(0, 2), ...id.split('-'), id + '.onnx'].join('/')
    const url = 'https://huggingface.co/rhasspy/piper-voices/resolve/' + revision + '/' + location
    const model = join(dir, id + '.onnx')
    await download(url + '.json', model + '.json', voices[id].config, () => {}, signal)
    await download(
      url,
      model,
      voices[id].model,
      (p) => report('Piper · ' + id.slice(0, 2).toUpperCase() + ' · ' + p + '%'),
      signal
    )
    await adapt(dir, id)
  })
}
