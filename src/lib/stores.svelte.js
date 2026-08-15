// Tier list state management — Svelte 5 runes
// Uses a class-based store for reliable reactivity

const STORAGE_KEY = 'tier-list-maker-data'

const DEFAULT_TIERS = [
  { id: 's', name: 'S', color: '#ff4444', items: [] },
  { id: 'a', name: 'A', color: '#ff8844', items: [] },
  { id: 'b', name: 'B', color: '#ffcc44', items: [] },
  { id: 'c', name: 'C', color: '#88cc44', items: [] },
  { id: 'd', name: 'D', color: '#44cccc', items: [] },
  { id: 'f', name: 'F', color: '#4488cc', items: [] },
]

function generateId() {
  return Math.random().toString(36).substring(2, 10)
}

function loadFromStorage() {
  try {
    const data = localStorage.getItem(STORAGE_KEY)
    if (data) {
      const parsed = JSON.parse(data)
      return {
        tiers: parsed.tiers || null,
        unranked: parsed.unranked || null,
        title: parsed.title || null,
      }
    }
  } catch (e) {
    console.warn('Failed to load from localStorage:', e)
  }
  return null
}

class TierListStore {
  tiers = $state([])
  unranked = $state([])
  title = $state('My Tier List')
  #saveTimeout = null

  constructor() {
    const saved = loadFromStorage()
    this.tiers = saved?.tiers || DEFAULT_TIERS.map(t => ({ ...t, items: [] }))
    this.unranked = saved?.unranked || []
    this.title = saved?.title || 'My Tier List'
  }

  #scheduleSave() {
    clearTimeout(this.#saveTimeout)
    this.#saveTimeout = setTimeout(() => this.#save(), 300)
  }

  #save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        tiers: this.tiers.map(t => ({
          id: t.id,
          name: t.name,
          color: t.color,
          items: t.items,
        })),
        unranked: this.unranked.map(i => ({
          id: i.id,
          name: i.name,
          imageUrl: i.imageUrl || null,
          thumbnail: i.thumbnail || null,
        })),
        title: this.title,
      }))
    } catch (e) {
      console.warn('Failed to save to localStorage:', e)
    }
  }

  addItem(item) {
    this.unranked.push({
      id: generateId(),
      name: item.name,
      imageUrl: item.imageUrl || null,
      thumbnail: item.thumbnail || null,
    })
    this.#scheduleSave()
  }

  removeItem(itemId) {
    const idx = this.unranked.findIndex(i => i.id === itemId)
    if (idx !== -1) {
      this.unranked.splice(idx, 1)
      this.#scheduleSave()
      return
    }
    for (const tier of this.tiers) {
      const ti = tier.items.findIndex(i => i.id === itemId)
      if (ti !== -1) {
        tier.items.splice(ti, 1)
        this.#scheduleSave()
        return
      }
    }
  }

  moveItem(itemId, targetTierId, targetIndex) {
    let item = null

    const uidx = this.unranked.findIndex(i => i.id === itemId)
    if (uidx !== -1) {
      item = this.unranked.splice(uidx, 1)[0]
    }

    if (!item) {
      for (const tier of this.tiers) {
        const ti = tier.items.findIndex(i => i.id === itemId)
        if (ti !== -1) {
          item = tier.items.splice(ti, 1)[0]
          break
        }
      }
    }

    if (!item) return

    if (targetTierId === 'unranked') {
      if (targetIndex !== undefined && targetIndex >= 0) {
        this.unranked.splice(targetIndex, 0, item)
      } else {
        this.unranked.push(item)
      }
    } else {
      const tier = this.tiers.find(t => t.id === targetTierId)
      if (tier) {
        if (targetIndex !== undefined && targetIndex >= 0) {
          tier.items.splice(targetIndex, 0, item)
        } else {
          tier.items.push(item)
        }
      }
    }

    this.#scheduleSave()
  }

  addTier(name, color) {
    const id = generateId()
    this.tiers.push({ id, name, color, items: [] })
    this.#scheduleSave()
    return id
  }

  removeTier(tierId) {
    const idx = this.tiers.findIndex(t => t.id === tierId)
    if (idx !== -1) {
      const tier = this.tiers[idx]
      for (const item of tier.items) {
        this.unranked.push(item)
      }
      this.tiers.splice(idx, 1)
      this.#scheduleSave()
    }
  }

  updateTier(tierId, updates) {
    const tier = this.tiers.find(t => t.id === tierId)
    if (tier) {
      Object.assign(tier, updates)
      this.#scheduleSave()
    }
  }

  resetAll() {
    this.tiers = DEFAULT_TIERS.map(t => ({ ...t, items: [] }))
    this.unranked = []
    this.title = 'My Tier List'
    this.#save()
  }

  importData(jsonStr) {
    try {
      const data = JSON.parse(jsonStr)
      if (data.tiers) this.tiers = data.tiers
      if (data.unranked) this.unranked = data.unranked
      if (data.title) this.title = data.title
      this.#save()
      return true
    } catch (e) {
      console.error('Import failed:', e)
      return false
    }
  }

  exportData() {
    return JSON.stringify({
      tiers: this.tiers.map(t => ({
        id: t.id,
        name: t.name,
        color: t.color,
        items: t.items,
      })),
      unranked: this.unranked.map(i => ({
        id: i.id,
        name: i.name,
        imageUrl: i.imageUrl || null,
        thumbnail: i.thumbnail || null,
      })),
      title: this.title,
      version: 1,
    }, null, 2)
  }
}

export const store = new TierListStore()
