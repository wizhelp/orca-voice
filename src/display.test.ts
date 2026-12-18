import { readFileSync } from 'node:fs'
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

const panel = readFileSync(new URL('./panel.html', import.meta.url), 'utf8')
test('the three settings disclosures start closed with labelled sections above the bot list', () => {
  const nav = panel.match(/<nav\b[^>]*>([\s\S]+?)<\/nav>/)?.[1] ?? ''
  const buttons = nav.match(/<button\b[^>]*>/g) ?? []
  assert.equal(buttons.length, 3)
  for (const id of ['voice', 'alerts', 'away']) {
    const trigger = buttons.find((button) => button.includes('aria-controls="' + id + '"'))
    assert(trigger && trigger.includes('aria-expanded="false"') && trigger.includes('aria-label='))
    const section = panel.match(new RegExp('<section[^>]*aria-labelledby="show-' + id + '"[^>]*>'))?.[0]
    assert(section && section.includes('hidden') && section.includes('id="' + id + '"'))
    assert(panel.indexOf(section) < panel.indexOf('id="bots"'))
  }
})
test('bot and language tests have icon-only buttons with both a tooltip and accessible name', () => {
  const play = panel.match(/<button\b[^>]*class="play"[^>]*>[\s\S]*?<\/button>/g) ?? []
  assert.equal(play.length, 3)
  for (const button of play) {
    assert(button.includes('title="Play a test"') && button.includes('aria-label="Play a test"'))
    assert(button.includes('data-icon="play"'))
    assert.equal(button.replace(/<[^>]+>/g, '').trim(), '')
  }
})
