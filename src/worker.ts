import { voices } from './piper/assets.mjs'
import { Bots, replyIssues, type ReplyIssue, type Notice, type Read } from './bots'
import type { OrcaWorkerApi } from 'orca/worker'
import { styles, defaults, type Bot, type Options, type Action, type State } from './protocol'
import { platform, type Platform } from './mac'
import { keepWarm, speech } from './engines'
import { account, validVoice } from './cloud'
import { installed } from './system'
import { release } from './piper/index.mjs'
import { speaker, announcement, type Sentence } from './text'
import { caretOffset } from './display'
import { lifetime, Queue, reasons, type Reason } from './queue'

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
    engine:
      input.engine === 'mac' || input.engine === 'piper' || input.engine === 'eleven'
        ? input.engine
        : defaults.engine,
    kokoroEn: styles.en.find((x) => x === input.kokoroEn) ?? defaults.kokoroEn,
    kokoroEs: styles.es.find((x) => x === input.kokoroEs) ?? defaults.kokoroEs,
    macEn: typeof input.macEn === 'string' ? input.macEn : '',
    macEs: typeof input.macEs === 'string' ? input.macEs : '',
    elevenEn: validVoice(input.elevenEn) ? input.elevenEn : '',
    elevenEs: validVoice(input.elevenEs) ? input.elevenEs : '',
    mail: input.mail === true,
    muted: input.muted === true,
    readReplies: input.readReplies !== false,
    volume: num(input.volume, 0, 100, defaults.volume),
    pauses: input.pauses === 'short' || input.pauses === 'long' ? input.pauses : defaults.pauses,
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

export async function start(orca: OrcaWorkerApi, mac: Platform, read?: Read, synthesize = speech) {
  const saved = ((await orca.storage.get('options')) ?? {}) as Partial<Options>
  // Preserve a previous Piper setup, including the user's selected rate.
  let options = validate(saved.engine === undefined && saved.en ? { ...saved, engine: 'piper' } : saved)
  if (saved.es && saved.es !== options.es) await orca.storage.set('options', options)
  let status = 'Ready'
  const skips: string[] = []
  const last = new Map<string, string>()
  let active = ''
  let reading: State['reading']
  let warning = ''
  const getKey = () => orca.secrets.get('elevenlabs')
  const state = () => ({
    warning,
    skips: [...skips],
    options,
    status,
    active,
    ...(reading ? { reading } : {}),
    last: Object.fromEntries(last)
  })
  function report(message: string) {
    status = message
    orca.panels.post('voice.changed', state())
  }

  // The trace contains only fixed categories and worker-local sequence
  // numbers. Never log a bot, chat ID, transcript, prompt or raw exception.
  function skipped(message: string) {
    skips.unshift(message)
    skips.length = Math.min(skips.length, 10)
    report(status)
  }
  const queue = new Queue(
    (event) => {
      orca.log(JSON.stringify(event))
      if (event.reason) {
        skipped('Skipped ' + event.kind + ' #' + event.sequence + ' · ' + reasons[event.reason])
      }
    },
    Date.now,
    () => mac.present(options.idle)
  )
  const bots = new Bots(
    handle,
    (issue) => {
      if (!issue) orca.log(JSON.stringify({ stage: 'retry', reason: 'unavailable' }))
      report(
        issue ? replyIssues[issue] : 'Bot unavailable. Refresh the bot list and check the connection.'
      )
    },
    read,
    (event) => {
      orca.log(JSON.stringify(event))
      if (event.stage === 'skipped' && (event.reason === 'expired' || event.reason === 'invalid'))
        skipped('Skipped reply · ' + reasons[event.reason])
    }
  )
  let directory: Bot[] = []
  let warming = new AbortController()
  let warmKey = ''
  const observe = () => {
    const enabled = options.muted || !options.volume ? [] : options.bots
    bots.reset(enabled)
    if (mac === platform) {
      const key = enabled.length
        ? JSON.stringify([options.engine, options.en, options.es, options.kokoroEn, options.kokoroEs])
        : ''
      if (key !== warmKey) {
        warmKey = key
        warming.abort()
        warming = new AbortController()
        if (enabled.length) void keepWarm(options, warming.signal)
        else if (!active) release()
      }
    }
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
    queue.cancel('shutdown')
    warming.abort()
    if (mac === platform) release()
  }
  const audible = () => !options.muted && options.volume > 0
  async function speak(
    parts: Iterable<Sentence>,
    signal: AbortSignal,
    at: number,
    bot?: Bot,
    reason?: ReplyIssue
  ): Promise<void | Reason> {
    warning = reason ? 'Short alert only. ' + replyIssues[reason] : ''
    if (warning) orca.log(warning)
    let completed = 0
    let stopped: Reason | undefined
    active = bot?.name || 'Preview'
    report('Preparing speech')
    const controller = new AbortController()
    const combined = AbortSignal.any([signal, controller.signal])
    let checking = false
    async function check() {
      if (!(await mac.present(options.idle).catch(() => false)) && !combined.aborted) {
        stopped = 'away'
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
    // Keep the voice choice stable but read the latest gain at playback
    // and speed at each new synthesis request.
    const settings = {
      ...options,
      get volume() {
        return options.volume
      },
      get speed() {
        return options.speed
      }
    }
    async function* checked() {
      let started = false
      for await (const { audio, text, pause } of synthesize(
        parts,
        settings,
        report,
        (s) => {
          warning = [warning, s].filter(Boolean).join(' ')
          report(status)
        },
        combined,
        getKey
      )) {
        await check()
        if (!started && Date.now() - at > lifetime) {
          stopped = 'expired'
          return
        }
        if (!audible()) {
          stopped = 'muted'
          return
        }
        started = true
        yield { audio, text, pause }
      }
    }
    try {
      await mac.play(
        checked(),
        settings,
        combined,
        (text) => {
          completed++
          if (text && bot && options.bots.some((b) => b.id === bot.id)) {
            last.set(bot.id, text.slice(0, 120))
          }
          if (text) reading = undefined
        },
        (text, fraction) => {
          const offset = caretOffset(text, fraction)
          if (status === 'Speaking') {
            if (!bot) return
            if (reading?.text === text) {
              if (reading.offset !== offset) {
                reading = { ...reading, offset }
                orca.panels.post('voice.cursor', { id: bot.id, offset })
              }
              return
            }
          }
          if (bot) reading = { id: bot.id, text, offset }
          report('Speaking')
        }
      )
      if (stopped) return stopped
      if (!completed) return 'empty'
      orca.log('Playback complete · ' + completed + ' segments')
      status = 'Finished'
    } catch (error) {
      if (!combined.aborted) throw error
      return stopped
    } finally {
      controller.abort()
      clearInterval(timer)
      reading = undefined
      active = ''
      if (mac === platform && (!options.bots.length || !audible())) release()
      report(status === 'Finished' ? status : 'Stopped')
    }
  }

  function handle({ bot, kind, at, text, mail, fallback }: Notice) {
    const reject =
      mail && !options.mail
        ? 'mail'
        : !audible()
          ? 'muted'
          : !options.bots.some((b) => b.id === bot.id)
            ? 'disabled'
            : undefined
    queue.add(
      {
        kind: fallback ? 'alert' : kind === 'done' ? 'reply' : kind,
        botId: bot.id,
        at,
        run(signal) {
          let reason = options.readReplies ? fallback : undefined
          const parts = announcement(bot.name, kind, options.readReplies ? text : '', () => {
            reason = 'filtered'
          })
          return speak(parts, signal, at, bot, reason)
        }
      },
      reject
    )
  }

  async function apply(action: Action) {
    if (action.type === 'skip') {
      reading = undefined
      queue.skip()
      report('Stopped')
    }
    if (action.type === 'preview' || action.type === 'test') {
      const bot = action.type === 'test' ? directory.find((b) => b.id === action.id) : undefined
      if (action.type === 'test' && !bot) throw Error('Refresh bots')
      const language = action.type === 'preview' && action.language === 'es' ? 'es' : 'en'
      const text = bot
        ? speaker(bot.name) + ' sounds like this.'
        : language === 'es'
          ? 'La voz está lista.'
          : 'Voice is ready.'
      const at = Date.now()
      queue.add(
        {
          kind: action.type,
          botId: bot?.id,
          at,
          run: (signal) => speak([{ text, language }], signal, at, bot)
        },
        audible() ? undefined : 'muted'
      )
    }
    if (action.type === 'toggle' || action.type === 'update') {
      const wasAudible = audible()
      if (action.type === 'toggle') {
        const current = options.bots.filter((b) => b.id !== action.id)
        if (current.length === options.bots.length) {
          const selected = directory.find((b) => b.id === action.id)
          if (!selected) throw new Error('Refresh bots')
          current.push(selected)
        }
        last.delete(action.id)
        if (current.length < options.bots.length) {
          if (reading?.id === action.id) reading = undefined
          queue.cancel('disabled', action.id)
        }
        options = { ...options, bots: current }
      } else {
        const before = options
        const updated = validate({ ...options, ...action.values, bots: options.bots })
        if (
          updated.engine === 'eleven' &&
          options.engine !== 'eleven' &&
          (!updated.elevenEn || !updated.elevenEs || !(await getKey()))
        )
          throw Error('Connect ElevenLabs first')
        if (updated.engine !== options.engine) warning = ''
        options = updated
        if (
          before.engine !== options.engine ||
          !audible() ||
          (before.readReplies && !options.readReplies) ||
          (before.mail && !options.mail)
        ) {
          reading = undefined
          last.clear()
          queue.cancel(audible() ? 'settings' : 'muted')
        }
      }
      // Dragging a fader must not restart polling on each input event.
      if (
        action.type === 'toggle' ||
        wasAudible !== audible() ||
        Object.keys(action.values).some((key) => key !== 'volume' && key !== 'speed')
      )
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
  orca.panels.handle('voice.system', installed)
  orca.panels.handle('voice.account', async () => account(await getKey()))
  orca.panels.handle('voice.present', () => mac.present(options.idle))
  orca.panels.handle('voice.state', state)
  orca.panels.handle('voice.avatar', ({ id }) => bots.picture(id))
  orca.panels.handle('voice.bots', async () => {
    directory = await bots.list()
    return directory
  })
  orca.panels.handle('voice.action', action)
  orca.commands.register('voice.skip', async () => (await action({ type: 'skip' })).status)
  orca.commands.register(
    'voice.mute',
    async () =>
      (
        await action({
          type: 'update',
          values: {
            muted: !options.muted && !!options.volume,
            volume: options.volume || defaults.volume
          }
        })
      ).status
  )
}
