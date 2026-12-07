import test from 'node:test'
import assert from 'node:assert/strict'
import { parseItemList } from '../src/lib/api/llmParse.js'

test('parses the requested JSON shape', () => {
  const items = parseItemList('{"items":[{"name":"Ubuntu","query":"ubuntu"},{"name":"Debian","query":"debian"}]}')
  assert.deepEqual(items, [
    { name: 'Ubuntu', query: 'ubuntu' },
    { name: 'Debian', query: 'debian' },
  ])
})

test('ignores markdown fences', () => {
  const items = parseItemList('```json\n{"items":[{"name":"Arch Linux"}]}\n```')
  assert.equal(items.length, 1)
  assert.equal(items[0].name, 'Arch Linux')
  assert.equal(items[0].query, 'Arch Linux')
})

test('accepts a bare array of strings', () => {
  const items = parseItemList('["Ubuntu", "Debian", "Fedora"]')
  assert.deepEqual(items.map((i) => i.name), ['Ubuntu', 'Debian', 'Fedora'])
})

test('falls back to numbered / bulleted lines', () => {
  const items = parseItemList('1. Ubuntu\n2. Debian\n- Fedora Linux\n* openSUSE')
  assert.deepEqual(items.map((i) => i.name), ['Ubuntu', 'Debian', 'Fedora Linux', 'openSUSE'])
})

test('recovers JSON embedded in prose', () => {
  const items = parseItemList('Sure! Here is your list:\n{"items":["NixOS","Gentoo"]}\nEnjoy.')
  assert.deepEqual(items.map((i) => i.name), ['NixOS', 'Gentoo'])
})

test('deduplicates case-insensitively', () => {
  const items = parseItemList('["Ubuntu","ubuntu","UBUNTU"]')
  assert.equal(items.length, 1)
})

test('handles an object map', () => {
  const items = parseItemList('{"Ubuntu":"ubuntu","Debian":"debian"}')
  assert.deepEqual(items.map((i) => i.name), ['Ubuntu', 'Debian'])
})

test('returns nothing for junk', () => {
  assert.deepEqual(parseItemList(''), [])
  assert.deepEqual(parseItemList('    '), [])
})
