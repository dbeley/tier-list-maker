<script>
  import { store } from './stores.svelte.js'
  import { clearCache } from './api/cache.js'

  let isOpen = $state(false)
  let newTierName = $state('')
  let newTierColor = $state('#888888')
  let importJson = $state('')
  let showImport = $state(false)
  let importMessage = $state('')
  let importOk = $state(false)
  let cacheMessage = $state('')
  // drafts keep the store strict without eating spaces while typing
  let titleDraft = $state(null)
  let nameDrafts = $state({})

  function commitTitle() {
    if (titleDraft === null) return
    store.setTitle(titleDraft)
    titleDraft = null
  }

  function commitTierName(tier) {
    const value = nameDrafts[tier.id]
    if (value === undefined) return
    delete nameDrafts[tier.id]
    store.updateTier(tier.id, { name: value })
  }

  function handleAddTier() {
    if (store.addTier(newTierName.trim(), newTierColor)) {
      newTierName = ''
      newTierColor = '#888888'
    }
  }

  function download(filename, content, type) {
    const blob = new Blob([content], { type })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function handleExport() {
    const safeTitle = (store.title || 'tier-list').replace(/[^a-z0-9]+/gi, '_').toLowerCase()
    download(`${safeTitle}_tierlist.json`, store.exportData(), 'application/json')
  }

  function handleImport(text) {
    const source = text ?? importJson
    const result = store.importData(source)
    importOk = result.ok
    if (result.ok) {
      importMessage = `Imported ${result.items} item${result.items === 1 ? '' : 's'} across ${result.tiers} tiers.`
      importJson = ''
      showImport = false
    } else {
      importMessage = result.error || 'Import failed.'
    }
  }

  function handleFileImport(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => handleImport(String(reader.result || ''))
    reader.onerror = () => {
      importOk = false
      importMessage = 'Could not read that file.'
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  function handleReset() {
    if (confirm('Reset the whole board? Tiers, items and title are cleared. This cannot be undone.')) {
      store.resetAll()
      importMessage = ''
    }
  }

  function clearImageCache() {
    clearCache()
    cacheMessage = 'Image cache cleared.'
    setTimeout(() => (cacheMessage = ''), 2500)
  }

  function onWindowKeydown(e) {
    if (e.key === 'Escape' && isOpen) isOpen = false
  }
</script>

<svelte:window onkeydown={onWindowKeydown} />

<button
  class="settings-toggle"
  onclick={() => (isOpen = !isOpen)}
  title="Settings"
  aria-label="Settings"
  aria-expanded={isOpen}
>
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
</button>

{#if isOpen}
  <div class="settings-panel" role="dialog" aria-label="Settings">
    <div class="panel-head">
      <h4>Settings</h4>
      <button class="panel-close" onclick={() => (isOpen = false)} aria-label="Close settings">×</button>
    </div>

    <section class="settings-section">
      <label class="section-label" for="settings-title">List title</label>
      <input
        id="settings-title"
        type="text"
        value={titleDraft ?? store.title}
        oninput={(e) => (titleDraft = e.target.value)}
        onblur={commitTitle}
        onkeydown={(e) => e.key === 'Enter' && e.target.blur()}
        class="settings-input"
        placeholder="My Tier List"
        maxlength="80"
      />
    </section>

    <section class="settings-section">
      <span class="section-label">Tiers</span>
      <div class="tier-list-editor">
        {#each store.tiers as tier, i (tier.id)}
          <div class="tier-editor-row">
            <input
              type="color"
              value={tier.color}
              oninput={(e) => store.updateTier(tier.id, { color: e.target.value })}
              class="tier-color-input"
              aria-label="Colour of tier {tier.name}"
            />
            <input
              type="text"
              value={nameDrafts[tier.id] ?? tier.name}
              oninput={(e) => (nameDrafts[tier.id] = e.target.value)}
              onblur={() => commitTierName(tier)}
              onkeydown={(e) => e.key === 'Enter' && e.target.blur()}
              class="tier-name-input"
              placeholder="Tier name"
              maxlength="12"
              aria-label="Name of tier {i + 1}"
            />
            <button
              class="icon-btn"
              onclick={() => store.moveTier(tier.id, -1)}
              disabled={i === 0}
              title="Move up"
              aria-label="Move tier {tier.name} up"
            >↑</button>
            <button
              class="icon-btn"
              onclick={() => store.moveTier(tier.id, 1)}
              disabled={i === store.tiers.length - 1}
              title="Move down"
              aria-label="Move tier {tier.name} down"
            >↓</button>
            <button class="icon-btn danger" onclick={() => store.removeTier(tier.id)} title="Remove tier" aria-label="Remove tier {tier.name}">×</button>
          </div>
        {/each}
      </div>

      <div class="add-tier-form">
        <input
          type="text"
          bind:value={newTierName}
          placeholder="New tier"
          class="tier-name-input"
          maxlength="12"
          onkeydown={(e) => e.key === 'Enter' && handleAddTier()}
        />
        <input type="color" bind:value={newTierColor} class="tier-color-input" aria-label="Colour of the new tier" />
        <button class="btn btn-primary btn-sm" onclick={handleAddTier} disabled={!newTierName.trim()}>Add</button>
      </div>
      <p class="hint">Removing a tier sends its items back to Unranked.</p>
    </section>

    <section class="settings-section">
      <span class="section-label">Data</span>
      <div class="data-actions">
        <button class="btn btn-secondary" onclick={handleExport}>Export JSON</button>
        <button class="btn btn-secondary" onclick={() => (showImport = !showImport)}>Import JSON</button>
        <button class="btn btn-secondary" onclick={clearImageCache}>Clear image cache</button>
        <button class="btn btn-danger" onclick={handleReset}>Reset all</button>
      </div>

      {#if showImport}
        <div class="import-area">
          <textarea
            bind:value={importJson}
            placeholder="Paste a previously exported JSON…"
            class="import-textarea"
            rows="4"
          ></textarea>
          <div class="import-actions">
            <button class="btn btn-primary btn-sm" onclick={() => handleImport()} disabled={!importJson.trim()}>Import</button>
            <label class="btn btn-secondary btn-sm file-label">
              From file
              <input type="file" accept=".json,application/json" onchange={handleFileImport} hidden />
            </label>
          </div>
        </div>
      {/if}

      {#if importMessage}
        <p class="import-message" class:ok={importOk}>{importMessage}</p>
      {/if}
      {#if cacheMessage}
        <p class="import-message ok">{cacheMessage}</p>
      {/if}
      {#if store.storageError}
        <p class="import-message error">{store.storageError}</p>
      {/if}
    </section>

    <p class="shortcuts">
      Keyboard: <kbd>F2</kbd> rename · <kbd>Alt</kbd>+<kbd>←</kbd>/<kbd>→</kbd> change tier ·
      <kbd>Alt</kbd>+<kbd>↑</kbd>/<kbd>↓</kbd> reorder
    </p>
  </div>
{/if}

<style>
  .settings-toggle {
    position: fixed;
    bottom: 20px;
    right: 20px;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--surface-2);
    border: 1px solid var(--border);
    color: var(--text);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 120;
    transition: background 0.15s, transform 0.15s;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  }

  .settings-toggle:hover {
    background: var(--surface-3);
    transform: rotate(30deg);
  }

  .settings-panel {
    position: fixed;
    bottom: 72px;
    right: 20px;
    width: 340px;
    max-height: 74vh;
    overflow-y: auto;
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 16px;
    z-index: 120;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  }

  .panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }

  .panel-head h4 {
    margin: 0;
    font-size: 14px;
  }

  .panel-close {
    background: transparent;
    border: none;
    color: var(--text-muted);
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
  }

  .settings-section {
    margin-bottom: 16px;
  }

  .settings-section:last-of-type {
    margin-bottom: 8px;
  }

  .section-label {
    display: block;
    margin-bottom: 8px;
    font-size: 11px;
    font-weight: 600;
    color: var(--text-muted);
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .settings-input {
    width: 100%;
    padding: 8px 12px;
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 6px;
    color: var(--text);
    font-size: 14px;
    outline: none;
    font-family: inherit;
  }

  .settings-input:focus,
  .tier-name-input:focus {
    border-color: var(--accent);
  }

  .tier-list-editor {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .tier-editor-row {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .tier-color-input {
    width: 30px;
    height: 30px;
    flex: 0 0 30px;
    border: 1px solid var(--border);
    border-radius: 4px;
    cursor: pointer;
    padding: 2px;
    background: var(--surface-1);
  }

  .tier-name-input {
    flex: 1;
    min-width: 0;
    padding: 6px 8px;
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 4px;
    color: var(--text);
    font-size: 13px;
    outline: none;
    font-family: inherit;
  }

  .icon-btn {
    width: 26px;
    height: 28px;
    flex: 0 0 26px;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
    font-size: 13px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
  }

  .icon-btn:hover:not(:disabled) {
    background: var(--surface-3);
    color: var(--text);
  }

  .icon-btn:disabled {
    opacity: 0.25;
    cursor: not-allowed;
  }

  .icon-btn.danger:hover {
    background: rgba(239, 68, 68, 0.2);
    color: var(--danger);
  }

  .add-tier-form {
    display: flex;
    gap: 4px;
    margin-top: 8px;
  }

  .hint {
    margin: 8px 0 0;
    font-size: 11px;
    color: var(--text-muted);
    line-height: 1.4;
  }

  .data-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .btn {
    padding: 8px 12px;
    border: none;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    font-family: inherit;
    transition: background 0.15s, opacity 0.15s;
    white-space: nowrap;
  }

  .btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .btn-sm {
    padding: 6px 10px;
    font-size: 11px;
  }

  .btn-primary {
    background: var(--accent);
    color: #fff;
  }

  .btn-primary:hover:not(:disabled) {
    background: var(--accent-hover);
  }

  .btn-secondary {
    background: var(--surface-3);
    color: var(--text);
    border: 1px solid var(--border);
  }

  .btn-secondary:hover:not(:disabled) {
    background: var(--surface-4);
  }

  .btn-danger {
    background: rgba(239, 68, 68, 0.15);
    color: #ff8080;
    border: 1px solid rgba(239, 68, 68, 0.3);
  }

  .btn-danger:hover:not(:disabled) {
    background: rgba(239, 68, 68, 0.25);
  }

  .import-area {
    margin-top: 10px;
  }

  .import-textarea {
    width: 100%;
    padding: 8px 10px;
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 6px;
    color: var(--text);
    font-size: 12px;
    font-family: var(--font-mono, monospace);
    resize: vertical;
    outline: none;
    box-sizing: border-box;
  }

  .import-textarea:focus {
    border-color: var(--accent);
  }

  .import-actions {
    display: flex;
    gap: 6px;
    margin-top: 6px;
  }

  .file-label {
    cursor: pointer;
    display: inline-flex;
    align-items: center;
  }

  .import-message {
    margin: 8px 0 0;
    font-size: 11px;
    line-height: 1.4;
    color: #ff8080;
  }

  .import-message.ok {
    color: #6ee7a8;
  }

  .shortcuts {
    margin: 0;
    font-size: 10px;
    color: var(--text-muted);
    line-height: 1.6;
    border-top: 1px solid var(--border);
    padding-top: 8px;
  }

  kbd {
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 3px;
    padding: 0 3px;
    font-size: 10px;
    font-family: inherit;
  }

  @media (max-width: 520px) {
    .settings-panel {
      right: 8px;
      left: 8px;
      width: auto;
    }
  }
</style>
