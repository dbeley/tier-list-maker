// Global drop zone registry (id -> { id, element, type }).
// TierRow and UnrankedPool register their container element here.

const zones = new Map()

export function registerZone(id, element, type) {
  if (!element) return
  zones.set(id, { id, element, type })
}

export function unregisterZone(id) {
  zones.delete(id)
}

export function getDropTargets() {
  return Array.from(zones.values())
}
