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
export const replyIssues = {
  filtered: 'No speakable text remained after privacy and code filtering.',
  unconfirmed: 'Orca has not confirmed that the reply is complete.',
  failed: 'Orca could not retrieve the chat history. Check the connection.',
  incomplete: 'The completed chat history did not include the full reply.',
  mismatched: 'The chat history did not match the current session or prompt.'
}
export type ReplyIssue = keyof typeof replyIssues

export type Notice = {
  fallback?: ReplyIssue
  kind: 'done' | 'waiting' | 'blocked' | 'item'
  bot: Bot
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

// A worker completion wakes the coordinator to finish its answer to the
// owner. Only accept that final answer when it appears in the bot index.
// Ordinary agent messages (including status and handoff) stay opt-in.
function workerCompletion(prompt: string) {
  return /^─+ From:[^\r\n]*\(worker_done\)[ \t]*─+\r?\n/i.test(prompt.trim())
}

function excluded(prompt: string) {
  return /^(?:\[automati|\[Orca|<system)/i.test(prompt.trim())
}

// Keep deliberately silent turns separate from incomplete history. A preview
// can lag behind, so the actual speech must always come from the transcript.
function completedTurn(chat: Chat, data: Transcript) {
  if (!Array.isArray(data.entries)) return 'incomplete'
  const messages = data.entries.filter((e) => e.kind === 'message')
  const last = messages.at(-1)
  if (last?.text?.trim() === 'NO_REPLY') return null
  const asked = messages.reverse().find((e) => e.role === 'user')?.text
  if (asked && excluded(asked)) return null
  if (chat.lastAsked && asked && !compact(asked).startsWith(compact(chat.lastAsked).slice(0, 120)))
    return 'mismatched'
  if (last?.role === 'system') return null
  if (!asked || last?.role !== 'assistant' || !last.text?.trim()) return 'incomplete'
  const completion = workerCompletion(asked)
  if (completion) {
    const preview = compact(chat.lastSaid || '').slice(0, 120)
    if (!preview || !compact(last.text).startsWith(preview)) return 'incomplete'
  }
  return { asked, text: last.text, mail: isMail(asked) && !completion }
}

export function answerText(chat: Chat, data: Transcript, includeMail = false) {
  if (data.kind !== 'chat' || data.orcaSessionId !== chat.id || data.state !== 'done') return ''
  const turn = completedTurn(chat, data)
  if (!turn || typeof turn === 'string' || (!includeMail && turn.mail)) return ''
  return turn.text
}

type Cursor = {
  activity: number
  summary: string
  preview: string
  freshPreview: boolean
  failures: number
  pending: boolean
  alerted: boolean
  fallback: boolean
  turn?: string
}

export type PollDecision = {
  stage: 'retry' | 'ignored' | 'skipped'
  reason:
    ReplyIssue | 'expired' | 'invalid' | 'duplicate' | 'silent' | 'working' | 'baseline' | 'unavailable'
}
type Trace = (decision: PollDecision) => void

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
    private notify: (notice: Notice) => void,
    private problem: (issue: ReplyIssue) => void = () => {},
    private trace: Trace = () => {}
  ) {}

  private async place(environment: string, chat: Chat) {
    const show = await this.call(environment, 'agent', 'show', 'orca_session_id:' + chat.id)
    return show?.places?.find?.((p: Transcript) => p.kind === 'chat' && p.orcaSessionId === chat.id)
      ?.state
  }

  private async missing(
    environment: string,
    chat: Chat,
    cursor: Cursor,
    issue: Exclude<ReplyIssue, 'filtered'>
  ) {
    // Give the transcript time to catch up with the index. Don't read a
    // possibly stale or truncated preview aloud, even as a last resort.
    this.trace({ stage: 'retry', reason: issue })
    if (++cursor.failures !== 3 || cursor.fallback) return
    const asked = chat.lastAsked?.trim()
    const said = chat.lastSaid?.trim()
    if (
      (issue === 'incomplete' || issue === 'failed') &&
      cursor.freshPreview &&
      asked &&
      !excluded(asked) &&
      said &&
      said !== 'NO_REPLY' &&
      (issue === 'incomplete' ||
        (await this.place(environment, chat).catch(() => undefined)) === 'done')
    ) {
      // A short fallback is an alert, not proof the full reply arrived.
      // Continue retrying this turn until the freshness window closes.
      cursor.fallback = true
      this.notify({
        bot: this.bot,
        kind: 'done',
        at: cursor.activity,
        text: '',
        mail: isMail(asked),
        fallback: issue
      })
    } else {
      this.problem(issue)
    }
  }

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
      if (
        this.initialized &&
        !this.items.has(item.uid) &&
        (!Number.isFinite(item.updatedAt) || item.updatedAt >= this.since)
      ) {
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
        this.notify({ bot, kind: 'item', at: item.updatedAt, text })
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
      const preview = digest(chat.lastSaid || '')
      const retrying = previous?.pending && previous.summary === summary
      const cursor: Cursor = {
        preview,
        freshPreview: retrying
          ? previous.freshPreview
          : this.initialized && preview !== previous?.preview,
        failures: retrying ? previous.failures : 0,
        activity: chat.lastActivityAt,
        summary,
        pending: false,
        alerted: !!previous?.pending && previous.alerted,
        fallback: !!previous?.pending && previous.fallback,
        turn: previous?.turn
      }
      this.known.set(chat.id, cursor)
      if (!this.initialized || cursor.activity < this.since) {
        if (this.initialized) this.trace({ stage: 'ignored', reason: 'baseline' })
        continue
      }
      if (!Number.isFinite(cursor.activity) || Date.now() - cursor.activity > lifetime) {
        this.trace({
          stage: 'skipped',
          reason: Number.isFinite(cursor.activity) ? 'expired' : 'invalid'
        })
        continue
      }
      // The chat index and history are separate reads. Keep retrying incomplete
      // history, even when the preview does not change again.
      cursor.pending = true
      const session = 'orca_session_id:' + chat.id
      const result: Transcript | undefined = await this.call(
        environment,
        'agent',
        'read',
        session,
        '--limit',
        '100'
      ).catch(() => undefined)
      if (!result) {
        await this.missing(environment, chat, cursor, 'failed')
        continue
      }
      if (result.orcaSessionId !== chat.id || result.kind !== 'chat') {
        await this.missing(environment, chat, cursor, 'mismatched')
        continue
      }
      if (result.state === 'working') {
        cursor.failures = 0
        this.trace({ stage: 'retry', reason: 'working' })
        if (cursor.alerted) continue
        const place = await this.place(environment, chat).catch(() => {
          this.trace({ stage: 'retry', reason: 'unavailable' })
        })
        if (place !== 'waiting' && place !== 'blocked') continue
        cursor.alerted = true
        this.notify({ bot, kind: place, at: cursor.activity, text: '' })
        continue
      }
      if (result.state !== 'done') {
        await this.missing(environment, chat, cursor, 'unconfirmed')
        continue
      }
      const reply = completedTurn(chat, result)
      if (typeof reply === 'string') {
        await this.missing(environment, chat, cursor, reply)
        continue
      }
      cursor.pending = false
      if (!reply) {
        this.trace({ stage: 'ignored', reason: 'silent' })
        continue
      }
      const { asked, text, mail } = reply
      const turn = digest(JSON.stringify([asked, text]))
      if (cursor.turn === turn) {
        // A newly changed index can arrive before history advances. A
        // repeated old answer must not consume the new observation.
        const preview = compact(chat.lastSaid || '').slice(0, 120)
        cursor.pending = !!preview && !compact(text).startsWith(preview)
        this.trace({ stage: cursor.pending ? 'retry' : 'ignored', reason: 'duplicate' })
        continue
      }
      cursor.turn = turn
      this.notify({
        bot,
        kind: text.length <= 125 && /^[^.!?]+\?$/.test(text.trim()) ? 'waiting' : 'done',
        at: cursor.activity,
        text,
        mail
      })
    }
    if (!this.initialized) this.trace({ stage: 'ignored', reason: 'baseline' })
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
    private unavailable: (issue?: ReplyIssue) => void,
    private call: Read = read,
    private trace: Trace = () => {}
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
      const observer = new Snapshot(
        bot,
        this.call,
        (n) => {
          if (this.observers.get(bot.id) === observer) this.notify(n)
        },
        (issue) => {
          if (this.observers.get(bot.id) === observer) this.unavailable(issue)
        },
        (decision) => {
          if (this.observers.get(bot.id) === observer) this.trace(decision)
        }
      )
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
