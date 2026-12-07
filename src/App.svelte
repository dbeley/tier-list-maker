<script>
  import { toPng } from 'html-to-image'
  import { store } from './lib/stores.svelte.js'
  import ImageSearch from './lib/ImageSearch.svelte'
  import UnrankedPool from './lib/UnrankedPool.svelte'
  import TierRow from './lib/TierRow.svelte'
  import Settings from './lib/Settings.svelte'
  import AiGenerate from './lib/AiGenerate.svelte'

  let tierListEl = $state(null)
  let exporting = $state(false)
  let aiOpen = $state(false)
  let editingTitle = $state(false)
  let titleDraft = $state('')
  let toast = $state('')
  let toastAction = $state(null)
  let toastTimer = null

  // "Removed X — Undo" toast, driven by the store
  $effect(() => {
    const removed = store.lastRemoved
    if (!removed) return
    showToast(`Removed “${removed.item.name}”`, 'Undo', () => store.undoRemove())
  })

  function showToast(message, actionLabel, action) {
    clearTimeout(toastTimer)
    toast = message
    toastAction = actionLabel ? { label: actionLabel, run: action } : null
    toastTimer = setTimeout(() => {
      toast = ''
      toastAction = null
    }, 6000)
  }

  function handleDrop(itemId, targetKey, index) {
    store.moveItem(itemId, targetKey, index)
  }

  function startTitleEdit() {
    titleDraft = store.title
    editingTitle = true
  }

  function commitTitle() {
    if (!editingTitle) return
    editingTitle = false
    store.setTitle(titleDraft)
  }

  function titleKeydown(e) {
    if (e.key === 'Enter') commitTitle()
    else if (e.key === 'Escape') editingTitle = false
  }

  async function exportToImage() {
    if (!tierListEl || exporting) return
    exporting = true
    try {
      const dataUrl = await toPng(tierListEl, {
        backgroundColor: '#0f0f1a',
        pixelRatio: 2,
        style: { padding: '24px' },
      })

      const name = (store.title || 'tier-list').replace(/[^a-z0-9]+/gi, '_').toLowerCase()
      const link = document.createElement('a')
      link.download = `${name}_tierlist.png`
      link.href = dataUrl
      link.click()
    } catch (err) {
      console.error('Export failed:', err)
      showToast('Export failed. Try again, or export the JSON instead.')
    } finally {
      exporting = false
    }
  }
</script>

<div class="app">
  <header class="app-header">
    <div class="header-left">
      {#if editingTitle}
        <input
          class="title-input"
          bind:value={titleDraft}
          onblur={commitTitle}
          onkeydown={titleKeydown}
          maxlength="80"
          aria-label="Tier list title"
        />
      {:else}
        <button class="app-title" onclick={startTitleEdit} title="Rename this tier list">
          {store.title}
        </button>
      {/if}
      <span class="item-count">{store.itemCount} item{store.itemCount === 1 ? '' : 's'}</span>
    </div>
    <div class="header-right">
      <button class="btn btn-ghost" onclick={() => (aiOpen = true)} title="Generate items with an LLM">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M12 3v3m0 12v3M3 12h3m12 0h3" />
          <circle cx="12" cy="12" r="4" />
        </svg>
        Generate with AI
      </button>
      <button class="btn btn-export" onclick={exportToImage} disabled={exporting} title="Export as PNG">
        {#if exporting}
          <span class="export-spinner"></span>
        {:else}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7,10 12,15 17,10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        {/if}
        Export PNG
      </button>
    </div>
  </header>

  <main class="app-main">
    <aside class="sidebar">
      <ImageSearch />
      <UnrankedPool
        onDrop={handleDrop}
        onRename={(id, name) => store.renameItem(id, name)}
        onMoveBy={(id, delta) => store.moveBy(id, delta)}
        onMoveTierBy={(id, delta) => store.moveToTierBy(id, delta)}
      />
    </aside>

    <section class="tier-list-area" bind:this={tierListEl}>
      <div class="tier-list">
        {#each store.tiers as tier (tier.id)}
          <TierRow
            {tier}
            onRemoveItem={(id) => store.removeItem(id)}
            onRename={(id, name) => store.renameItem(id, name)}
            onDrop={handleDrop}
            onMoveBy={(id, delta) => store.moveBy(id, delta)}
            onMoveTierBy={(id, delta) => store.moveToTierBy(id, delta)}
          />
        {/each}
      </div>
      <p class="board-hint">
        Drag items between tiers · double-click (or F2) a name to rename · Alt+←/→ moves an item to the next tier
      </p>
    </section>
  </main>

  {#if toast}
    <div class="toast" role="status">
      <span>{toast}</span>
      {#if toastAction}
        <button onclick={() => { toastAction.run(); toast = ''; toastAction = null }}>{toastAction.label}</button>
      {/if}
    </div>
  {/if}

  <Settings />
  <AiGenerate bind:open={aiOpen} />
</div>

<style>
  .app {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .app-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 24px;
    background: rgba(22, 33, 62, 0.92);
    border-bottom: 1px solid var(--border);
    position: sticky;
    top: 0;
    z-index: 50;
    backdrop-filter: blur(10px);
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .app-title {
    font-size: 19px;
    font-weight: 700;
    color: var(--text);
    background: transparent;
    border: 1px solid transparent;
    border-radius: 5px;
    padding: 3px 6px;
    cursor: text;
    max-width: 46vw;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: inherit;
    text-align: left;
  }

  .app-title:hover {
    border-color: var(--border);
  }

  .title-input {
    font-size: 19px;
    font-weight: 700;
    color: var(--text);
    background: var(--surface-1);
    border: 1px solid var(--accent);
    border-radius: 5px;
    padding: 3px 6px;
    outline: none;
    font-family: inherit;
    max-width: 46vw;
  }

  .item-count {
    font-size: 11px;
    color: var(--text-muted);
    background: var(--surface-3);
    padding: 2px 8px;
    border-radius: 10px;
    white-space: nowrap;
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .btn {
    padding: 8px 13px;
    border: none;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 6px;
    font-family: inherit;
    transition: background 0.15s, opacity 0.15s;
    white-space: nowrap;
  }

  .btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .btn-export {
    background: var(--accent);
    color: #fff;
  }

  .btn-export:hover:not(:disabled) {
    background: var(--accent-hover);
  }

  .btn-ghost {
    background: transparent;
    color: var(--text-muted);
    border: 1px solid var(--border);
  }

  .btn-ghost:hover {
    color: var(--text);
    border-color: var(--accent);
  }

  .export-spinner {
    width: 13px;
    height: 13px;
    border: 2px solid rgba(255, 255, 255, 0.3);
    border-top-color: #fff;
    border-radius: 50%;
    animation: spin 0.6s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .app-main {
    display: flex;
    gap: 20px;
    padding: 20px 24px 40px;
    flex: 1;
    align-items: flex-start;
  }

  .sidebar {
    width: 340px;
    min-width: 340px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    position: sticky;
    top: 76px;
    max-height: calc(100vh - 100px);
    overflow-y: auto;
    padding-bottom: 8px;
  }

  .tier-list-area {
    flex: 1;
    min-width: 0;
  }

  .tier-list {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--border);
    border-radius: 10px;
    overflow: hidden;
    background: var(--surface-1);
  }

  .board-hint {
    margin: 10px 2px 0;
    font-size: 11px;
    color: var(--text-muted);
    opacity: 0.75;
  }

  .toast {
    position: fixed;
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 12px;
    background: var(--surface-3);
    border: 1px solid var(--border);
    color: var(--text);
    font-size: 13px;
    padding: 10px 14px;
    border-radius: 8px;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
    z-index: 150;
    max-width: 90vw;
  }

  .toast button {
    background: transparent;
    border: none;
    color: var(--accent);
    font-weight: 600;
    font-size: 13px;
    cursor: pointer;
    font-family: inherit;
  }

  @media (max-width: 980px) {
    .app-main {
      flex-direction: column;
      padding: 16px 12px 40px;
    }

    .sidebar {
      width: 100%;
      min-width: 0;
      position: static;
      max-height: none;
      overflow: visible;
    }

    .app-header {
      padding: 10px 12px;
      flex-wrap: wrap;
    }

    .app-title {
      max-width: 60vw;
      font-size: 17px;
    }
  }
</style>
