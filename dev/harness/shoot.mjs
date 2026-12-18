// Makes the listing images in docs/listing from sample bots, with no Orca, worker or audio:
//   node dev/harness/shoot.mjs [chrome-path]
// It transpiles the real panel (src/panel.html and its TypeScript) into .orca/harness, swaps
// Orca's `orca` global for dev/harness/stub.mjs, serves the repository on 127.0.0.1 and
// screenshots dev/harness/listing.html with headless Chrome. Needs Google Chrome or Chromium.
import { spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, normalize, resolve, sep } from 'node:path'
import ts from 'typescript'

const root = resolve(import.meta.dirname, '../..')
const out = join(root, '.orca/harness')
const listing = join(root, 'docs/listing')
mkdirSync(out, { recursive: true })
mkdirSync(listing, { recursive: true })

for (const name of ['panel', 'display', 'protocol']) {
  const source = readFileSync(join(root, 'src', name + '.ts'), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
  })
  writeFileSync(join(out, name + '.js'), outputText.replace(/from '\.\/(\w+)'/g, "from './$1.js'"))
}
const panel = readFileSync(join(root, 'src/panel.html'), 'utf8').replace(
  '<script type="module" src="./panel.ts"></script>',
  '<script type="module" src="./stub.mjs"></script><script type="module" src="./panel.js"></script>'
)
if (!panel.includes('stub.mjs')) throw new Error('src/panel.html no longer loads ./panel.ts as expected')
writeFileSync(join(out, 'panel.html'), panel)
copyFileSync(join(root, 'dev/harness/stub.mjs'), join(out, 'stub.mjs'))
copyFileSync(join(root, 'dev/harness/listing.html'), join(out, 'listing.html'))

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.png': 'image/png',
  '.css': 'text/css'
}
const server = createServer((request, response) => {
  const path = normalize(join(root, decodeURIComponent(new URL(request.url, 'http://x').pathname)))
  if (!path.startsWith(root + sep)) return response.writeHead(403).end()
  try {
    const body = readFileSync(path)
    response.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' })
    response.end(body)
  } catch {
    response.writeHead(404).end()
  }
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const base = `http://127.0.0.1:${server.address().port}/.orca/harness/listing.html`

const chrome =
  process.argv[2] ??
  ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/chromium', '/usr/bin/google-chrome'].find(
    (candidate) => {
      try {
        return statSync(candidate).isFile()
      } catch {
        return false
      }
    }
  )
if (!chrome) throw new Error('Pass the path to Chrome or Chromium')

const SHOTS = [
  ['1', 1280, 800, 'screenshot-1.png'],
  ['2', 1280, 800, 'screenshot-2.png'],
  ['3', 1280, 800, 'screenshot-3.png'],
  ['cover', 1600, 1000, 'cover.png'],
  ['social', 1280, 640, 'social-preview.png']
]
const profile = mkdtempSync(join(tmpdir(), 'voice-harness-'))
try {
  for (const [shot, width, height, file] of SHOTS) {
    const target = join(listing, file)
    // Chrome runs in its own process; serve requests while it loads the page.
    const run = new Promise((done, fail) => {
      const child = spawn(chrome, [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--no-first-run',
        '--no-default-browser-check',
        `--user-data-dir=${profile}`,
        '--force-device-scale-factor=1',
        `--window-size=${width},${height}`,
        '--virtual-time-budget=6000',
        `--screenshot=${target}`,
        `${base}?shot=${shot}`
      ], { stdio: 'ignore' })
      child.on('exit', (code) => (code === 0 ? done() : fail(new Error(`Chrome exited ${code} for ${file}`))))
    })
    await run
    console.log(`${file} ${width}×${height} ${Math.round(statSync(target).size / 1024)} KB`)
  }
} finally {
  server.close()
  rmSync(profile, { recursive: true, force: true })
}

