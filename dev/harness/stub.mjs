// A stand-in for the `orca` global Orca gives an HTML panel, answering from one sample scene.
// The page is .orca/harness/panel.html?scene=<name>&theme=light|dark. It never reaches a worker,
// the Orca CLI, storage, secrets or the network.
import { SCENES } from '../../dev/harness/scenes.mjs'

const params = new URLSearchParams(location.search)
const scene = SCENES[params.get('scene') ?? 'bots'] ?? SCENES.bots
const dark = params.get('theme') === 'dark'

// Orca's default light and dark themes, as an HTML panel receives them.
const THEMES = {
  light: {
    background: '#fff',
    foreground: '#0a0a0a',
    border: '#e5e5e5',
    radius: '0.625rem'
  },
  dark: {
    background: '#0a0a0a',
    foreground: '#f0f0f0',
    border: 'rgb(255 255 255 / 0.12)',
    radius: '0.625rem'
  }
}
const root = document.documentElement
root.classList.add(dark ? 'dark' : 'light')
for (const [key, value] of Object.entries(THEMES[dark ? 'dark' : 'light'])) {
  root.style.setProperty('--orca-' + key, value)
}
root.style.setProperty('--orca-font-sans', '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif')

const state = {
  options: scene.options,
  status: scene.status,
  last: scene.last,
  reading: scene.reading,
  ...(scene.active ? { active: scene.active } : {})
}
const answers = {
  'voice.state': () => state,
  'voice.bots': () => scene.bots,
  'voice.avatar': ({ id }) => scene.avatars[id] ?? null,
  'voice.system': () => scene.system,
  'voice.present': () => scene.present,
  'voice.account': () => scene.account,
  'voice.action': () => state
}
globalThis.orca = {
  plugin: {
    request: async (name, input) => {
      const answer = answers[name]
      if (!answer) throw new Error('No sample answer for ' + name)
      return structuredClone(answer(input ?? {}))
    },
    on: () => () => {}
  },
  secrets: { set: async () => {}, delete: async () => {} },
  on: () => () => {}
}

// Once the panel has drawn, open the section the scene shows and tell the shooter it is ready.
setTimeout(() => {
  if (scene.reading) {
    document.querySelector('.disclosure')?.click()
    for (const animation of document.getAnimations()) {
      animation.pause()
      animation.currentTime = 1080
    }
  }
  if (scene.open) {
    for (const node of document.querySelectorAll('nav button, nav span')) node.style.transition = 'none'
    document.getElementById(scene.open)?.click()
  }
  setTimeout(() => {
    document.body.dataset.ready = 'true'
    parent?.postMessage({ ready: params.toString() }, '*')
  }, 300)
}, 400)
