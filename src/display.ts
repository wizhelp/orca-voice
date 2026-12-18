import type { Bot, State } from './protocol'
export function cards(enabled: Bot[], directory: Bot[]) {
  const rows = new Map(directory.map((b) => [b.id, b]))
  for (const bot of enabled) if (!rows.has(bot.id)) rows.set(bot.id, bot)
  return [...rows.values()].map((b) => ({
    ...b,
    on: enabled.some((x) => x.id === b.id),
    missing: !directory.some((x) => x.id === b.id)
  }))
}

export function header({ options: o, status, active }: State, present: boolean) {
  const muted = o.muted || !o.volume
  const title = muted
    ? 'Muted'
    : !present
      ? 'Away'
      : active
        ? status === 'Speaking'
          ? 'Speaking now'
          : 'Preparing'
        : 'Idle'
  const detail = muted
    ? o.volume
      ? 'All bots paused'
      : 'Volume at zero'
    : !present
      ? 'Playback paused'
      : active || (!o.bots.length ? 'Choose a bot' : o.readReplies ? 'Full replies' : 'Alerts only')
  const notice = /^(Ready|Speaking|Stopped|Muted|Finished|Preparing speech|Silent ·)/.test(status)
    ? ''
    : status
  return { title, detail, notice, color: muted ? 'red' : !present ? 'gold' : active ? 'blue' : 'green' }
}

export function nextTab(current: string | null, clicked?: string) {
  return clicked && clicked !== current ? clicked : null
}

// Snap estimated audio progress to a word boundary. Offsets refer to
// the original UTF-16 string, including punctuation and repeated spaces.
export function caretOffset(text: string, fraction: number) {
  if (fraction >= 1) return text.length
  const position = text.length * fraction
  let offset = 0
  for (const word of text.matchAll(/\S+/gu)) {
    if (word.index > position) break
    offset = word.index
  }
  return offset
}
