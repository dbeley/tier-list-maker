// Tier list state management using Svelte 5 runes
// Persists to localStorage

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
        tiers: parsed.tiers || DEFAULT_TIERS,
        unranked: parsed.unranked || [],
        title: parsed.title || 'My Tier List',
      }
    }
  } catch (e) {
    console.warn('Failed to load from localStorage:', e)
  }
  return null
}

function saveToStorage(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch (e) {
    console.warn('Failed to save to localStorage:', e)
  }
}

const saved = loadFromStorage()

export const tiers = $state(saved?.tiers || DEFAULT_TIERS.map(t => ({ ...t, items: [] })))
export const unranked = $state(saved?.unranked || [])
export const title = $state(saved?.title || 'My Tier List')

// Auto-persist on changes
$effect(() => {
  saveToStorage({ tiers, unranked, title })
})

export function addItem(item) {
  unranked.push({
    id: generateId(),
    name: item.name,
    imageUrl: item.imageUrl || null,
    thumbnail: item.thumbnail || null,
  })
}

export function removeItem(itemId) {
  // Remove from unranked
  const idx = unranked.findIndex(i => i.id === itemId)
  if (idx !== -1) {
    unranked.splice(idx, 1)
    return
  }
  // Remove from tiers
  for (const tier of tiers) {
    const ti = tier.items.findIndex(i => i.id === itemId)
    if (ti !== -1) {
      tier.items.splice(ti, 1)
      return
    }
  }
}

export function moveItem(itemId, targetTierId, targetIndex) {
  // Find and remove from current location
  let item = null
  let sourceIdx = -1

  // Check unranked
  sourceIdx = unranked.findIndex(i => i.id === itemId)
  if (sourceIdx !== -1) {
    item = unranked.splice(sourceIdx, 1)[0]
  }

  // Check tiers
  if (!item) {
    for (const tier of tiers) {
      sourceIdx = tier.items.findIndex(i => i.id === itemId)
      if (sourceIdx !== -1) {
        item = tier.items.splice(sourceIdx, 1)[0]
        break
      }
    }
  }

  if (!item) return

  // Insert at target
  if (targetTierId === 'unranked') {
    if (targetIndex !== undefined && targetIndex >= 0) {
      unranked.splice(targetIndex, 0, item)
    } else {
      unranked.push(item)
    }
  } else {
    const tier = tiers.find(t => t.id === targetTierId)
    if (tier) {
      if (targetIndex !== undefined && targetIndex >= 0) {
        tier.items.splice(targetIndex, 0, item)
      } else {
        tier.items.push(item)
      }
    }
  }
}

export function addTier(name, color) {
  const id = generateId()
  tiers.push({ id, name, color, items: [] })
  return id
}

export function removeTier(tierId) {
  const idx = tiers.findIndex(t => t.id === tierId)
  if (idx !== -1) {
    // Move items back to unranked
    const tier = tiers[idx]
    for (const item of tier.items) {
      unranked.push(item)
    }
    tiers.splice(idx, 1)
  }
}

export function updateTier(tierId, updates) {
  const tier = tiers.find(t => t.id === tierId)
  if (tier) {
    Object.assign(tier, updates)
  }
}

export function resetAll() {
  tiers.length = 0
  DEFAULT_TIERS.forEach(t => tiers.push({ ...t, items: [] }))
  unranked.length = 0
  title.value = 'My Tier List'
}

export function importData(jsonStr) {
  try {
    const data = JSON.parse(jsonStr)
    if (data.tiers) {
      tiers.length = 0
      data.tiers.forEach(t => tiers.push(t))
    }
    if (data.unranked) {
      unranked.length = 0
      data.unranked.forEach(i => unranked.push(i))
    }
    if (data.title) {
      title.value = data.title
    }
    return true
  } catch (e) {
    console.error('Import failed:', e)
    return false
  }
}

export function exportData() {
  return JSON.stringify({
    tiers: tiers.map(t => ({
      id: t.id,
      name: t.name,
      color: t.color,
      items: t.items,
    })),
    unranked: [...unranked],
    title: title,
    version: 1,
  }, null, 2)
}
