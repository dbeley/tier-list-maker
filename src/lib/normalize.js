// Data normalization + validation.
// Everything loaded from localStorage or imported from JSON passes through here,
// so a hand-edited or truncated file can never leave the UI in a broken state.

export const DEFAULT_TIERS = [
  { id: 's', name: 'S', color: '#ff4d4d', items: [] },
  { id: 'a', name: 'A', color: '#ff9f43', items: [] },
  { id: 'b', name: 'B', color: '#feca57', items: [] },
  { id: 'c', name: 'C', color: '#7bd45b', items: [] },
  { id: 'd', name: 'D', color: '#4ecdc4', items: [] },
  { id: 'f', name: 'F', color: '#5b8def', items: [] },
]

const MAX_NAME = 60
const MAX_ITEMS = 400

let counter = 0

export function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 10)
  }
  counter += 1
  return `i${Date.now().toString(36)}${counter.toString(36)}`
}

export function cleanText(value, max = MAX_NAME) {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, max)
}

// "File:Pop!_OS_logo.svg" -> "Pop! OS"
export function prettifyTitle(raw) {
  let s = String(raw || '')
  s = s.replace(/^File:/i, '')
  s = s.replace(/\.(svg|svgz|png|jpe?g|gif|webp|avif)$/i, '')
  s = s.replace(/[_+]+/g, ' ')
  s = s.replace(/\b(logo|icon|symbol|wordmark)\b/gi, '')
  s = s.replace(/\s*\(\d{4}\)\s*$/, '')
  s = s.replace(/\s{2,}/g, ' ').trim()
  if (!s) return ''
  // keep existing capitals, otherwise title-case the first letter
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function isHttpUrl(value) {
  if (typeof value !== 'string') return false
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:' || u.protocol === 'data:'
  } catch {
    return false
  }
}

export function normalizeItem(raw, seenIds = new Set()) {
  if (!raw || typeof raw !== 'object') return null
  const name = cleanText(raw.name)
  if (!name) return null

  let id = cleanText(raw.id, 24)
  if (!id || seenIds.has(id)) id = newId()
  seenIds.add(id)

  const imageUrl = isHttpUrl(raw.imageUrl) ? raw.imageUrl : null
  const thumbnail = isHttpUrl(raw.thumbnail) ? raw.thumbnail : null

  return {
    id,
    name,
    imageUrl,
    thumbnail,
    source: cleanText(raw.source, 40) || null,
  }
}

export function normalizeItems(list) {
  if (!Array.isArray(list)) return []
  const seenIds = new Set()
  const seenContent = new Set()
  const out = []
  for (const raw of list) {
    const item = normalizeItem(raw, seenIds)
    if (!item) continue
    const key = `${item.name.toLowerCase()}|${item.thumbnail || item.imageUrl || ''}`
    if (seenContent.has(key)) continue
    seenContent.add(key)
    out.push(item)
    if (out.length >= MAX_ITEMS) break
  }
  return out
}

export function normalizeTier(raw, seenIds) {
  if (!raw || typeof raw !== 'object') return null
  const name = cleanText(raw.name, 12)
  if (!name) return null
  let id = cleanText(raw.id, 24)
  if (!id || seenIds.has(id)) id = newId()
  seenIds.add(id)
  const color = /^#[0-9a-f]{6}$/i.test(raw.color || '') ? raw.color : '#888888'
  return { id, name, color, items: [] }
}

/**
 * Turn anything (old save, exported file, hand-written JSON) into a consistent state.
 * Returns { tiers, unranked, title } and never throws.
 */
export function normalizeState(raw) {
  const state = { tiers: [], unranked: [], title: 'My Tier List' }
  if (!raw || typeof raw !== 'object') {
    state.tiers = DEFAULT_TIERS.map((t) => ({ ...t, items: [] }))
    return state
  }

  const seenTierIds = new Set()
  const tiers = Array.isArray(raw.tiers) ? raw.tiers : []
  for (const t of tiers) {
    const tier = normalizeTier(t, seenTierIds)
    if (!tier) continue
    tier.items = normalizeItems(t?.items)
    state.tiers.push(tier)
  }
  if (state.tiers.length === 0) {
    state.tiers = DEFAULT_TIERS.map((t) => ({ ...t, items: [] }))
  }

  state.unranked = normalizeItems(raw.unranked)

  // an item must exist exactly once across the whole list
  const seen = new Set()
  for (const tier of state.tiers) {
    tier.items = tier.items.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)))
  }
  state.unranked = state.unranked.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)))

  const title = cleanText(raw.title, 80)
  if (title) state.title = title

  return state
}
