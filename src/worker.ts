import { voices } from './piper/assets.mjs'
import { Bots, type Notice, type Read } from './bots'
import type { OrcaWorkerApi } from 'orca/worker'
import { defaults, type Bot, type Options, type Action } from './protocol'
import { platform, type Platform } from './mac'
import { render } from './piper/index.mjs'
import { speaker, announcement, type Sentence } from './text'
import { lifetime, Queue } from './queue'

let dispose = () => {}
export function deactivate() {
  dispose()
}
export default function activate(orca: OrcaWorkerApi) {
  return start(orca, platform)
}

function validate(input: Partial<Options>): Options {
  const num = (n: unknown, min: number, max: number, fallback: number) =>
    typeof n === 'number' && n >= min && n <= max ? n : fallback
  return {
    mail: input.mail === true,
    muted: input.muted === true,
    readReplies: input.readReplies !== false,
    volume: num(input.volume, 0, 100, defaults.volume),
    speed: num(input.speed, 60, 160, defaults.speed),
    idle: num(input.idle, 1, 3600, defaults.idle),
    bots: Array.isArray(input.bots)
      ? input.bots
          .filter((b) => b && typeof b.id === 'string' && typeof b.name === 'string')
          .map((b) => ({ id: b.id, name: b.name, paired: b.paired === true }))
      : [],
    en:
      typeof input.en === 'string' && input.en.startsWith('en_') && Object.hasOwn(voices, input.en)
        ? input.en
        : defaults.en,
    es:
      typeof input.es === 'string' && input.es.startsWith('es_') && Object.hasOwn(voices, input.es)
        ? input.es
        : defaults.es
  }
}

export async function start(orca: OrcaWorkerApi, mac: Platform, read?: Read) {
  const saved = ((await orca.storage.get('options')) ?? {}) as Partial<Options>
  let options = validate(saved)
  if (saved.es && saved.es !== options.es) await orca.storage.set('options', options)
  let status = 'Ready'
  const last = new Map<string, string>()
  let active = ''
  const state = () => ({ options, status, active, last: Object.fromEntries(last) })
  function report(message: string) {
    status = message
    orca.panels.post('voice.changed', state())
  }

  const queue = new Queue(() =>
    report('Speech failed. Check Node, voice download and audio output, then try again.')
  )
  const bots = new Bots(
    handle,
    () => report('Bot unavailable. Refresh the bot list and check the connection.'),
    read
  )
  let directory: Bot[] = []
  const observe = () => {
    const enabled = options.muted || !options.volume ? [] : options.bots
    bots.reset(enabled)
    void orca.host
      .call('statusBar.update', {
        id: 'voice',
        visible: options.bots.length > 0,
        text: enabled.length ? 'Voice · ' + enabled.length : 'Voice muted'
      })
      .catch(() => {})
  }
  observe()
  dispose = () => {
    bots.reset([])
    queue.cancel()
  }
  const audible = () => !options.muted && options.volume > 0
  async function speak(parts: Iterable<Sentence>, signal: AbortSignal, at: number, bot?: Bot) {
    let completed = 0
    active = bot?.name || 'Preview'
    report('Preparing speech')
    const controller = new AbortController()
    const combined = AbortSignal.any([signal, controller.signal])
    let checking = false
    async function check() {
      if (!(await mac.present(options.idle))) {
        if (!combined.aborted) report('Silent · locked, idle or unavailable')
        controller.abort()
      }
      combined.throwIfAborted()
    }
    const timer = setInterval(() => {
      if (checking) return
      checking = true
      void check()
        .catch(() => controller.abort())
        .finally(() => {
          checking = false
        })
    }, 1000)
    // Keep at most one sentence ahead. A rejected playback is handled even
    // while the following voice is downloading or synthesizing.
    let played: Promise<void> = Promise.resolve()
    let failure = false
    let started = false
    try {
      for await (const { audio, text } of render(parts, options, report, combined)) {
        await played
        await check()
        if (!started && Date.now() - at > lifetime) {
          report('Skipped · expired')
          return
        }
        if (!audible()) return
        started = true
        if (status !== 'Speaking') report('Speaking')
        played = mac
          .play(audio, options.volume, combined)
          .then(() => {
            if (combined.aborted) return
            completed++
            if (bot && options.bots.some((b) => b.id === bot.id)) {
              last.set(bot.id, text.slice(0, 120))
              report('Speaking')
            }
          })
          .catch(() => {
            if (!combined.aborted) {
              failure = true
              controller.abort()
            }
          })
      }
      await played
      if (!combined.aborted) {
        orca.log('Playback complete · ' + completed + ' segments')
        report('Finished')
      }
    } catch (error) {
      if (!combined.aborted) throw error
    } finally {
      controller.abort()
      clearInterval(timer)
      await played
      active = ''
      if (failure) report('Audio output failed')
      else report(status)
    }
  }

  async function handle({ bot, kind, key, at, text, mail }: Notice) {
    if (mail && !options.mail) return
    if (!audible() || !Number.isFinite(at) || Date.now() - at > lifetime) return
    if (!(await mac.present(options.idle))) {
      report('Silent · locked, idle or unavailable')
      return
    }
    if (!options.bots.some((b) => b.id === bot.id) || !audible() || (mail && !options.mail)) return
    queue.add({
      key: bot.id + ':' + key,
      at,
      async run(signal) {
        if (!(await mac.present(options.idle))) {
          report('Silent · locked, idle or unavailable')
          return
        }
        signal.throwIfAborted()
        await speak(announcement(bot.name, kind, options.readReplies ? text : ''), signal, at, bot)
      }
    })
  }

  async function apply(action: Action) {
    if (action.type === 'skip') {
      queue.skip()
      report('Stopped')
    }
    if ((action.type === 'preview' || action.type === 'test') && audible()) {
      const bot = action.type === 'test' ? directory.find((b) => b.id === action.id) : undefined
      if (action.type === 'test' && !bot) throw Error('Refresh bots')
      const language = action.type === 'preview' && action.language === 'es' ? 'es' : 'en'
      const text = bot
        ? speaker(bot.name) + ' sounds like this.'
        : language === 'es'
          ? 'La voz está lista.'
          : 'Voice is ready.'
      const at = Date.now()
      queue.add({
        key: bot ? bot.id + ':test' : 'preview',
        at,
        async run(signal) {
          if (!(await mac.present(options.idle))) {
            report('Silent · locked, idle or unavailable')
            return
          }
          signal.throwIfAborted()
          await speak([{ text, language }], signal, at, bot)
        }
      })
    }
    if (action.type === 'toggle' || action.type === 'update') {
      if (action.type === 'toggle') {
        const current = options.bots.filter((b) => b.id !== action.id)
        if (current.length === options.bots.length) {
          const selected = directory.find((b) => b.id === action.id)
          if (!selected) throw new Error('Refresh bots')
          current.push(selected)
        }
        last.delete(action.id)
        queue.cancel(action.id + ':')
        options = { ...options, bots: current }
      } else {
        const before = options
        options = validate({ ...options, ...action.values, bots: options.bots })
        if (
          !audible() ||
          (before.readReplies && !options.readReplies) ||
          (before.mail && !options.mail)
        ) {
          last.clear()
          queue.cancel()
        }
      }
      observe()
      await orca.storage.set('options', options)
      report(audible() ? (active ? status : 'Ready') : 'Muted')
    }
    return state()
  }
  let pending = Promise.resolve()
  function action(input: Action) {
    const result = pending.then(() => apply(input))
    pending = result.then(
      () => {},
      () => {}
    )
    return result
  }
  orca.panels.handle('voice.present', () => mac.present(options.idle))
  orca.panels.handle('voice.state', state)
  orca.panels.handle('voice.bots', async () => {
    directory = await bots.list()
    return directory
  })
  orca.panels.handle('voice.action', action)
  orca.commands.register('voice.skip', async () => (await action({ type: 'skip' })).status)
  orca.commands.register(
    'voice.mute',
    async () => (await action({ type: 'update', values: { muted: !options.muted } })).status
  )
}
