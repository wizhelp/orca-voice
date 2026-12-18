import { assert, mockHost, mount, test } from 'orca/testing'
import { defaults, type Action } from './protocol'
import * as panel from './panel'

test('sidebar discovers bots on demand, toggles the chosen bot and exposes skip and mute', async () => {
  const actions: Action[] = []
  const bot = { id: 'demo', name: 'Builder', paired: false }
  const state = { options: defaults, status: 'Ready' }
  const host = mockHost({
    requests: {
      'voice.state': () => state,
      'voice.bots': () => [bot],
      'voice.action': (action) => {
        actions.push(action)
        if (action.type === 'toggle') state.options = { ...defaults, bots: [bot] }
        return state
      }
    }
  })
  const view = await mount(panel, { host })
  await view.press({ text: 'List bots' })
  await view.toggle({ label: 'Builder' })
  await view.press({ text: 'Skip' })
  await view.toggle({ label: 'Mute all' })
  assert.deepEqual(actions, [
    { type: 'toggle', id: 'demo' },
    { type: 'skip' },
    { type: 'update', values: { muted: true } }
  ])
  assert.deepEqual(view.errors, [])
  await view.unmount()
})
