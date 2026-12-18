import {
  atom,
  Badge,
  Button,
  Heading,
  IconButton,
  plugin,
  read,
  Row,
  Select,
  Separator,
  set,
  Slider,
  Stack,
  Switch,
  Text,
  type PanelContext
} from 'orca'
import type { Action, Bot, Options, State } from './protocol'

const data = atom<State | null>(null)
const bots = atom<Bot[] | null>(null)
const message = atom('')
async function refresh() {
  set(message, 'Looking for bots…')
  try {
    const list = await plugin.request('voice.bots')
    set(bots, list)
    set(message, list.length ? '' : 'No reachable bots.')
  } catch {
    set(message, 'Could not list bots. Check the local Orca CLI.')
  }
}
async function send(input: Action) {
  try {
    set(data, await plugin.request('voice.action', input))
    set(message, '')
  } catch {
    set(message, 'Unable to apply this change. Refresh bots and try again.')
  }
}
const change = (values: Partial<Options>) => send({ type: 'update', values })
export function setup(ctx: PanelContext) {
  ctx.subscriptions.push(plugin.on('voice.changed', (value) => set(data, value)))
  void plugin
    .request('voice.state')
    .then((value) => set(data, value))
    .catch(() => set(message, 'Voice is unavailable.'))
}
export default function Panel() {
  const state = read(data)
  if (!state) return <Text>{read(message) || 'Loading voices…'}</Text>
  const { options: o, status } = state
  const rows = [...o.bots, ...(read(bots) ?? []).filter((b) => !o.bots.some((c) => c.id === b.id))]
  return (
    <Stack gap="md">
      <Row justify="between">
        <Heading>Voice</Heading>
        <Badge tone="accent">{o.muted ? 'Muted' : o.bots.length + ' on'}</Badge>
      </Row>
      <Row justify="between">
        <Switch label="Mute all" checked={o.muted} onChange={(muted) => change({ muted })} />
        <Button icon="stop" onPress={() => send({ type: 'skip' })}>
          Skip
        </Button>
      </Row>
      <Text muted size="sm">
        {read(message) || status}
      </Text>
      <Separator />
      <Row justify="between">
        <Heading level={2}>Orca bots</Heading>
        <IconButton icon="refresh" label="Refresh bots" onPress={refresh} />
      </Row>
      <Text size="xs" muted>
        Each switch covers Home and all open chats for that bot. Paired bots use their Orca connection.
      </Text>
      {!read(bots) && (
        <Button icon="search" onPress={refresh}>
          List bots
        </Button>
      )}
      {rows.map((bot, i) => (
        <Switch
          key={bot.id}
          label={bot.name + (bot.paired ? ' · Paired' : '')}
          checked={i < o.bots.length}
          onChange={() => send({ type: 'toggle', id: bot.id })}
        />
      ))}
      <Switch
        label="Read full replies"
        checked={o.readReplies}
        onChange={(readReplies) => change({ readReplies })}
      />
      <Text muted size="xs">
        Turn off for status alerts only. Avoid sensitive chats.
      </Text>
      <Separator />
      <Heading level={2}>Local speech</Heading>
      <Select
        label="English"
        value={o.en}
        options={[
          { value: 'en_US-ljspeech-high', label: 'US · LJ Speech · High' },
          { value: 'en_GB-cori-high', label: 'UK · Cori · High' },
          { value: 'en_US-kristin-medium', label: 'US · Kristin · Medium' },
          { value: 'en_US-ljspeech-medium', label: 'US · LJ Speech · Medium' }
        ]}
        onChange={(en) => change({ en })}
      />
      <Select
        label="Spanish"
        value={o.es}
        options={[
          { value: 'es_ES-davefx-medium', label: 'Spain · DaveFX · Medium' },
          { value: 'es_MX-claude-high', label: 'Mexico · Claude · High' },
          { value: 'es_MX-ald-medium', label: 'Mexico · ALD · Medium' }
        ]}
        onChange={(es) => change({ es })}
      />
      <Row wrap>
        <Button disabled={o.muted} icon="play" onPress={() => send({ type: 'preview', language: 'en' })}>
          English
        </Button>
        <Button disabled={o.muted} icon="play" onPress={() => send({ type: 'preview', language: 'es' })}>
          Español
        </Button>
      </Row>
      <Text size="xs" muted>
        First play downloads the engine and selected voice.
      </Text>
      <Slider
        label="Volume (%)"
        min={0}
        max={100}
        step={5}
        value={o.volume}
        showValue
        onChange={(volume) => change({ volume })}
      />
      <Slider
        label="Speed (%)"
        min={60}
        max={160}
        step={5}
        value={o.speed}
        showValue
        onChange={(speed) => change({ speed })}
      />
      <Select
        label="Stay silent after"
        value={String(o.idle)}
        options={[
          { value: '30', label: '30 seconds idle' },
          { value: '60', label: '1 minute idle' },
          { value: '300', label: '5 minutes idle' },
          { value: '900', label: '15 minutes idle' }
        ]}
        onChange={(v) => change({ idle: Number(v) })}
      />
    </Stack>
  )
}
