import { defaults, styles, type Choice, type Account, type Engine } from './protocol'
import type { State, Bot, Action, Options } from './protocol'
import { cards, header, nextTab } from './display'

const paths: Record<string, string> = {
  chevron: 'M9 5l7 7-7 7',
  wave: 'M3 10v4m4-8v12m5-16v20m5-16v12m4-8v4',
  skip: 'M5 5l11 7-11 7zM19 5v14',
  play: 'M6 4l13 8-13 8z',
  bot: 'M5 7h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V9q0-2 2-2zM12 7V3H9m-1 9v3m8-3v3M1 12v3m22-3v3',
  refresh: 'M20 5v6h-6M4 19v-6h6M5 8a8 8 0 0 1 15 3M4 13a8 8 0 0 0 15 3',
  mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0m-7 7v4m-3 0h6',
  bell: 'M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3zM10 20q2 3 4 0',
  moon: 'M21 14A9 9 0 1 1 10 3a8 8 0 0 0 11 11z'
}
function icons(root: ParentNode) {
  root.querySelectorAll<HTMLElement>('[data-icon]').forEach((node) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    const path = document.createElementNS(svg.namespaceURI, 'path')
    path.setAttribute('d', paths[node.dataset.icon!])
    svg.append(path)
    if (node.tagName === 'I') node.replaceWith(svg)
    else node.replaceChildren(svg)
  })
}
icons(document)
document.querySelector('main')!.inert = true
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const button = (id: string) => el<HTMLButtonElement>(id)
const settings = Array.from(document.querySelectorAll<HTMLButtonElement>('nav button'))
let openTab: string | null = null
function expand(clicked?: string) {
  openTab = nextTab(openTab, clicked)
  for (const control of settings) {
    const open = openTab === control.id
    control.setAttribute('aria-expanded', String(open))
    const panel = el(control.getAttribute('aria-controls')!)
    panel.hidden = !open
    if (!open && panel.id === 'voice') el<HTMLInputElement>('key').value = ''
  }
}
for (const control of settings) {
  control.onclick = () => expand(control.id)
}
function closeOutside(event: Event) {
  if (openTab && event.target instanceof Element && !event.target.closest('nav button, .settings'))
    expand()
}
document.addEventListener('click', closeOutside)
document.addEventListener('focusin', closeOutside)
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.defaultPrevented) return
  const open = settings.find((control) => control.getAttribute('aria-expanded') === 'true')
  if (!open) return
  event.preventDefault()
  expand()
  open.focus()
})

const portraits = new WeakMap<HTMLElement, Bot[]>()
async function portrait(node: HTMLElement, bot: Bot, missing: boolean) {
  if (portraits.get(node) === directory) return
  const revision = directory
  portraits.set(node, revision)
  const tile = node.querySelector<HTMLElement>('.portrait')!
  tile.querySelector('img, span')?.remove()
  if (bot.paired || missing) return
  const avatar = await orca.plugin.request('voice.avatar', { id: bot.id }).catch(() => null)
  if (!avatar || directory !== revision || !node.isConnected) return
  if ('emoji' in avatar) {
    const emoji = document.createElement('span')
    emoji.textContent = avatar.emoji
    tile.append(emoji)
  } else {
    const image = new Image()
    image.alt = ''
    image.onerror = () => image.remove()
    image.src = avatar.image
    tile.append(image)
  }
}

let state: State
let directory: Bot[] = []
let present = true
const error = (value: string) => (el('error').textContent = value)
async function refresh() {
  button('refresh').disabled = true
  try {
    directory = await orca.plugin.request('voice.bots')
    error('')
  } catch {
    error('Could not list bots. Check the local Orca CLI.')
  } finally {
    button('refresh').disabled = false
    if (state) draw(state)
  }
}
async function send(input: Action) {
  try {
    draw(await orca.plugin.request('voice.action', input))
    error('')
  } catch {
    error('Change failed. Refresh bots and try again.')
  }
}
const change = (values: Partial<Options>) => send({ type: 'update', values })
function toggle(node: HTMLButtonElement, on: boolean) {
  node.setAttribute('aria-checked', String(on))
}
function transcript(node: HTMLElement, id: string) {
  const reading = state.reading?.id === id ? state.reading : undefined
  node.classList.toggle('speaking', !!reading)
  const line = node.querySelector<HTMLElement>('.line')!
  if (line.hidden) return
  if (!reading) {
    line.textContent = state.last[id] || 'No speech yet.'
    return
  }
  const unread = document.createElement('span')
  unread.className = 'unread'
  unread.textContent = reading.text.slice(reading.offset)
  line.replaceChildren(reading.text.slice(0, reading.offset), unread)
}

const editing = new Set<HTMLInputElement>()
function paintLevel(input: HTMLInputElement) {
  const value = input.valueAsNumber
  const level = (value - Number(input.min)) / (Number(input.max) - Number(input.min))
  input.style.setProperty('--level', level * 100 + '%')
  input.setAttribute('aria-valuenow', input.value)
  input.setAttribute('aria-valuetext', input.value + '%')
  input.nextElementSibling!.textContent = input.value + '%'
}
const pauses = Array.from(document.querySelectorAll<HTMLButtonElement>('#pauses button'))
const nodes = new Map<string, HTMLElement>()
function draw(next: State) {
  state = next
  document.querySelector('main')!.inert = false
  const o = state.options
  const muted = o.muted || !o.volume
  const info = header(state, present)
  el('status').textContent = info.title
  el('detail').textContent = info.detail
  el('notice').textContent = info.notice
  const skips = state.skips ?? []
  const details = el('skips')
  details.hidden = !skips.length
  if (skips.length && details.querySelector('summary')!.textContent !== skips[0]) {
    details.querySelector('summary')!.textContent = skips[0]
    details.querySelector('ol')!.replaceChildren(
      ...skips.map((message) => {
        const item = document.createElement('li')
        item.textContent = message
        return item
      })
    )
  }
  el('sending').textContent = o.engine === 'eleven' ? 'Text is sent to ElevenLabs.' : ''
  document.querySelector('header')!.style.setProperty('--tone', 'var(--' + info.color + ')')
  button('skip').disabled = !state.active
  button('mute').disabled = false
  button('mute').textContent = muted ? 'Unmute' : 'Mute all'
  button('mute').classList.toggle('resume', muted)
  el('count').textContent = o.bots.length + ' enabled'
  const rows = cards(o.bots, directory)
  for (const [id, node] of nodes)
    if (!rows.some((b) => b.id === id)) {
      node.remove()
      nodes.delete(id)
    }
  const list = el('bots')
  if (!rows.length)
    list.textContent = button('refresh').disabled ? 'Looking for bots…' : 'No reachable bots.'
  else if (!nodes.size) list.replaceChildren()
  for (const b of rows) {
    let node = nodes.get(b.id)
    if (!node) {
      node = el<HTMLTemplateElement>('bot').content.firstElementChild!.cloneNode(true) as HTMLElement
      icons(node)
      const card = node
      const disclosure = card.querySelector<HTMLButtonElement>('.disclosure')!
      const line = card.querySelector<HTMLElement>('.line')!
      disclosure.onclick = () => {
        line.hidden = !line.hidden
        disclosure.setAttribute('aria-expanded', String(!line.hidden))
        if (line.hidden) line.replaceChildren()
        else transcript(card, b.id)
      }
      nodes.set(b.id, node)
      list.append(node)
    }
    node.classList.toggle('on', b.on)
    void portrait(node, b, b.missing)
    node.querySelector('.name')!.textContent = b.name
    node.querySelector('.location')!.textContent =
      state.reading?.id === b.id
        ? 'Speaking'
        : b.missing
          ? 'Unavailable'
          : b.paired
            ? 'Paired'
            : 'Local'
    transcript(node, b.id)
    const sw = node.querySelector<HTMLButtonElement>('.switch')!
    toggle(sw, b.on)
    sw.setAttribute('aria-label', 'Hear ' + b.name)
    sw.onclick = () => send({ type: 'toggle', id: b.id })
    const test = node.querySelector<HTMLButtonElement>('.play')!
    test.disabled = muted || b.missing
    test.setAttribute('aria-description', b.name)
    test.onclick = () => send({ type: 'test', id: b.id })
  }
  for (const key of ['speed', 'volume', 'idle'] as const) {
    const input = el<HTMLInputElement>(key)
    if (editing.has(input)) continue
    input.value = String(o[key])
    if (input.type === 'range') paintLevel(input)
  }
  for (const control of pauses) control.setAttribute('aria-pressed', String(control.value === o.pauses))
  drawEngine(muted)
  toggle(button('read'), o.readReplies)
  toggle(button('mail'), o.mail)
}
button('refresh').onclick = refresh
button('mute').onclick = () =>
  change({
    muted: !state.options.muted && !!state.options.volume,
    volume: state.options.volume || defaults.volume
  })
button('skip').onclick = () => send({ type: 'skip' })
button('read').onclick = () => change({ readReplies: !state.options.readReplies })
button('mail').onclick = () => change({ mail: !state.options.mail })
const select = (id: string) => el<HTMLSelectElement>(id)
const engine = select('engine')
for (const control of pauses)
  control.onclick = () => change({ pauses: control.value as Options['pauses'] })
const keyInput = el<HTMLInputElement>('key')
const languages = ['en', 'es'] as const
const piperOptions = (id: string) =>
  Array.from(select(id).options, (o) => ({ id: o.value, name: o.text }))
const piper = { en: piperOptions('en'), es: piperOptions('es') }
const notes = {
  kokoro: 'Local CPU · Downloads on first play. We recommend Heart for English and Piper for Spanish.',
  mac: 'Local · Download Enhanced or Premium voices in System Settings. Siri voices are unavailable.',
  piper: 'Local · Lightweight neural voices. Each voice downloads on first play.',
  eleven:
    'Flash v2.5 · Multilingual streaming. Falls back to macOS voices on error. Speed range 70–120%.'
}
const voiceKeys = {
  kokoro: { en: 'kokoroEn', es: 'kokoroEs' },
  mac: { en: 'macEn', es: 'macEs' },
  piper: { en: 'en', es: 'es' },
  eleven: { en: 'elevenEn', es: 'elevenEs' }
} as const
let system: Record<'en' | 'es', Choice[]> = { en: [], es: [] }
let cloud: Account | undefined
let setup = false
let loading = false
const selectedEngine = () => (setup ? 'eleven' : state.options.engine)
function drawEngine(muted: boolean) {
  const o = state.options
  const mode = selectedEngine()
  const eleven = mode === 'eleven'
  const connected = !!cloud?.connected
  const ready = connected && !!cloud?.voices.length && !cloud?.error && !loading
  engine.value = mode
  el('engine-note').textContent = notes[mode]
  el('warning').textContent = state.warning || ''
  el('cloud').hidden = !eleven
  el('connect-row').hidden = connected
  button('connect').disabled = loading
  button('forget').hidden = !connected
  button('forget').disabled = loading
  button('reload').hidden = !connected
  button('reload').disabled = loading
  button('use').hidden = !ready || o.engine === 'eleven'
  el('connection').textContent = loading
    ? 'Looking up voices…'
    : cloud?.error ||
      (connected
        ? o.engine === 'eleven'
          ? 'Enabled · Key stored in Orca.'
          : 'Key saved. Speech stays local until you enable ElevenLabs.'
        : 'Stored in Orca’s encrypted secrets. Grant voice read and text-to-speech access.')
  el('voices').hidden = eleven && !ready
  for (const lang of languages) {
    const input = select(lang)
    const choices =
      mode === 'piper'
        ? piper[lang]
        : mode === 'mac'
          ? [{ id: '', name: 'Automatic' }, ...system[lang]]
          : eleven
            ? (cloud?.voices ?? [])
            : styles[lang].map((id) => {
                if (id === 'piper')
                  return {
                    id,
                    name:
                      'Piper · ' +
                      (piper.es.find((x) => x.id === o.es)?.name.split(' · ')[1] || 'Spanish')
                  }
                const name = id.slice(3)
                return {
                  id,
                  name:
                    ({ a: 'US · ', b: 'UK · ', e: 'Kokoro · ' }[id[0]] || '') +
                    name[0].toUpperCase() +
                    name.slice(1)
                }
              })
    const signature = JSON.stringify(choices)
    if (input.dataset.signature !== signature) {
      input.replaceChildren(...choices.map((x) => new Option(x.name, x.id)))
      input.dataset.signature = signature
    }
    const id = o[voiceKeys[mode][lang]]
    input.value = choices.some((v) => v.id === id) ? id : choices[0]?.id || ''
    button('preview-' + lang).disabled = muted || mode !== o.engine || (eleven && !ready)
  }
}
async function loadAccount() {
  loading = true
  draw(state)
  try {
    cloud = await orca.plugin.request('voice.account')
  } catch {
    cloud = {
      connected: true,
      voices: [],
      error: 'Could not load voices. Check Orca secret storage and retry.'
    }
  } finally {
    loading = false
    draw(state)
  }
}
engine.onchange = async () => {
  const mode = engine.value as Engine
  keyInput.value = ''
  setup = mode === 'eleven'
  if (setup) return loadAccount()
  await change({ engine: mode })
  draw(state)
}
button('connect').onclick = async () => {
  const value = keyInput.value.trim()
  keyInput.value = ''
  if (!value) return error('Enter an ElevenLabs API key.')
  button('connect').disabled = true
  try {
    await orca.secrets.set('elevenlabs', value)
    error('')
    await loadAccount()
  } catch {
    error('Could not save the key in Orca’s encrypted secrets.')
  } finally {
    button('connect').disabled = false
  }
}
button('reload').onclick = loadAccount
button('use').onclick = async () => {
  setup = false
  await change({ engine: 'eleven', elevenEn: select('en').value, elevenEs: select('es').value })
  draw(state)
}
button('forget').onclick = async () => {
  try {
    setup = true
    draw(
      await orca.plugin.request('voice.action', {
        type: 'update',
        values: {
          engine: state.options.engine === 'eleven' ? 'kokoro' : state.options.engine,
          elevenEn: '',
          elevenEs: ''
        }
      })
    )
    await orca.secrets.delete('elevenlabs')
    cloud = undefined
    error('')
    draw(state)
  } catch {
    error('Could not remove the key. Please retry.')
  }
}
for (const language of languages) {
  const input = select(language)
  input.onchange = () => change({ [voiceKeys[selectedEngine()][language]]: input.value })
  button('preview-' + language).onclick = () => send({ type: 'preview', language })
}
select('idle').onchange = () => change({ idle: Number(select('idle').value) })
for (const key of ['speed', 'volume'] as const) {
  const input = el<HTMLInputElement>(key)
  // Coalesce drag events while a change is crossing the worker bridge.
  // Ignore intermediate echoes so an earlier response can't move the thumb.
  input.oninput = async () => {
    paintLevel(input)
    if (editing.has(input)) return
    editing.add(input)
    let value
    do {
      value = input.valueAsNumber
      await change({ [key]: value })
    } while (input.valueAsNumber !== value)
    editing.delete(input)
    input.value = String(state.options[key])
    paintLevel(input)
  }
  input.addEventListener(
    'wheel',
    (event) => {
      if (!event.deltaY || event.ctrlKey) return
      event.preventDefault()
      if (event.deltaY < 0) input.stepUp()
      else input.stepDown()
      input.dispatchEvent(new Event('input'))
    },
    { passive: false }
  )
}
async function presence() {
  if (!state || state.options.muted || !state.options.volume) return
  const value = await orca.plugin.request('voice.present').catch(() => false)
  if (value !== present) {
    present = value
    draw(state)
  }
}
orca.plugin.on('voice.changed', draw)
orca.plugin.on('voice.cursor', ({ id, offset }) => {
  if (state?.reading?.id !== id) return
  state = { ...state, reading: { ...state.reading, offset } }
  const card = nodes.get(id)
  if (card) transcript(card, id)
})
void orca.plugin
  .request('voice.state')
  .then((value) => {
    draw(value)
    if (value.options.engine === 'eleven') void loadAccount()
    void orca.plugin
      .request('voice.system')
      .then((voices) => {
        system = voices
        draw(state)
      })
      .catch(() => error('Could not list system voices.'))
    void presence()
    setInterval(presence, 5000)
  })
  .catch(() => error('Voice is unavailable. Reopen the panel to reconnect.'))
void refresh()
