import test from 'node:test'
import assert from 'node:assert/strict'
import { scoreCandidate, rankResults, queryTokens } from '../src/lib/api/relevance.js'

const icon = (name, extra = {}) => ({
  name,
  title: name,
  kind: 'logo',
  width: 256,
  height: 256,
  thumbnail: `https://example.test/${encodeURIComponent(name)}.svg`,
  ...extra,
})

test('queryTokens drops filler words', () => {
  assert.deepEqual(queryTokens('the ubuntu logo'), ['ubuntu'])
  assert.deepEqual(queryTokens('linux distributions'), ['linux', 'distributions'])
})

test('exact logo name beats an unrelated icon', () => {
  const exact = scoreCandidate(icon('ubuntu'), 'ubuntu')
  const unrelated = scoreCandidate(icon('openai'), 'ubuntu')
  assert.ok(exact > unrelated, `${exact} should be greater than ${unrelated}`)
  assert.ok(exact > 0.6)
})

test('screenshots are penalised against logos', () => {
  const logo = scoreCandidate(icon('Ubuntu logo'), 'ubuntu')
  const screenshot = scoreCandidate(icon('Ubuntu 24.04 screenshot'), 'ubuntu')
  assert.ok(logo > screenshot, `${logo} should beat ${screenshot}`)
})

test('wide banners are penalised for logo results', () => {
  const square = scoreCandidate(icon('debian', { width: 256, height: 256 }), 'debian')
  const banner = scoreCandidate(icon('debian', { width: 1600, height: 300 }), 'debian')
  assert.ok(square > banner)
})

test('rankResults removes duplicates and sorts by score', () => {
  const results = rankResults(
    [
      icon('ubuntu'),
      icon('ubuntu'), // duplicate name
      icon('debian'),
      icon('random unrelated thing'),
    ],
    'ubuntu',
  )
  assert.equal(results.length, 3)
  assert.equal(results[0].name, 'ubuntu')
  assert.ok(results[0].score >= results[1].score)
})

test('rankResults keeps weak-but-nonempty lists instead of returning nothing', () => {
  const results = rankResults([icon('zzz'), icon('yyy')], 'something else entirely')
  assert.ok(results.length > 0)
})

test('plain logo ranks above a rendering variant', () => {
  const plain = scoreCandidate(icon('Arch linux', { title: 'arch linux' }), 'arch linux')
  const dark = scoreCandidate(icon('Arch linux dark', { title: 'arch linux dark' }), 'arch linux')
  assert.ok(plain > dark, `${plain} should beat ${dark}`)
})
