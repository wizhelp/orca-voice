import type { State, Bot, Action, Options } from './protocol'
import { cards, header } from './display'

const paths: Record<string, string> = {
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
  node.textContent = on ? 'ON' : 'OFF'
  node.setAttribute('aria-checked', String(on))
}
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
  document.querySelector('header')!.style.setProperty('--tone', 'var(--' + info.color + ')')
  button('skip').disabled = !state.active
  button('mute').disabled = false
  button('mute').textContent = muted ? 'Unmute' : 'Mute all'
  button('mute').classList.toggle('resume', muted)
  el('count').textContent = o.bots.length + ' on'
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
      nodes.set(b.id, node)
      list.append(node)
    }
    node.classList.toggle('on', b.on)
    node.querySelector('.name')!.textContent = b.name
    node.querySelector('.location')!.textContent = b.missing
      ? 'Unavailable'
      : b.paired
        ? 'Paired'
        : 'Local'
    const line = node.querySelector<HTMLElement>('.line')!
    line.title = state.last[b.id] || ''
    line.textContent = line.title || 'Nothing spoken yet'
    const sw = node.querySelector<HTMLButtonElement>('.switch')!
    toggle(sw, b.on)
    sw.setAttribute('aria-label', 'Hear ' + b.name)
    sw.onclick = () => send({ type: 'toggle', id: b.id })
    const test = node.querySelector<HTMLButtonElement>('.last button')!
    test.disabled = muted || b.missing
    test.setAttribute('aria-label', 'Test ' + b.name)
    test.onclick = () => send({ type: 'test', id: b.id })
  }
  for (const key of ['speed', 'volume', 'idle', 'en', 'es'] as const) {
    const input = el<HTMLInputElement>(key)
    if (input === document.activeElement && input.type === 'range') continue
    input.value = String(o[key])
    if (input.type === 'range') input.nextElementSibling!.textContent = input.value + '%'
  }
  for (const lang of ['en', 'es']) button('preview-' + lang).disabled = muted
  toggle(button('read'), o.readReplies)
  toggle(button('mail'), o.mail)
}
button('refresh').onclick = refresh
button('mute').onclick = () =>
  change({ muted: !state.options.muted && !!state.options.volume, volume: state.options.volume || 35 })
button('skip').onclick = () => send({ type: 'skip' })
button('read').onclick = () => change({ readReplies: !state.options.readReplies })
button('mail').onclick = () => change({ mail: !state.options.mail })
for (const language of ['en', 'es'] as const) {
  const select = el<HTMLSelectElement>(language)
  select.onchange = () => change({ [language]: select.value })
  button('preview-' + language).onclick = () => send({ type: 'preview', language })
}
for (const key of ['speed', 'volume', 'idle']) {
  const input = el<HTMLInputElement>(key)
  if (key !== 'idle') input.oninput = () => (input.nextElementSibling!.textContent = input.value + '%')
  input.onchange = () => change({ [key]: Number(input.value) })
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
void orca.plugin
  .request('voice.state')
  .then((value) => {
    draw(value)
    void presence()
    setInterval(presence, 5000)
  })
  .catch(() => error('Voice is unavailable. Reopen the panel to reconnect.'))
void refresh()
