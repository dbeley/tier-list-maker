// Global drop zone registry for touch drag & drop
// TierRows and UnrankedPool register themselves here

const zones = new Map()

export function registerZone(id, element, type) {
  zones.set(id, { id, element, type })
}

export function unregisterZone(id) {
  zones.delete(id)
}

export function getDropTargets() {
  return Array.from(zones.values())
}
