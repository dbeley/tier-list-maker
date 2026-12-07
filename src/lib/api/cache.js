// Tiny localStorage cache for search results (fewer API calls, faster repeats).

const PREFIX = 'tlm:cache:'
const MAX_ENTRIES = 120

function now() {
  return Date.now()
}

export function readCache(key, ttlMs) {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (!raw) return null
    const entry = JSON.parse(raw)
    if (!entry || typeof entry.t !== 'number') return null
    if (now() - entry.t > ttlMs) {
      localStorage.removeItem(PREFIX + key)
      return null
    }
    return entry.v
  } catch {
    return null
  }
}

function prune() {
  try {
    const keys = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith(PREFIX)) keys.push(k)
    }
    if (keys.length <= MAX_ENTRIES) return
    keys.sort((a, b) => {
      const ta = Number(JSON.parse(localStorage.getItem(a) || '{}').t) || 0
      const tb = Number(JSON.parse(localStorage.getItem(b) || '{}').t) || 0
      return ta - tb
    })
    for (const k of keys.slice(0, keys.length - MAX_ENTRIES)) localStorage.removeItem(k)
  } catch {
    /* ignore */
  }
}

export function writeCache(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ t: now(), v: value }))
    prune()
  } catch {
    /* quota — cache is optional */
  }
}

export async function cached(key, ttlMs, produce, signal) {
  const hit = readCache(key, ttlMs)
  if (hit) return hit
  const value = await produce()
  if (signal?.aborted) return value
  writeCache(key, value)
  return value
}

export function clearCache() {
  try {
    const keys = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && k.startsWith(PREFIX)) keys.push(k)
    }
    keys.forEach((k) => localStorage.removeItem(k))
  } catch {
    /* ignore */
  }
}
