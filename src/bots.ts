import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { avatar } from './avatar'
import type { Bot } from './protocol'
import { lifetime } from './queue'

type Row = { id: string; name: string; server?: { on: string }; client?: unknown; chats?: unknown }
type Target = Bot & { environment: string }
type Chat = {
  id: string
  closed: boolean
  lastActivityAt: number
  lastAsked?: string
  lastSaid?: string
}
type Item = {
  uid: string
  number: number
  updatedAt: number
  owner: { botId: string }
  question?: unknown
}
type Entry = { kind: string; role?: string; text?: string }
type Transcript = { kind: string; orcaSessionId: string; state: string; entries: Entry[] }
export type Notice = {
  kind: 'done' | 'waiting' | 'blocked' | 'item'
  bot: Bot
  key: string
  at: number
  text: string
  mail?: boolean
}

const executable = '/Applications/Orca.app/Contents/Resources/bin/orca'
const valid = (id: string) => /^[a-f0-9-]{36}$/i.test(id)
export type Read = (environment: string, ...args: string[]) => Promise<any>
const read: Read = async (environment, ...args) => {
  const { stdout } = await promisify(execFile)(
    executable,
    [...args, '--environment', environment, '--json'],
    {
      timeout: 10000,
      maxBuffer: 8 * 1024 * 1024
    }
  ).catch(() => {
    throw Error('Orca unavailable')
  })
  const result = JSON.parse(stdout)
  if (!result.ok) throw Error('Read failed')
  return result.result
}

export function targets(rows: Row[]): Target[] {
  return rows.flatMap((row) => {
    // Connecting clients without an addressable environment cannot be queried.
    if (
      !valid(row.id) ||
      !row.name ||
      row.name.startsWith('-') ||
      row.client ||
      (!row.server && !row.chats) ||
      rows.filter((r) => r.id === row.id).length !== 1
    )
      return []
    const environment = row.server ? row.server.on : 'local'
    if (!environment || environment.startsWith('-')) return []
    return [{ id: row.id, name: row.name, paired: !!row.server, environment }]
  })
}

const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const compact = (s: string) => s.replace(/\s+/g, ' ').trim()
function isMail(prompt: string) {
  return /^(?:─+ From:|\[Agent mail|<orchestration)/i.test(prompt.trim())
}

export function answerText(chat: Chat, data: Transcript, includeMail = false) {
  if (data.kind !== 'chat' || data.orcaSessionId !== chat.id || data.state !== 'done') return ''
  const messages = data.entries.filter((e) => e.kind === 'message')
  const last = messages.at(-1)
  if (last?.role !== 'assistant' || !last.text?.trim() || last.text.trim() === 'NO_REPLY') return ''
  const asked = messages.reverse().find((e) => e.role === 'user')?.text
  // Mail also has role=user. Only the assistant's final text is eligible.
  if (!asked || /^(?:\[automati|\[Orca|<system)/i.test(asked.trim()) || (!includeMail && isMail(asked)))
    return ''
  if (chat.lastAsked && !compact(asked).startsWith(compact(chat.lastAsked).slice(0, 120))) return ''
  // lastSaid can be missing or still refer to a previous turn.
  return last.text
}

type Cursor = {
  activity: number
  summary: string
  pending: boolean
  alerted: boolean
  turn?: string
}

// Keep hashes and timestamps only between polls. The first snapshot of a
// bot is a baseline. No historical replies or existing items are announced.
export class Snapshot {
  private known = new Map<string, Cursor>()
  private items = new Set<string>()
  private initialized = false
  private since = Date.now()
  constructor(
    private bot: Bot,
    private call: Read,
    private notify: (notice: Notice) => void
  ) {}
  async poll(environment: string) {
    const bot = this.bot
    const args = ['--bot', bot.name]
    // Validate the name against the selected immutable id on every poll.
    const board = await this.call(
      environment,
      'bot',
      'item',
      'list',
      ...args,
      '--status',
      'needs-you',
      '--limit',
      '100'
    )
    if (board.botId !== bot.id) throw Error('Bot identity changed')
    const data = await this.call(environment, 'bot', 'chats', ...args)
    if (data.bot !== bot.name) throw Error('Bot name mismatch')
    const items = new Set<string>()
    for (const item of board.items as Item[]) {
      if (item.owner?.botId !== bot.id || !item.uid) continue
      items.add(item.uid)
      if (this.initialized && !this.items.has(item.uid) && item.updatedAt >= this.since) {
        const question = item.question
        const text =
          typeof question === 'string'
            ? question
            : question &&
                typeof question === 'object' &&
                'question' in question &&
                typeof question.question === 'string'
              ? question.question
              : ''
        this.notify({ bot, kind: 'item', key: 'item:' + item.uid, at: item.updatedAt, text })
      }
    }
    this.items = items
    for (const chat of data.chats as Chat[]) {
      if (chat.closed || !valid(chat.id)) continue
      const summary = digest([chat.lastAsked, chat.lastSaid].join('\n'))
      const previous = this.known.get(chat.id)
      const changed =
        !previous || previous.activity !== chat.lastActivityAt || previous.summary !== summary
      if (!changed && !previous.pending) continue
      const cursor: Cursor = {
        activity: chat.lastActivityAt,
        summary,
        pending: false,
        alerted: !!previous?.pending && previous.alerted,
        turn: previous?.turn
      }
      this.known.set(chat.id, cursor)
      if (
        !this.initialized ||
        !Number.isFinite(cursor.activity) ||
        cursor.activity < this.since ||
        Date.now() - cursor.activity > lifetime
      )
        continue
      // The chat index and history are separate reads. Keep retrying incomplete
      // history, even when the preview does not change again.
      cursor.pending = true
      const session = 'orca_session_id:' + chat.id
      const result = (await this.call(
        environment,
        'agent',
        'read',
        session,
        '--limit',
        '100'
      )) as Transcript
      if (result.orcaSessionId !== chat.id || result.kind !== 'chat') {
        cursor.pending = false
        continue
      }
      if (result.state === 'working') {
        if (cursor.alerted) continue
        const show = await this.call(environment, 'agent', 'show', session)
        const place = show?.places?.find?.(
          (p: Transcript) => p.kind === 'chat' && p.orcaSessionId === chat.id
        )
        if (place?.state !== 'waiting' && place?.state !== 'blocked') continue
        cursor.alerted = true
        this.notify({ bot, kind: place.state, key: chat.id, at: cursor.activity, text: '' })
        continue
      }
      if (result.state !== 'done') continue
      const asked = [...result.entries]
        .reverse()
        .find((e) => e.kind === 'message' && e.role === 'user')?.text
      if (chat.lastAsked && asked && !compact(asked).startsWith(compact(chat.lastAsked).slice(0, 120)))
        continue
      const text = answerText(chat, result, true)
      cursor.pending = false
      if (!text || !asked) continue
      const turn = digest(JSON.stringify([asked, text]))
      if (cursor.turn === turn) continue
      cursor.turn = turn
      this.notify({
        bot,
        kind: text.length <= 125 && /^[^.!?]+\?$/.test(text.trim()) ? 'waiting' : 'done',
        key: chat.id,
        at: cursor.activity,
        text,
        mail: isMail(asked)
      })
    }
    this.initialized = true
  }
}

export class Bots {
  private directory: Target[] = []
  private observers = new Map<string, Snapshot>()
  private busy = false
  private timer?: ReturnType<typeof setInterval>
  constructor(
    private notify: (notice: Notice) => void,
    private unavailable: () => void,
    private call: Read = read
  ) {}
  async list(): Promise<Bot[]> {
    this.directory = targets((await this.call('local', 'bot', 'list')).bots)
    return this.directory.map(({ id, name, paired }) => ({ id, name, paired }))
  }
  async picture(id: string) {
    const bot = this.directory.find((row) => row.id === id)
    if (!bot) return null
    const assets = join(dirname(executable), '..', 'app.asar.unpacked', 'out', 'renderer', 'assets')
    return avatar(bot, assets)
  }
  reset(bots: Bot[]) {
    clearInterval(this.timer)
    for (const id of this.observers.keys())
      if (!bots.some((b) => b.id === id)) this.observers.delete(id)
    if (!bots.length) return
    for (const bot of bots) {
      if (this.observers.has(bot.id)) continue
      const observer = new Snapshot(bot, this.call, (n) => {
        if (this.observers.get(bot.id) === observer) this.notify(n)
      })
      this.observers.set(bot.id, observer)
    }
    const poll = async () => {
      if (this.busy) return
      this.busy = true
      try {
        if (!this.directory.length) await this.list()
        await Promise.all(
          [...this.observers.entries()].map(async ([id, observer]) => {
            try {
              const target = this.directory.find((b) => b.id === id)
              if (!target) throw Error('Bot unavailable')
              await observer.poll(target.environment)
            } catch {
              if (this.observers.has(id)) this.unavailable()
            }
          })
        )
      } catch {
        this.unavailable()
      } finally {
        this.busy = false
      }
    }
    void poll()
    this.timer = setInterval(poll, 5000)
  }
}
