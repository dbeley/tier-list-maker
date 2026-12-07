<script>
  import TierItem from './TierItem.svelte'
  import { store } from './stores.svelte.js'
  import { registerZone, unregisterZone } from './drag/dropZoneRegistry.js'
  import { resolveDropPoint } from './drag/dropTargets.js'

  let { onDrop, onRename, onMoveBy, onMoveTierBy } = $props()

  let isDragOver = $state(false)
  let poolEl = $state(null)

  $effect(() => {
    if (!poolEl) return
    registerZone('unranked', poolEl, 'unranked')
    return () => unregisterZone('unranked')
  })

  function handleDragOver(e) {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    const point = resolveDropPoint(e.clientX, e.clientY)
    isDragOver = point?.id === 'unranked'
  }

  function handleDragLeave(e) {
    if (!poolEl?.contains(e.relatedTarget)) isDragOver = false
  }

  function handleDrop(e) {
    e.preventDefault()
    isDragOver = false
    const itemId = e.dataTransfer.getData('text/plain')
    if (!itemId) return
    const point = resolveDropPoint(e.clientX, e.clientY)
    onDrop?.(itemId, 'unranked', point?.id === 'unranked' ? point.index : undefined)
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
  role="group"
  aria-label="Unranked items"
>
  <div class="pool-header">
    <h3>Unranked <span class="pool-count">{store.unranked.length}</span></h3>
    {#if store.unranked.length > 0}
      <button class="pool-clear" onclick={() => store.clearUnranked()} title="Remove all unranked items">
        Clear
      </button>
    {/if}
  </div>
  <div class="pool-items" role="list">
    {#each store.unranked as item (item.id)}
      <TierItem
        {item}
        onRemove={(id) => store.removeItem(id)}
        {onRename}
        {onDrop}
        {onMoveBy}
        {onMoveTierBy}
      />
    {/each}
    {#if store.unranked.length === 0}
      <div class="pool-empty">
        Search for images, add a name, or generate a list with AI — items land here first.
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
    background: rgba(255, 255, 255, 0.04);
    border-color: var(--accent);
  }

  .pool-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
    gap: 8px;
  }

  .pool-header h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--text);
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .pool-count {
    background: var(--surface-3);
    color: var(--text-muted);
    font-size: 12px;
    font-weight: 500;
    padding: 2px 8px;
    border-radius: 10px;
  }

  .pool-clear {
    background: transparent;
    border: 1px solid var(--border);
    color: var(--text-muted);
    font-size: 11px;
    padding: 3px 8px;
    border-radius: 4px;
    cursor: pointer;
  }

  .pool-clear:hover {
    color: var(--danger);
    border-color: var(--danger);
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
    opacity: 0.7;
    line-height: 1.5;
  }
</style>
