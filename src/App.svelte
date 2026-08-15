<script>
  import { toPng } from 'html-to-image'
  import { tiers, unranked, title, moveItem, removeItem } from './lib/stores.svelte.js'
  import ImageSearch from './lib/ImageSearch.svelte'
  import UnrankedPool from './lib/UnrankedPool.svelte'
  import TierRow from './lib/TierRow.svelte'
  import Settings from './lib/Settings.svelte'

  let tierListEl = $state(null)
  let exporting = $state(false)

  async function exportToImage() {
    if (!tierListEl || exporting) return
    exporting = true

    try {
      const dataUrl = await toPng(tierListEl, {
        backgroundColor: '#1a1a2e',
        pixelRatio: 2,
        style: {
          padding: '20px',
        },
      })

      const link = document.createElement('a')
      link.download = `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_tierlist.png`
      link.href = dataUrl
      link.click()
    } catch (err) {
      console.error('Export failed:', err)
      alert('Export failed. Try a simpler tier list.')
    } finally {
      exporting = false
    }
  }

  function handleMoveItem(itemId, targetTierId) {
    moveItem(itemId, targetTierId)
  }

  function handleRemoveItem(itemId) {
    removeItem(itemId)
  }
</script>

<div class="app">
  <header class="app-header">
    <div class="header-left">
      <h1 class="app-title">{title}</h1>
    </div>
    <div class="header-right">
      <button
        class="btn btn-export"
        onclick={exportToImage}
        disabled={exporting}
        title="Export as PNG"
      >
        {#if exporting}
          <span class="export-spinner"></span>
        {:else}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7,10 12,15 17,10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
        {/if}
        Export PNG
      </button>
    </div>
  </header>

  <main class="app-main">
    <aside class="sidebar">
      <ImageSearch />
      <UnrankedPool />
    </aside>

    <section class="tier-list-area" bind:this={tierListEl}>
      <div class="tier-list">
        {#each tiers as tier (tier.id)}
          <TierRow
            {tier}
            onMoveItem={handleMoveItem}
            onRemoveItem={handleRemoveItem}
          />
        {/each}
      </div>
    </section>
  </main>

  <Settings />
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
    padding: 16px 24px;
    background: var(--surface-2);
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
  }

  .app-title {
    font-size: 20px;
    font-weight: 700;
    margin: 0;
    color: var(--text);
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .btn {
    padding: 8px 14px;
    border: none;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.15s, opacity 0.15s;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .btn-export {
    background: var(--accent);
    color: white;
  }

  .btn-export:hover:not(:disabled) {
    background: var(--accent-hover);
  }

  .export-spinner {
    width: 14px;
    height: 14px;
    border: 2px solid rgba(255,255,255,0.3);
    border-top-color: white;
    border-radius: 50%;
    animation: spin 0.6s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .app-main {
    display: flex;
    gap: 20px;
    padding: 20px 24px;
    flex: 1;
  }

  .sidebar {
    width: 340px;
    min-width: 340px;
    display: flex;
    flex-direction: column;
    gap: 16px;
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
  }

  /* Responsive */
  @media (max-width: 900px) {
    .app-main {
      flex-direction: column;
    }

    .sidebar {
      width: 100%;
      min-width: 0;
    }
  }
</style>
