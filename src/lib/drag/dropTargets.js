// Resolve a viewport point to a drop zone + insertion index.
// Shared by HTML5 drag & drop and the touch implementation, so both agree.

import { getDropTargets } from './dropZoneRegistry.js'

function distanceToRect(x, y, r) {
  const dx = Math.max(r.left - x, 0, x - r.right)
  const dy = Math.max(r.top - y, 0, y - r.bottom)
  return Math.hypot(dx, dy)
}

/** Insertion index inside a container, from the item tiles it currently holds. */
export function insertionIndex(containerEl, x, y) {
  const items = Array.from(containerEl.querySelectorAll('[data-item-id]'))
  if (!items.length) return 0

  let best = 0
  let bestDistance = Infinity
  items.forEach((el, i) => {
    const d = distanceToRect(x, y, el.getBoundingClientRect())
    if (d < bestDistance) {
      bestDistance = d
      best = i
    }
  })

  const rect = items[best].getBoundingClientRect()
  return x < rect.left + rect.width / 2 ? best : best + 1
}

/**
 * Returns { id, type, index } for the drop zone under (x, y), or null.
 * The smallest matching zone wins (tier rows contain their item tiles).
 */
export function resolveDropPoint(x, y) {
  const zones = getDropTargets()
  let match = null
  let matchArea = Infinity

  for (const zone of zones) {
    const rect = zone.element?.getBoundingClientRect?.()
    if (!rect) continue
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) continue
    const area = rect.width * rect.height
    if (area <= matchArea) {
      match = zone
      matchArea = area
    }
  }

  if (!match) return null
  return {
    id: match.id,
    type: match.type,
    index: insertionIndex(match.element, x, y),
    element: match.element,
  }
}
