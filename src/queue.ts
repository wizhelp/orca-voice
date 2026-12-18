export type Job = { key: string; at: number; run: (signal: AbortSignal) => Promise<void> }
export const lifetime = 90_000

export class Queue {
  private pending: Job[] = []
  private active?: { key: string; controller: AbortController }
  constructor(
    private error: () => void,
    private now = Date.now
  ) {}

  add(job: Job) {
    if (this.now() - job.at > lifetime) return
    this.pending = this.pending.filter((x) => x.key !== job.key).slice(-7)
    this.pending.push(job)
    if (!this.active) void this.drain()
  }
  cancel(key?: string) {
    this.pending = this.pending.filter((x) => key !== undefined && !x.key.startsWith(key))
    if (key === undefined || this.active?.key.startsWith(key)) this.skip()
  }
  skip() {
    this.active?.controller.abort()
  }

  private async drain() {
    while (this.pending.length) {
      const job = this.pending.shift()!
      if (this.now() - job.at > lifetime) continue
      const controller = new AbortController()
      this.active = { key: job.key, controller }
      try {
        await job.run(controller.signal)
      } catch {
        if (!controller.signal.aborted) this.error()
      } finally {
        this.active = undefined
      }
    }
  }
}
