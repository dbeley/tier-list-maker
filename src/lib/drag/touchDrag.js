// Touch drag & drop.
//
// Design notes:
//  * a long press (~220 ms) starts the drag, so normal page scrolling still works
//  * the page auto-scrolls near the top/bottom edge while dragging, so tiers
//    that are off-screen stay reachable (the old version froze scrolling)
//  * the floating clone is pointer-events:none, so element hit-testing is direct
//  * drop resolution is shared with HTML5 DnD (resolveDropPoint)

import { resolveDropPoint } from './dropTargets.js'

const HOLD_MS = 220
const MOVE_TOLERANCE = 10
const EDGE = 90
const SCROLL_STEP = 14

const INTERACTIVE = 'input, textarea, select, button, a, [contenteditable="true"]'

export function initTouchDrag(options) {
  const {
    element,
    getItemId,
    onDrop,
    getLabel = () => '',
    cloneWidth = 80,
    cloneHeight = 90,
  } = options

  let clone = null
  let holdTimer = null
  let rafId = null
  let dragging = false
  let startX = 0
  let startY = 0
  let lastX = 0
  let lastY = 0
  let offsetX = 0
  let offsetY = 0
  let currentTarget = null
  let scrollSpeed = 0

  function clearHold() {
    if (holdTimer) {
      clearTimeout(holdTimer)
      holdTimer = null
    }
  }

  function highlight(target) {
    if (currentTarget?.element && currentTarget.element !== target?.element) {
      currentTarget.element.classList.remove('touch-drop-target')
    }
    currentTarget = target
    if (target?.element) target.element.classList.add('touch-drop-target')
  }

  function autoScroll() {
    if (!dragging) return
    if (scrollSpeed !== 0) window.scrollBy(0, scrollSpeed)
    // re-resolve because the layout moved under the finger
    const target = resolveDropPoint(lastX, lastY)
    highlight(target)
    rafId = requestAnimationFrame(autoScroll)
  }

  function startDrag(touch) {
    dragging = true
    currentTarget = null

    clone = element.cloneNode(true)
    clone.classList.add('touch-clone')
    clone.removeAttribute('data-item-id')
    clone.style.cssText = `
      position: fixed;
      left: ${touch.clientX - offsetX}px;
      top: ${touch.clientY - offsetY}px;
      width: ${cloneWidth}px;
      height: ${cloneHeight}px;
      z-index: 10000;
      pointer-events: none;
      opacity: 0.9;
      transform: scale(1.06);
      box-shadow: 0 10px 30px rgba(0,0,0,0.55);
      border-radius: 6px;
      overflow: hidden;
      background: var(--surface-2);
      transition: none;
    `
    document.body.appendChild(clone)
    element.style.opacity = '0.3'
    document.body.classList.add('is-dragging')
    if (navigator.vibrate) navigator.vibrate(8)
    rafId = requestAnimationFrame(autoScroll)
  }

  function moveClone(x, y) {
    if (!clone) return
    clone.style.left = `${x - offsetX}px`
    clone.style.top = `${y - offsetY}px`
  }

  function cleanup() {
    clearHold()
    if (rafId) cancelAnimationFrame(rafId)
    rafId = null
    scrollSpeed = 0
    clone?.remove()
    clone = null
    element.style.opacity = ''
    document.body.classList.remove('is-dragging')
    if (currentTarget?.element) currentTarget.element.classList.remove('touch-drop-target')
    currentTarget = null
    dragging = false
  }

  function onTouchStart(e) {
    if (e.touches.length !== 1) return
    if (e.target.closest?.(INTERACTIVE)) return

    const touch = e.touches[0]
    const rect = element.getBoundingClientRect()
    offsetX = Math.min(touch.clientX - rect.left, rect.width)
    offsetY = Math.min(touch.clientY - rect.top, rect.height)
    startX = lastX = touch.clientX
    startY = lastY = touch.clientY
    dragging = false

    clearHold()
    holdTimer = setTimeout(() => {
      holdTimer = null
      startDrag({ clientX: lastX, clientY: lastY })
    }, HOLD_MS)
  }

  function onTouchMove(e) {
    if (e.touches.length !== 1) return
    const touch = e.touches[0]
    lastX = touch.clientX
    lastY = touch.clientY

    if (!dragging) {
      // movement before the hold delay means the user wants to scroll
      if (Math.abs(touch.clientX - startX) > MOVE_TOLERANCE || Math.abs(touch.clientY - startY) > MOVE_TOLERANCE) {
        clearHold()
      }
      return
    }

    e.preventDefault()
    moveClone(touch.clientX, touch.clientY)

    if (touch.clientY < EDGE) scrollSpeed = -SCROLL_STEP
    else if (touch.clientY > window.innerHeight - EDGE) scrollSpeed = SCROLL_STEP
    else scrollSpeed = 0

    highlight(resolveDropPoint(touch.clientX, touch.clientY))
  }

  function onTouchEnd(e) {
    clearHold()
    if (dragging) {
      const itemId = getItemId()
      // resolve at the finger's final position: the rAF loop may not have run
      // since the last move, and auto-scrolling moves the rows underneath.
      const last = e.changedTouches?.[0]
      const target = last ? resolveDropPoint(last.clientX, last.clientY) : currentTarget
      if (target && itemId) {
        onDrop(itemId, target.id, target.index, target.type)
      }
    }
    cleanup()
  }

  const opts = { passive: false }
  element.addEventListener('touchstart', onTouchStart, { passive: true })
  element.addEventListener('touchmove', onTouchMove, opts)
  element.addEventListener('touchend', onTouchEnd, { passive: true })
  element.addEventListener('touchcancel', onTouchEnd, { passive: true })

  return {
    destroy() {
      element.removeEventListener('touchstart', onTouchStart)
      element.removeEventListener('touchmove', onTouchMove)
      element.removeEventListener('touchend', onTouchEnd)
      element.removeEventListener('touchcancel', onTouchEnd)
      cleanup()
    },
  }
}
