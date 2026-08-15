<script>
  import { onMount, onDestroy } from 'svelte'
  import TierItem from './TierItem.svelte'
  import { store } from './stores.svelte.js'
  import { registerZone, unregisterZone } from './dropZoneRegistry.js'

  let { tier, onRemoveItem, onDrop } = $props()

  let isDragOver = $state(false)
  let rowEl = $state(null)

  onMount(() => {
    registerZone(tier.id, rowEl, 'tier')
  })

  onDestroy(() => {
    unregisterZone(tier.id)
  })

  $effect(() => {
    if (rowEl) {
      registerZone(tier.id, rowEl, 'tier')
      return () => unregisterZone(tier.id)
    }
  })

  function handleDragOver(e) {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    isDragOver = true
  }

  function handleDragLeave() {
    isDragOver = false
  }

  function handleDrop(e) {
    e.preventDefault()
    isDragOver = false
    const itemId = e.dataTransfer.getData('text/plain')
    if (itemId) {
      store.moveItem(itemId, tier.id)
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={rowEl}
  class="tier-row"
  class:drag-over={isDragOver}
  data-drop-id={tier.id}
  ondragover={handleDragOver}
  ondragleave={handleDragLeave}
  ondrop={handleDrop}
  role="list"
>
  <div class="tier-label" style="background: {tier.color}">
    <span class="tier-label-text">{tier.name}</span>
  </div>
  <div class="tier-items">
    {#each tier.items as item (item.id)}
      <TierItem
        {item}
        onRemove={onRemoveItem}
        {onDrop}
      />
    {/each}
    {#if tier.items.length === 0}
      <div class="tier-empty">Drop items here</div>
    {/if}
  </div>
</div>

<style>
  .tier-row {
    display: flex;
    min-height: 90px;
    border-bottom: 1px solid var(--border);
    transition: background 0.15s;
  }

  .tier-row.drag-over {
    background: rgba(255,255,255,0.05);
  }

  .tier-row.drag-over .tier-items {
    background: rgba(255,255,255,0.03);
  }

  .tier-label {
    width: 80px;
    min-width: 80px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    font-size: 24px;
    color: #000;
    text-shadow: 0 1px 0 rgba(255,255,255,0.3);
    user-select: none;
  }

  .tier-label-text {
    font-family: 'Inter', system-ui, sans-serif;
  }

  .tier-items {
    flex: 1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    min-height: 80px;
    background: var(--surface-1);
    transition: background 0.15s;
  }

  .tier-empty {
    color: var(--text-muted);
    font-size: 13px;
    font-style: italic;
    opacity: 0.5;
    padding: 0 8px;
  }

  /* Touch drag highlight */
  :global(.touch-drop-target) {
    background: rgba(99, 102, 241, 0.15) !important;
    outline: 2px dashed var(--accent);
    outline-offset: -2px;
  }

  :global(.touch-clone) {
    touch-action: none;
    -webkit-touch-callout: none;
  }
</style>
