// Tier list state — Svelte 5 runes, class-based so reactivity is explicit.
//
// Invariants:
//  * every item id is unique across tiers + unranked
//  * every mutation goes through a method and schedules a save
//  * anything coming from localStorage / a JSON file is normalized first

import { DEFAULT_TIERS, newId, normalizeState, normalizeItems, cleanText } from './normalize.js'

const STORAGE_KEY = 'tier-list-maker-data'
const SAVE_DELAY = 250

function contentKey(item) {
  return `${item.name.toLowerCase()}|${item.thumbnail || item.imageUrl || ''}`
}

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return normalizeState(JSON.parse(raw))
  } catch (e) {
    console.warn('Failed to load saved tier list:', e)
    return null
  }
}

class TierListStore {
  tiers = $state([])
  unranked = $state([])
  title = $state('My Tier List')
  storageError = $state('')
  lastRemoved = $state(null)

  #saveTimeout = null
  #loadedFromStorage = false

  constructor() {
    const saved = loadFromStorage()
    if (saved) {
      this.tiers = saved.tiers
      this.unranked = saved.unranked
      this.title = saved.title
      this.#loadedFromStorage = true
    } else {
      this.tiers = DEFAULT_TIERS.map((t) => ({ ...t, items: [] }))
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => this.flush())
      window.addEventListener('beforeunload', () => this.flush())
    }
  }

  get loadedFromStorage() {
    return this.#loadedFromStorage
  }

  get itemCount() {
    return this.unranked.length + this.tiers.reduce((n, t) => n + t.items.length, 0)
  }

  get isEmpty() {
    return this.itemCount === 0
  }

  // ─── persistence ──────────────────────────────────────────────────────────

  #touch() {
    clearTimeout(this.#saveTimeout)
    this.#saveTimeout = setTimeout(() => this.#save(), SAVE_DELAY)
  }

  #snapshot() {
    return {
      version: 2,
      title: this.title,
      tiers: this.tiers.map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color,
        items: t.items.map((i) => ({ ...i })),
      })),
      unranked: this.unranked.map((i) => ({ ...i })),
      savedAt: new Date().toISOString(),
    }
  }

  #save() {
    this.#saveTimeout = null
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.#snapshot()))
      this.storageError = ''
    } catch (e) {
      console.warn('Failed to save tier list:', e)
      this.storageError =
        'Could not save locally (browser storage is full). Export your list as JSON to keep it.'
    }
  }

  flush() {
    if (this.#saveTimeout) {
      clearTimeout(this.#saveTimeout)
      this.#save()
    }
  }

  // ─── lookups ──────────────────────────────────────────────────────────────

  listFor(key) {
    if (key === 'unranked') return this.unranked
    const tier = this.tiers.find((t) => t.id === key)
    return tier ? tier.items : null
  }

  locate(itemId) {
    const ui = this.unranked.findIndex((i) => i.id === itemId)
    if (ui !== -1) return { container: 'unranked', index: ui }
    for (const tier of this.tiers) {
      const ti = tier.items.findIndex((i) => i.id === itemId)
      if (ti !== -1) return { container: tier.id, index: ti }
    }
    return null
  }

  findItem(itemId) {
    const loc = this.locate(itemId)
    if (!loc) return null
    return this.listFor(loc.container)[loc.index] || null
  }

  // ─── items ────────────────────────────────────────────────────────────────

  /** Add one item. Returns the new id, or null when empty/duplicate. */
  addItem(raw) {
    const [item] = normalizeItems([{ ...raw, id: undefined }])
    if (!item) return null
    const key = contentKey(item)
    const exists =
      this.unranked.some((i) => contentKey(i) === key) ||
      this.tiers.some((t) => t.items.some((i) => contentKey(i) === key))
    if (exists) return null

    this.unranked.push(item)
    this.#touch()
    return item.id
  }

  /** Add many items at once. Returns { added, skipped }. */
  addItems(list) {
    let added = 0
    let skipped = 0
    for (const raw of list || []) {
      if (this.addItem(raw)) added += 1
      else skipped += 1
    }
    return { added, skipped }
  }

  updateItem(itemId, patch) {
    const item = this.findItem(itemId)
    if (!item) return false
    if (typeof patch.name === 'string') {
      const name = cleanText(patch.name)
      if (!name) return false
      item.name = name
    }
    if (patch.imageUrl !== undefined) item.imageUrl = patch.imageUrl || null
    if (patch.thumbnail !== undefined) item.thumbnail = patch.thumbnail || null
    if (patch.source !== undefined) item.source = patch.source || null
    this.#touch()
    return true
  }

  renameItem(itemId, name) {
    return this.updateItem(itemId, { name })
  }

  removeItem(itemId) {
    const loc = this.locate(itemId)
    if (!loc) return false
    const list = this.listFor(loc.container)
    const [item] = list.splice(loc.index, 1)
    this.lastRemoved = { item, container: loc.container, index: loc.index }
    this.#touch()
    return true
  }

  undoRemove() {
    if (!this.lastRemoved) return false
    const { item, container, index } = this.lastRemoved
    const list = this.listFor(container) || this.unranked
    const at = Math.min(index, list.length)
    list.splice(at, 0, item)
    this.lastRemoved = null
    this.#touch()
    return true
  }

  /**
   * Move an item to a container ('unranked' or a tier id) at an optional index.
   * The index adjustment makes "drop on itself" and same-list reordering sane.
   */
  moveItem(itemId, targetKey, targetIndex) {
    const loc = this.locate(itemId)
    if (!loc) return false
    const src = this.listFor(loc.container)
    const dst = this.listFor(targetKey)
    if (!src || !dst) return false

    const [item] = src.splice(loc.index, 1)
    let index = Number.isInteger(targetIndex) ? targetIndex : dst.length
    if (src === dst && loc.index < index) index -= 1
    index = Math.max(0, Math.min(index, dst.length))
    dst.splice(index, 0, item)
    this.#touch()
    return true
  }

  moveBy(itemId, delta) {
    const loc = this.locate(itemId)
    if (!loc) return false
    return this.moveItem(itemId, loc.container, loc.index + delta)
  }

  moveToTierBy(itemId, delta) {
    const loc = this.locate(itemId)
    if (!loc) return false
    const current = loc.container === 'unranked' ? -1 : this.tiers.findIndex((t) => t.id === loc.container)
    const next = Math.max(-1, Math.min(this.tiers.length - 1, current + delta))
    if (next === current) return false
    const targetKey = next === -1 ? 'unranked' : this.tiers[next].id
    return this.moveItem(itemId, targetKey, this.listFor(targetKey).length)
  }

  clearUnranked() {
    this.unranked = []
    this.#touch()
  }

  // ─── tiers ────────────────────────────────────────────────────────────────

  addTier(name, color) {
    const cleanName = cleanText(name, 12)
    if (!cleanName) return null
    const id = newId()
    this.tiers.push({ id, name: cleanName, color: color || '#888888', items: [] })
    this.#touch()
    return id
  }

  removeTier(tierId) {
    const idx = this.tiers.findIndex((t) => t.id === tierId)
    if (idx === -1) return false
    const [tier] = this.tiers.splice(idx, 1)
    // never lose items: they go back to the pool
    for (const item of tier.items) this.unranked.push(item)
    this.#touch()
    return true
  }

  moveTier(tierId, delta) {
    const idx = this.tiers.findIndex((t) => t.id === tierId)
    if (idx === -1) return false
    const next = idx + delta
    if (next < 0 || next >= this.tiers.length) return false
    const [tier] = this.tiers.splice(idx, 1)
    this.tiers.splice(next, 0, tier)
    this.#touch()
    return true
  }

  updateTier(tierId, updates) {
    const tier = this.tiers.find((t) => t.id === tierId)
    if (!tier) return false
    if (typeof updates.name === 'string') {
      const name = cleanText(updates.name, 12)
      if (name) tier.name = name
    }
    if (typeof updates.color === 'string' && /^#[0-9a-f]{6}$/i.test(updates.color)) {
      tier.color = updates.color
    }
    this.#touch()
    return true
  }

  setTitle(value) {
    this.title = cleanText(value, 80) || 'My Tier List'
    this.#touch()
  }

  // ─── import / export / reset ──────────────────────────────────────────────

  resetAll() {
    this.tiers = DEFAULT_TIERS.map((t) => ({ ...t, items: [] }))
    this.unranked = []
    this.title = 'My Tier List'
    this.lastRemoved = null
    this.flushNow()
  }

  flushNow() {
    clearTimeout(this.#saveTimeout)
    this.#saveTimeout = null
    this.#save()
  }

  exportData() {
    return JSON.stringify(this.#snapshot(), null, 2)
  }

  /** Accepts a JSON string. Returns { ok, error?, items?, tiers? }. */
  importData(jsonStr) {
    let parsed
    try {
      parsed = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr
    } catch (e) {
      return { ok: false, error: `Invalid JSON: ${e.message}` }
    }
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'The file does not contain a tier list.' }
    }
    const state = normalizeState(parsed)
    const items = state.unranked.length + state.tiers.reduce((n, t) => n + t.items.length, 0)
    if (items === 0 && state.tiers.length === 0) {
      return { ok: false, error: 'No tiers or items found in that file.' }
    }
    this.tiers = state.tiers
    this.unranked = state.unranked
    this.title = state.title
    this.lastRemoved = null
    this.flushNow()
    return { ok: true, items, tiers: state.tiers.length }
  }
}

export const store = new TierListStore()
