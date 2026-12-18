export const lifetime = 90_000
export const reasons = {
  expired: 'older than 90 seconds',
  invalid: 'invalid event time',
  away: 'locked, idle or presence unavailable',
  disabled: 'bot switched off',
  muted: 'muted',
  settings: 'speech settings changed',
  mail: 'agent mail replies are off',
  skip: 'user request',
  shutdown: 'worker stopping',
  playback: 'speech failed, check the engine and audio output',
  empty: 'no audio produced'
}
export type Reason = keyof typeof reasons
export type Job = {
  kind: 'item' | 'alert' | 'waiting' | 'blocked' | 'reply' | 'preview' | 'test'
  botId?: string
  at: number
  run: (signal: AbortSignal) => Promise<void | Reason>
}
type Entry = Job & { sequence: number; present?: Promise<boolean> }
export type Decision = {
  sequence: number
  kind: Job['kind']
  stage: 'detected' | 'queued' | 'started' | 'finished' | 'skipped'
  reason?: Reason
}

// Snapshot owns deduplication. Never use a chat or bot as a replacement key.
// Reserve a FIFO position synchronously, before any asynchronous presence check.
export class Queue {
  private pending: Entry[] = []
  private active?: { entry: Entry; controller: AbortController }
  private sequence = 0

  constructor(
    private notify: (decision: Decision) => void,
    private now = Date.now,
    private present?: () => Promise<boolean>
  ) {}

  private emit({ sequence, kind }: Entry, stage: Decision['stage'], reason?: Reason) {
    this.notify({ sequence, kind, stage, ...(reason ? { reason } : {}) })
  }

  private async inUse() {
    try {
      return await this.present!()
    } catch {
      return false
    }
  }

  add(job: Job, reject?: Reason) {
    const entry: Entry = { ...job, sequence: ++this.sequence }
    this.emit(entry, 'detected')
    if (!Number.isFinite(job.at)) reject = 'invalid'
    else if (this.now() - job.at > lifetime) reject = 'expired'
    if (reject) return this.emit(entry, 'skipped', reject)
    if (this.present) entry.present = this.inUse()
    this.pending.push(entry)
    this.emit(entry, 'queued')
    if (!this.active) void this.drain()
  }

  cancel(reason: Reason, botId?: string) {
    const matches = (entry: Entry) => botId === undefined || entry.botId === botId
    this.pending = this.pending.filter((entry) => {
      if (!matches(entry)) return true
      this.emit(entry, 'skipped', reason)
      return false
    })
    if (this.active && matches(this.active.entry)) this.skip(reason)
  }

  skip(reason: Reason = 'skip') {
    this.active?.controller.abort(reason)
  }

  private async drain() {
    while (this.pending.length) {
      const entry = this.pending.shift()!
      const controller = new AbortController()
      const { signal } = controller
      this.active = { entry, controller }
      let reason: Reason | void = undefined
      try {
        // Never replay something detected while away, even if the user
        // has returned by the time the previous announcement finishes.
        if (entry.present && (!(await entry.present) || !(await this.inUse()))) reason = 'away'
        else if (this.now() - entry.at > lifetime) reason = 'expired'
        else if (!signal.aborted) {
          this.emit(entry, 'started')
          reason = await entry.run(signal)
        }
      } catch {
        reason = 'playback'
      } finally {
        if (signal.aborted) reason = signal.reason
        this.active = undefined
        if (reason) this.emit(entry, 'skipped', reason)
        else this.emit(entry, 'finished')
      }
    }
  }
}
