import { test, assert } from 'orca/testing'
import { cards, header } from './display'
import { defaults } from './protocol'
test('the directory keeps its order and offline selections can be switched off', () => {
  const builder = { name: 'Builder', id: 'a', paired: false }
  const other = { name: 'Reviewer', id: 'b', paired: true }
  assert.deepEqual(
    cards([other], [builder, other]).map((b) => b.on),
    [false, true]
  )
  assert.deepEqual(cards([other], []), [{ ...other, on: true, missing: true }])
})
test('mute and presence take precedence over a playing bot', () => {
  const state = { options: defaults, last: {}, status: 'Speaking', active: 'Builder' }
  assert.equal(header(state, true).title, 'Speaking now')
  assert.equal(header({ ...state, active: '' }, true).title, 'Idle')
  assert.equal(header(state, false).title, 'Away')
  assert.equal(header({ ...state, options: { ...defaults, volume: 0 } }, true).title, 'Muted')
  assert.equal(header({ ...state, options: { ...defaults, muted: true } }, false).title, 'Muted')
})
