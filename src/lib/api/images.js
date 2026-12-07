// Image sources. Every endpoint here is CORS-enabled, so this works as a
// purely static GitHub Pages app with no backend.
//
//   Iconify  -> brand logos (logos:, simple-icons:), best signal/noise for
//               "linux distributions", "browsers", "languages"...
//   Wikipedia-> lead image of the matching article (people, places, products)
//   Commons  -> one request per search, general images
//   Openverse-> CC-licensed photos (last resort for brand material)

import { prettifyTitle as prettyTitle } from '../normalize.js'
import { rankResults, compact, queryTokens } from './relevance.js'
import { cached } from './cache.js'

const WIKI_UA_NOTE = 'tier-list-maker'

const LOGO_PREFIXES = ['logos', 'simple-icons', 'devicon', 'devicon-plain', 'skill-icons', 'cib', 'fa7-brands', 'arcticons']
const MONOCHROME_PREFIXES = new Set(['simple-icons', 'cib', 'arcticons'])
const LIGHT_INK = '%23e8e8f0'

export const PROVIDERS = [
  { id: 'auto', label: 'Auto (all sources)' },
  { id: 'logos', label: 'Logos & brands' },
  { id: 'wikipedia', label: 'Wikipedia' },
  { id: 'commons', label: 'Wikimedia Commons' },
  { id: 'openverse', label: 'Photos (Openverse)' },
]

function signalCheck(signal) {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
}

async function getJson(url, signal) {
  signalCheck(signal)
  const resp = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  if (!resp.ok) throw new Error(`${resp.status} ${resp.statusText}`)
  return resp.json()
}

// ─── Iconify ────────────────────────────────────────────────────────────────

export function iconUrl(prefix, name, height = 160) {
  const color = MONOCHROME_PREFIXES.has(prefix) ? `&color=${LIGHT_INK}` : ''
  return `https://api.iconify.design/${prefix}/${name}.svg?height=${height}${color}`
}

function iconLabel(prefix, name) {
  // icon slugs often carry a rendering variant: "arch-linux-dark" -> "Arch linux"
  const cleaned = name.replace(
    /[-_](dark|light|white|black|color|colour|original|plain|wordmark|mono|glyph|24|32|48|64|128|256|512)$/i,
    '',
  )
  return prettyTitle(cleaned.replace(/-/g, ' '))
}

export async function searchLogos(query, signal) {
  const q = String(query || '').replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim()
  if (!q) return []

  const data = await cached(`iconify:${q.toLowerCase()}`, 7 * 24 * 3600 * 1000, async () => {
    const url = `https://api.iconify.design/search?query=${encodeURIComponent(q)}&limit=64`
    return getJson(url, signal)
  }, signal)

  const icons = Array.isArray(data?.icons) ? data.icons : []
  if (!icons.length) return []

  const parsed = icons
    .map((full) => {
      const [prefix, ...rest] = String(full).split(':')
      return { prefix, name: rest.join(':') }
    })
    .filter((i) => i.prefix && i.name)

  const preferred = parsed.filter((i) => LOGO_PREFIXES.includes(i.prefix))
  const rest = parsed.filter((i) => !LOGO_PREFIXES.includes(i.prefix))
  const ordered = [...preferred, ...rest]

  const queryCompact = compact(queryTokens(q).join(''))
  const exact = ordered.filter((i) => compact(i.name) === queryCompact)

  return [...exact, ...ordered.filter((i) => !exact.includes(i))].map((i) => ({
    key: `iconify:${i.prefix}:${i.name}`,
    name: iconLabel(i.prefix, i.name),
    thumbnail: iconUrl(i.prefix, i.name, 128),
    imageUrl: iconUrl(i.prefix, i.name, 512),
    source: i.prefix,
    kind: 'logo',
    width: 256,
    height: 256,
    title: `${i.name} ${i.prefix.replace(/-/g, ' ')}`,
  }))
}

// ─── Wikipedia lead images ──────────────────────────────────────────────────

export async function searchWikipedia(query, signal) {
  const q = String(query || '').trim()
  if (!q) return []

  const data = await cached(`wiki:${q.toLowerCase()}`, 3 * 24 * 3600 * 1000, async () => {
    const url =
      'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*' +
      '&generator=search' +
      `&gsrsearch=${encodeURIComponent(q)}` +
      '&gsrlimit=12' +
      '&prop=pageimages|description' +
      '&piprop=thumbnail' +
      '&pithumbsize=400'
    return getJson(url, signal)
  }, signal)

  const pages = Object.values(data?.query?.pages || {})
  pages.sort((a, b) => (a.index || 99) - (b.index || 99))

  return pages
    .filter((p) => p.thumbnail?.source)
    .map((p) => ({
      key: `wiki:${p.pageid}`,
      name: prettyTitle(p.title) || q,
      thumbnail: p.thumbnail.source,
      imageUrl: p.thumbnail.source.replace(/\/\d+px-/, '/800px-'),
      source: 'Wikipedia',
      kind: 'wiki',
      width: p.thumbnail.width,
      height: p.thumbnail.height,
      title: `${p.title} ${p.description || ''} ${p.thumbnail.source.split('/').pop() || ''}`,
    }))
}

// ─── Wikimedia Commons (single request) ─────────────────────────────────────

export async function searchCommons(query, signal) {
  const q = String(query || '').trim()
  if (!q) return []

  const data = await cached(`commons:${q.toLowerCase()}`, 3 * 24 * 3600 * 1000, async () => {
    const url =
      'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*' +
      '&generator=search' +
      `&gsrsearch=${encodeURIComponent(q)}` +
      '&gsrnamespace=6' +
      '&gsrlimit=24' +
      '&prop=imageinfo' +
      '&iiprop=url|size|mime' +
      '&iiurlwidth=320'
    return getJson(url, signal)
  }, signal)

  const pages = Object.values(data?.query?.pages || {})
  return pages
    .map((p) => {
      const info = p.imageinfo?.[0]
      if (!info?.thumburl) return null
      const mime = info.mime || ''
      if (!/^image\/(png|jpeg|webp|svg\+xml|gif)$/.test(mime)) return null
      if ((info.width || 0) < 120 || (info.height || 0) < 120) return null
      return {
        key: `commons:${p.pageid}`,
        name: prettyTitle(p.title),
        thumbnail: info.thumburl,
        imageUrl: info.url,
        source: 'Commons',
        kind: 'commons',
        width: info.width,
        height: info.height,
        title: `${p.title} ${info.thumburl.split('/').pop() || ''}`,
      }
    })
    .filter(Boolean)
}

// ─── Openverse (CC photos) ──────────────────────────────────────────────────

export async function searchOpenverse(query, signal) {
  const q = String(query || '').trim()
  if (!q) return []

  const data = await cached(`openverse:${q.toLowerCase()}`, 3 * 24 * 3600 * 1000, async () => {
    const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=20`
    return getJson(url, signal)
  }, signal)

  return (data?.results || [])
    .filter((item) => {
      if (item.filetype === 'svg') return false
      if (!item.thumbnail && !item.url) return false
      if (item.width && item.width < 140) return false
      if (item.height && item.height < 140) return false
      return true
    })
    .map((item) => ({
      key: `openverse:${item.id}`,
      name: prettyTitle(item.title) || q,
      thumbnail: item.thumbnail || item.url,
      imageUrl: item.url,
      source: 'Openverse',
      kind: 'photo',
      width: item.width,
      height: item.height,
      title: `${item.title || ''} ${item.creator || ''}`,
    }))
}

// ─── Dispatcher ─────────────────────────────────────────────────────────────

const SEARCHERS = {
  logos: searchLogos,
  wikipedia: searchWikipedia,
  commons: searchCommons,
  openverse: searchOpenverse,
}

/**
 * Search one provider, or several at once ("auto").
 * Returns { results, errors } — errors are non-fatal provider failures.
 */
export async function searchImages(query, provider = 'auto', signal) {
  const ids = provider === 'auto' ? ['logos', 'wikipedia', 'commons'] : [provider]
  const errors = []

  const settled = await Promise.allSettled(ids.map((id) => SEARCHERS[id](query, signal)))
  const merged = []
  settled.forEach((res, i) => {
    if (res.status === 'fulfilled') merged.push(...res.value)
    else if (res.reason?.name !== 'AbortError') errors.push(`${ids[i]}: ${res.reason?.message || 'failed'}`)
  })

  signalCheck(signal)
  const results = rankResults(merged, query, { limit: provider === 'auto' ? 28 : 32 })
  return { results, errors }
}

/**
 * Best image for a known item name (used by AI generation).
 * Returns { thumbnail, imageUrl, source } or null.
 */
export async function resolveImageForName(name, hint, signal) {
  const query = String(hint || name || '').trim()
  if (!query) return null

  try {
    const logos = await searchLogos(query, signal)
    if (logos.length) {
      const clean = compact(queryTokens(query).join(''))
      const ranked = rankResults(logos, query, { limit: 8 })
      const exact = ranked.find((i) => compact(i.name) === clean)
      const confident = exact || ranked.find((i) => i.score >= 0.55)
      if (confident) {
        return { thumbnail: confident.thumbnail, imageUrl: confident.imageUrl, source: confident.source }
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err
  }

  try {
    const wiki = await searchWikipedia(query, signal)
    const usable = wiki.find((i) => {
      const lower = i.title.toLowerCase()
      if (lower.includes('screenshot')) return false
      if (i.width && i.height && i.width / i.height > 2.4) return false
      return true
    })
    if (usable) return { thumbnail: usable.thumbnail, imageUrl: usable.imageUrl, source: 'Wikipedia' }
  } catch (err) {
    if (err?.name === 'AbortError') throw err
  }

  try {
    const commons = await searchCommons(`${query} logo`, signal)
    if (commons.length) {
      return { thumbnail: commons[0].thumbnail, imageUrl: commons[0].imageUrl, source: 'Commons' }
    }
  } catch (err) {
    if (err?.name === 'AbortError') throw err
  }

  return null
}

/** Run fn over items with a concurrency cap (keeps the free APIs happy). */
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++
      out[index] = await fn(items[index], index)
    }
  })
  await Promise.all(workers)
  return out
}
