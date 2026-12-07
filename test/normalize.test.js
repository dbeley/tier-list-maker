import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeState, normalizeItems, prettifyTitle } from '../src/lib/normalize.js'

test('invalid input falls back to the default tiers', () => {
  for (const input of [null, undefined, 42, 'nope', {}, { tiers: [] }]) {
    const state = normalizeState(input)
    assert.equal(state.tiers.length, 6)
    assert.equal(state.title, 'My Tier List')
    assert.deepEqual(state.unranked, [])
  }
})

test('items without a name are dropped', () => {
  const items = normalizeItems([{ name: '' }, { name: '   ' }, null, { name: 'Ubuntu' }])
  assert.equal(items.length, 1)
  assert.equal(items[0].name, 'Ubuntu')
})

test('missing ids are generated, duplicates replaced', () => {
  const items = normalizeItems([{ id: 'x', name: 'A' }, { id: 'x', name: 'B' }, { name: 'C' }])
  const ids = items.map((i) => i.id)
  assert.equal(new Set(ids).size, 3)
})

test('an item cannot appear in two tiers', () => {
  const state = normalizeState({
    tiers: [
      { id: 's', name: 'S', color: '#ff0000', items: [{ id: 'dup', name: 'Ubuntu' }] },
      { id: 'a', name: 'A', color: '#00ff00', items: [{ id: 'dup', name: 'Ubuntu' }] },
    ],
    unranked: [{ id: 'dup', name: 'Ubuntu' }],
  })
  assert.equal(state.tiers[0].items.length, 1)
  assert.equal(state.tiers[1].items.length, 0)
  assert.equal(state.unranked.length, 0)
})

test('bad colours fall back, valid ones survive', () => {
  const state = normalizeState({
    tiers: [
      { id: 's', name: 'S', color: 'red' },
      { id: 'a', name: 'A', color: '#123ABC' },
    ],
  })
  assert.equal(state.tiers[0].color, '#888888')
  assert.equal(state.tiers[1].color, '#123ABC')
})

test('non-http image urls are discarded', () => {
  const [item] = normalizeItems([{ name: 'X', imageUrl: 'javascript:alert(1)', thumbnail: 'https://ok.test/a.png' }])
  assert.equal(item.imageUrl, null)
  assert.equal(item.thumbnail, 'https://ok.test/a.png')
})

test('identical items are deduplicated', () => {
  const items = normalizeItems([
    { name: 'Ubuntu', thumbnail: 'https://a.test/u.png' },
    { name: 'ubuntu', thumbnail: 'https://a.test/u.png' },
  ])
  assert.equal(items.length, 1)
})

test('prettifyTitle cleans Wikimedia filenames', () => {
  assert.equal(prettifyTitle('File:Pop!_OS_logo.svg'), 'Pop! OS')
  assert.equal(prettifyTitle('File:Arch_Linux_logo_(2023).png'), 'Arch Linux')
  assert.equal(prettifyTitle('File:Debian_logo.png'), 'Debian')
})
