// Touch drag & drop utility for mobile
// Creates a floating clone that follows the finger and detects drop targets

export function initTouchDrag(options) {
  const {
    element,         // the element to make draggable
    getItemId,       // () => string - returns the item ID
    getDropTargets,  // () => Array<{element, id, type}> - drop zones
    onDrop,          // (itemId, targetId, targetType) => void
    cloneWidth = 80,
    cloneHeight = 90,
  } = options

  let clone = null
  let currentTarget = null
  let startX = 0
  let startY = 0
  let offsetX = 0
  let offsetY = 0
  let isDragging = false

  function findDropTarget(x, y) {
    // Temporarily hide the clone so elementFromPoint finds what's underneath
    if (clone) clone.style.display = 'none'
    const el = document.elementFromPoint(x, y)
    if (clone) clone.style.display = ''

    if (!el) return null

    // Walk up the DOM to find a drop target
    let node = el
    while (node && node !== document.body) {
      const target = getDropTargets().find(t => t.element === node || t.element.contains(node) || node.closest?.(`[data-drop-id="${t.id}"]`))
      if (target) return target

      // Check for data-drop-id attribute
      const dropId = node.getAttribute?.('data-drop-id')
      if (dropId) {
        return getDropTargets().find(t => t.id === dropId) || null
      }

      node = node.parentElement
    }
    return null
  }

  function highlightTarget(target) {
    if (currentTarget === target) return

    // Remove old highlight
    if (currentTarget?.element) {
      currentTarget.element.classList.remove('touch-drop-target')
    }

    currentTarget = target

    // Add new highlight
    if (target?.element) {
      target.element.classList.add('touch-drop-target')
    }
  }

  function cleanup() {
    if (clone) {
      clone.remove()
      clone = null
    }
    if (currentTarget?.element) {
      currentTarget.element.classList.remove('touch-drop-target')
      currentTarget = null
    }
    isDragging = false
    document.body.style.overflow = ''
    document.body.style.touchAction = ''
  }

  function onTouchStart(e) {
    if (e.touches.length !== 1) return

    const touch = e.touches[0]
    const rect = element.getBoundingClientRect()
    offsetX = touch.clientX - rect.left
    offsetY = touch.clientY - rect.top
    startX = touch.clientX
    startY = touch.clientY
    isDragging = false
  }

  function onTouchMove(e) {
    if (e.touches.length !== 1) return

    const touch = e.touches[0]
    const dx = touch.clientX - startX
    const dy = touch.clientY - startY

    // Start dragging after 10px movement threshold
    if (!isDragging && Math.abs(dx) + Math.abs(dy) < 10) return

    if (!isDragging) {
      isDragging = true

      // Prevent scrolling while dragging
      document.body.style.overflow = 'hidden'
      document.body.style.touchAction = 'none'

      // Create floating clone
      const html = element.outerHTML
      clone = document.createElement('div')
      clone.innerHTML = html
      clone = clone.firstElementChild
      clone.classList.add('touch-clone')
      clone.style.cssText = `
        position: fixed;
        z-index: 10000;
        pointer-events: none;
        width: ${cloneWidth}px;
        height: ${cloneHeight}px;
        opacity: 0.85;
        transform: scale(1.05);
        box-shadow: 0 8px 32px rgba(0,0,0,0.5);
        border-radius: 6px;
        overflow: hidden;
        background: var(--surface-2);
        transition: none;
      `
      document.body.appendChild(clone)

      // Dim the original
      element.style.opacity = '0.3'
    }

    // Move clone
    if (clone) {
      clone.style.left = `${touch.clientX - offsetX}px`
      clone.style.top = `${touch.clientY - offsetY}px`
    }

    // Detect drop target
    const target = findDropTarget(touch.clientX, touch.clientY)
    highlightTarget(target)

    // Prevent default to stop scrolling
    e.preventDefault()
  }

  function onTouchEnd(e) {
    if (isDragging && currentTarget) {
      const itemId = getItemId()
      onDrop(itemId, currentTarget.id, currentTarget.type)
    }

    // Restore original element opacity
    if (element) {
      element.style.opacity = ''
    }

    cleanup()
  }

  function onTouchCancel() {
    if (element) {
      element.style.opacity = ''
    }
    cleanup()
  }

  element.addEventListener('touchstart', onTouchStart, { passive: true })
  element.addEventListener('touchmove', onTouchMove, { passive: false })
  element.addEventListener('touchend', onTouchEnd, { passive: true })
  element.addEventListener('touchcancel', onTouchCancel, { passive: true })

  return {
    destroy() {
      element.removeEventListener('touchstart', onTouchStart)
      element.removeEventListener('touchmove', onTouchMove)
      element.removeEventListener('touchend', onTouchEnd)
      element.removeEventListener('touchcancel', onTouchCancel)
      cleanup()
    }
  }
}
