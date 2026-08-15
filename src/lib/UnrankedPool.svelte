<script>
  import { onMount, onDestroy } from 'svelte'
  import TierItem from './TierItem.svelte'
  import { store } from './stores.svelte.js'
  import { registerZone, unregisterZone } from './dropZoneRegistry.js'

  let { onDrop } = $props()

  let isDragOver = $state(false)
  let poolEl = $state(null)

  onMount(() => {
    registerZone('unranked', poolEl, 'unranked')
  })

  onDestroy(() => {
    unregisterZone('unranked')
  })

  $effect(() => {
    if (poolEl) {
      registerZone('unranked', poolEl, 'unranked')
      return () => unregisterZone('unranked')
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
      store.moveItem(itemId, 'unranked')
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={poolEl}
  class="unranked-pool"
  class:drag-over={isDragOver}
  data-drop-id="unranked"
  ondragover={handleDragOver}
  ondragleave={handleDragLeave}
  ondrop={handleDrop}
>
  <div class="pool-header">
    <h3>Unranked Items</h3>
    <span class="pool-count">{store.unranked.length}</span>
  </div>
  <div class="pool-items">
    {#each store.unranked as item (item.id)}
      <TierItem
        {item}
        onRemove={(id) => store.removeItem(id)}
        {onDrop}
      />
    {/each}
    {#if store.unranked.length === 0}
      <div class="pool-empty">
        Search for images above or type item names to add them here.
        Then drag them into the tier rows below.
      </div>
    {/if}
  </div>
</div>

<style>
  .unranked-pool {
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 16px;
    min-height: 120px;
    transition: background 0.15s, border-color 0.15s;
  }

  .unranked-pool.drag-over {
    background: rgba(255,255,255,0.04);
    border-color: var(--accent);
  }

  .pool-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }

  .pool-header h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--text);
  }

  .pool-count {
    background: var(--surface-3);
    color: var(--text-muted);
    font-size: 12px;
    font-weight: 500;
    padding: 2px 8px;
    border-radius: 10px;
  }

  .pool-items {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    min-height: 60px;
  }

  .pool-empty {
    color: var(--text-muted);
    font-size: 13px;
    font-style: italic;
    padding: 16px;
    text-align: center;
    width: 100%;
    opacity: 0.6;
  }
</style>
