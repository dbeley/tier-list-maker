<script>
  import { tick } from 'svelte'
  import { initTouchDrag } from './drag/touchDrag.js'

  let {
    item,
    onRemove,
    onRename,
    onDrop,
    onMoveBy,
    onMoveTierBy,
    removable = true,
  } = $props()

  let isDragging = $state(false)
  let itemEl = $state(null)
  let imgError = $state(false)
  let editing = $state(false)
  let draft = $state('')
  let inputEl = $state(null)
  let cancelNext = false
  let lastThumb = null

  const imageSrc = $derived(item.thumbnail || item.imageUrl || '')

  // reset the broken-image flag when the image changes (e.g. after an import)
  $effect(() => {
    const src = imageSrc
    if (src !== lastThumb) {
      lastThumb = src
      imgError = false
    }
  })

  $effect(() => {
    if (!itemEl) return
    const drag = initTouchDrag({
      element: itemEl,
      getItemId: () => item.id,
      onDrop: (itemId, targetId, index, type) => onDrop?.(itemId, targetId, index, type),
    })
    return () => drag.destroy()
  })

  function handleDragStart(e) {
    if (editing) {
      e.preventDefault()
      return
    }
    isDragging = true
    e.dataTransfer.setData('text/plain', item.id)
    e.dataTransfer.effectAllowed = 'move'
  }

  function handleDragEnd() {
    isDragging = false
  }

  async function startEdit(e) {
    e?.stopPropagation()
    editing = true
    draft = item.name
    cancelNext = false
    await tick()
    inputEl?.focus()
    inputEl?.select()
  }

  function commit() {
    if (!editing) return
    const next = draft.trim()
    editing = false
    if (next && next !== item.name) onRename?.(item.id, next)
  }

  function cancel() {
    cancelNext = true
    editing = false
  }

  function handleKeydown(e) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      cancel()
      return
    }
    if (e.key === 'Enter') {
      e.stopPropagation()
      commit()
      return
    }
    // keep arrow keys / space from being swallowed by the input
    e.stopPropagation()
  }

  function handleBlur() {
    if (cancelNext) {
      cancelNext = false
      return
    }
    commit()
  }

  function handleItemKeydown(e) {
    if (editing) return
    if (e.key === 'F2') {
      e.preventDefault()
      startEdit(e)
      return
    }
    if (!e.altKey) return
    if (e.key === 'ArrowLeft') { e.preventDefault(); onMoveTierBy?.(item.id, -1) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); onMoveTierBy?.(item.id, 1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); onMoveBy?.(item.id, -1) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); onMoveBy?.(item.id, 1) }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  bind:this={itemEl}
  class="tier-item"
  class:dragging={isDragging}
  class:editing
  data-item-id={item.id}
  draggable={!editing}
  ondragstart={handleDragStart}
  ondragend={handleDragEnd}
  ondblclick={startEdit}
  onclick={() => itemEl?.focus({ preventScroll: true })}
  onkeydown={handleItemKeydown}
  role="listitem"
  tabindex="-1"
  aria-label={item.name}
  title={editing ? '' : `${item.name} — double-click to rename`}
>
  {#if imageSrc && !imgError}
    <img
      class="tier-item-img"
      src={imageSrc}
      alt=""
      loading="lazy"
      decoding="async"
      draggable="false"
      crossorigin="anonymous"
      onerror={() => (imgError = true)}
    />
  {:else}
    <div class="tier-item-placeholder">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <polyline points="21,15 16,10 5,21" />
      </svg>
    </div>
  {/if}

  {#if editing}
    <input
      bind:this={inputEl}
      class="tier-item-input"
      bind:value={draft}
      maxlength="60"
      onkeydown={handleKeydown}
      onblur={handleBlur}
      ondragstart={(e) => e.stopPropagation()}
      draggable="false"
      aria-label="Item name"
    />
  {:else}
    <span class="tier-item-name">{item.name}</span>
  {/if}

  {#if !editing}
    <div class="tier-item-actions">
      <button
        class="tier-item-btn"
        onclick={(e) => startEdit(e)}
        title="Rename"
        aria-label="Rename {item.name}"
      >
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </button>
      {#if removable}
        <button
          class="tier-item-btn tier-item-btn--danger"
          onclick={(e) => { e.stopPropagation(); onRemove?.(item.id) }}
          title="Remove"
          aria-label="Remove {item.name}"
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      {/if}
    </div>
  {/if}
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
    transition: transform 0.15s, box-shadow 0.15s, opacity 0.15s, border-color 0.15s;
    user-select: none;
    -webkit-user-select: none;
  }

  .tier-item:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .tier-item:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
    z-index: 10;
  }

  .tier-item:active {
    cursor: grabbing;
  }

  .tier-item.dragging {
    opacity: 0.4;
    transform: scale(0.95);
  }

  .tier-item.editing {
    border-color: var(--accent);
    cursor: default;
  }

  .tier-item-img {
    width: 100%;
    height: 60px;
    object-fit: contain;
    padding: 4px;
    pointer-events: none;
    background: var(--surface-1);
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
    line-height: 1.25;
    padding: 3px 4px;
    text-align: center;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    width: 100%;
    color: var(--text);
    pointer-events: none;
  }

  .tier-item-input {
    width: calc(100% - 8px);
    margin: 2px 4px 4px;
    padding: 2px 4px;
    font-size: 10px;
    font-family: inherit;
    text-align: center;
    color: var(--text);
    background: var(--surface-1);
    border: 1px solid var(--accent);
    border-radius: 3px;
    outline: none;
  }

  .tier-item-actions {
    position: absolute;
    top: 2px;
    right: 2px;
    display: flex;
    gap: 2px;
    opacity: 0;
    transition: opacity 0.15s;
    z-index: 5;
  }

  .tier-item:hover .tier-item-actions,
  .tier-item:focus-within .tier-item-actions {
    opacity: 1;
  }

  .tier-item-btn {
    width: 18px;
    height: 18px;
    border: none;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.65);
    color: #fff;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
  }

  .tier-item-btn:hover {
    background: var(--accent);
  }

  .tier-item-btn--danger:hover {
    background: var(--danger);
  }

  /* touch: the buttons cannot be revealed by hover, so keep them visible */
  @media (hover: none) and (pointer: coarse) {
    .tier-item-actions {
      opacity: 1;
    }
    .tier-item-btn {
      width: 22px;
      height: 22px;
    }
  }
</style>
