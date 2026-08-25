<script>
  import { initTouchDrag } from './touchDrag.js'
  import { getDropTargets } from './dropZoneRegistry.js'

  let { item, onDragStart, onRemove, onDrop } = $props()

  let isDragging = $state(false)
  let itemEl = $state(null)
  let imgError = $state(false)

  function handleDragStart(e) {
    isDragging = true
    e.dataTransfer.setData('text/plain', item.id)
    e.dataTransfer.effectAllowed = 'move'
    onDragStart?.(item.id)
  }

  function handleDragEnd() {
    isDragging = false
  }

  function handleImgError() {
    imgError = true
  }

  $effect(() => {
    if (!itemEl) return
    const destroy = initTouchDrag({
      element: itemEl,
      getItemId: () => item.id,
      getDropTargets,
      onDrop: (itemId, targetId, targetType) => {
        onDrop?.(itemId, targetId, targetType)
      },
    })
    return destroy
  })
</script>

<div
  bind:this={itemEl}
  class="tier-item"
  class:dragging={isDragging}
  draggable="true"
  ondragstart={handleDragStart}
  ondragend={handleDragEnd}
  role="listitem"
  title={item.name}
>
  {#if (item.thumbnail || item.imageUrl) && !imgError}
    <img
      class="tier-item-img"
      src={item.thumbnail || item.imageUrl}
      alt={item.name}
      loading="lazy"
      draggable="false"
      onerror={handleImgError}
    />
  {:else}
    <div class="tier-item-placeholder">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
        <circle cx="8.5" cy="8.5" r="1.5"/>
        <polyline points="21,15 16,10 5,21"/>
      </svg>
    </div>
  {/if}
  <span class="tier-item-name">{item.name}</span>
  <button class="tier-item-remove" onclick={() => onRemove(item.id)} title="Remove">×</button>
</div>

<style>
  .tier-item {
    position: relative;
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    width: 80px;
    height: 90px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 6px;
    cursor: grab;
    overflow: hidden;
    transition: transform 0.15s, box-shadow 0.15s, opacity 0.15s;
    user-select: none;
    -webkit-user-select: none;
    touch-action: none;
  }

  .tier-item:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
    z-index: 10;
  }

  .tier-item:active {
    cursor: grabbing;
  }

  .tier-item.dragging {
    opacity: 0.4;
    transform: scale(0.95);
  }

  .tier-item-img {
    width: 100%;
    height: 60px;
    object-fit: cover;
    pointer-events: none;
  }

  .tier-item-placeholder {
    width: 100%;
    height: 60px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--surface-3);
    color: var(--text-muted);
    pointer-events: none;
  }

  .tier-item-name {
    font-size: 10px;
    padding: 2px 4px;
    text-align: center;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    width: 100%;
    color: var(--text);
    pointer-events: none;
  }

  .tier-item-remove {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 18px;
    height: 18px;
    border: none;
    border-radius: 50%;
    background: rgba(0,0,0,0.6);
    color: white;
    font-size: 12px;
    line-height: 1;
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.15s;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    z-index: 5;
  }

  .tier-item:hover .tier-item-remove {
    opacity: 1;
  }

  .tier-item-remove:hover {
    background: var(--danger);
  }

  @media (hover: none) and (pointer: coarse) {
    .tier-item-remove {
      opacity: 1;
    }
  }
</style>
