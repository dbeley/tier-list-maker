// Relevance scoring for image search results.
// Pure functions only (no DOM, no runes) so they can be unit-tested with node:test.

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'of', 'and', 'or', 'for', 'with', 'in', 'on', 'at', 'to',
  'de', 'la', 'le', 'les', 'des', 'du', 'un', 'une', 'et', 'en',
])

const GENERIC_QUERY_WORDS = new Set([
  'logo', 'logos', 'icon', 'icons', 'image', 'images', 'picture', 'photo',
  'png', 'svg', 'jpg', 'wallpaper', 'official',
])

// Filenames that usually mean "not the thing you want"
const BAD_TOKENS = [
  'screenshot', 'screen shot', 'capture', 'screenshot-', 'desktop',
  'diagram', 'chart', 'graph', 'map', 'timeline', 'comparison',
  'poster', 'cover', 'scan',
]

// Rendering variants of the same icon; a plain name should come first
const VARIANT_TOKENS = ['dark', 'light', 'white', 'black', 'mono', 'monochrome', 'wordmark', 'original', 'plain', 'glyph']

export function tokenize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f]+/g, ' ')
    .split(' ')
    .filter((t) => t && !STOP_WORDS.has(t))
}

export function compact(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '')
}

export function queryTokens(query) {
  return tokenize(query).filter((t) => !GENERIC_QUERY_WORDS.has(t))
}

/**
 * Score a candidate from 0..1 for a query.
 * candidate: { title, width, height, kind }
 * kind: 'logo' | 'wiki' | 'photo' | 'commons'
 */
export function scoreCandidate(candidate, query) {
  const q = queryTokens(query)
  const titleRaw = String(candidate?.title || '')
  const t = tokenize(titleRaw)
  const titleCompact = compact(titleRaw)
  const queryCompact = compact(q.join(''))

  let score = 0.35 // baseline

  if (q.length) {
    const titleCompact = compact(titleRaw)
    const hits = q.filter(
      (token) =>
        t.some((tt) => tt.startsWith(token) || token.startsWith(tt)) ||
        (token.length >= 3 && titleCompact.includes(token)),
    )
    const coverage = hits.length / q.length
    score += 0.4 * coverage
    if (hits.length === q.length) score += 0.08
  }

  // exact / near-exact name match is a very strong signal
  if (queryCompact && titleCompact === queryCompact) score += 0.22
  else if (queryCompact && titleCompact.startsWith(queryCompact)) score += 0.12
  else if (q.length && t[0] === q[0]) score += 0.05

  // very long titles are usually captions or article filenames
  if (titleRaw.length > 55) score -= 0.1
  if (titleRaw.length > 85) score -= 0.08

  const lower = titleRaw.toLowerCase()
  for (const bad of BAD_TOKENS) {
    if (lower.includes(bad)) {
      score -= 0.22
      break
    }
  }

  // "Arch Linux dark" must rank below plain "Arch Linux"
  const querySet = new Set(q)
  const variants = t.filter((token) => VARIANT_TOKENS.includes(token) && !querySet.has(token)).length
  if (variants) score -= Math.min(0.2, variants * 0.08)

  // shape: logos are roughly square, photos are often landscape but wide banners are bad
  const w = Number(candidate?.width) || 0
  const h = Number(candidate?.height) || 0
  if (w > 0 && h > 0) {
    const ratio = w / h
    if (candidate.kind === 'logo' || candidate.kind === 'wiki') {
      if (ratio > 2.6) score -= 0.2
      else if (ratio > 1.9) score -= 0.08
    } else if (ratio > 3.2) score -= 0.15
    if (w < 120 || h < 120) score -= 0.1
    if (w >= 300 && h >= 300) score += 0.04
  }

  // tiny files are rarely useful as tier items
  if (w && h && w < 90 && h < 90) score -= 0.15

  // provider prior
  const prior = { logo: 0.1, wiki: 0.04, commons: 0.02, photo: -0.02 }[candidate?.kind] ?? 0
  score += prior

  return Math.max(0, Math.min(1, score))
}

const PROVIDER_BONUS = { logo: 0.1, wiki: 0.04, commons: 0.02, photo: -0.02 }

export function scoreWithPrior(candidate, query) {
  return Math.max(0, Math.min(1, scoreCandidate(candidate, query) + (candidate.providerBonus ?? 0)))
}

/**
 * Merge results from several providers, score them, drop duplicates and
 * keep only plausible entries. `items` entries: { key, name, thumbnail, imageUrl, source, kind, width, height }
 */
export function rankResults(items, query, { minScore = 0.42, limit = 24 } = {}) {
  const seen = new Set()
  const scored = []

  for (const item of items) {
    if (!item || !item.thumbnail) continue
    const dedupeKey = compact(item.name).slice(0, 24) || compact(item.thumbnail)
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    scored.push({ ...item, score: scoreWithPrior(item, query) })
  }

  scored.sort((a, b) => b.score - a.score)

  const good = scored.filter((i) => i.score >= minScore)
  const list = good.length >= 4 ? good : scored
  return list.slice(0, limit)
}
