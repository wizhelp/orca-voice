// Sample data for the listing images. Every bot, line and voice here is made up; nothing comes
// from a real Orca install. Each scene is what the stand-in host answers to the panel's requests,
// plus what the harness clicks once the panel has drawn.

const bots = [
  { id: 'bot-builder', name: 'Builder', paired: false },
  { id: 'bot-release', name: 'Release', paired: true },
  { id: 'bot-reviewer', name: 'Reviewer', paired: false },
  { id: 'bot-designer', name: 'Designer', paired: false }
]
const avatars = {
  'bot-builder': { emoji: '🛠️' },
  'bot-reviewer': { emoji: '🦉' },
  'bot-designer': { emoji: '🦊' }
}
const options = {
  bots: [bots[0], bots[1]],
  muted: false,
  volume: 60,
  speed: 95,
  pauses: 'natural',
  engine: 'kokoro',
  kokoroEn: 'af_heart',
  kokoroEs: 'piper',
  macEn: '',
  macEs: '',
  elevenEn: '',
  elevenEs: '',
  idle: 300,
  en: 'en_US-ljspeech-high',
  es: 'es_ES-davefx-medium',
  readReplies: true,
  mail: false
}
const last = {
  'bot-builder': 'All twelve checks passed. The release notes are ready for you to read.',
  'bot-release': 'Version 2.3 is tagged. Should I publish it now?'
}
const system = {
  en: [
    { id: 'US · Premium', name: 'US · Premium' },
    { id: 'UK · Enhanced', name: 'UK · Enhanced' },
    { id: 'US · Standard', name: 'US · Standard' }
  ],
  es: [
    { id: 'Spain · Enhanced', name: 'Spain · Enhanced' },
    { id: 'Mexico · Standard', name: 'Mexico · Standard' }
  ]
}
const account = {
  connected: true,
  voices: [
    { id: 'sample-1', name: 'Studio · Warm' },
    { id: 'sample-2', name: 'Studio · Clear' }
  ]
}

const base = { bots, avatars, options, last, system, account: { connected: false, voices: [] }, present: true, status: 'Ready' }
const scene = (changes) => ({ ...base, ...changes, options: { ...options, ...(changes.options ?? {}) } })

export const SCENES = {
  // A bot reading its reply now.
  speaking: scene({
    status: 'Speaking',
    active: 'Builder',
    reading: { id: bots[0].id, text: last['bot-builder'], offset: last['bot-builder'].indexOf('notes') }
  }),
  // The bot list at rest: two switched on, two off.
  bots: scene({}),
  // The Alerts section: full replies or short alerts only.
  alerts: scene({ open: 'show-alerts' }),
  // The Engine section with each local engine.
  kokoro: scene({ open: 'show-voice' }),
  piper: scene({ open: 'show-voice', options: { engine: 'piper' } }),
  mac: scene({ open: 'show-voice', options: { engine: 'mac', macEn: 'US · Premium', macEs: 'Spain · Enhanced' } }),
  // ElevenLabs switched on with a saved key: the panel says text leaves the Mac.
  eleven: scene({
    open: 'show-voice',
    account,
    options: { engine: 'eleven', elevenEn: 'sample-1', elevenEs: 'sample-2', speed: 100 }
  }),
  // Everything muted from the panel, the status bar item or the palette.
  muted: scene({ options: { muted: true }, status: 'Muted' }),
  // Away from the Mac: playback paused, and the While you're away section open.
  away: scene({ open: 'show-away', present: false, status: 'Silent · idle' })
}
