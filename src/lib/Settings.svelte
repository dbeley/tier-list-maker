<script>
  import { tiers, addTier, removeTier, updateTier, title, resetAll, exportData, importData } from './stores.svelte.js'

  let isOpen = $state(false)
  let newTierName = $state('')
  let newTierColor = $state('#888888')
  let importJson = $state('')
  let showImport = $state(false)
  let showExport = $state(false)

  const PRESET_COLORS = [
    '#ff4444', '#ff7744', '#ffaa44', '#ffdd44',
    '#aaff44', '#44dd44', '#44ddaa', '#44aaff',
    '#4477ff', '#7744ff', '#cc44ff', '#ff44cc',
    '#ff6688', '#88ff66', '#6688ff', '#ffaa88',
  ]

  function handleAddTier() {
    if (newTierName.trim()) {
      addTier(newTierName.trim(), newTierColor)
      newTierName = ''
      newTierColor = '#888888'
    }
  }

  function handleExport() {
    const data = exportData()
    const blob = new Blob([data], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_tierlist.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  function handleImport() {
    if (importData(importJson)) {
      importJson = ''
      showImport = false
    } else {
      alert('Invalid JSON data')
    }
  }

  function handleFileImport(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      importJson = reader.result
      handleImport()
    }
    reader.readAsText(file)
  }
</script>

<button class="settings-toggle" onclick={() => isOpen = !isOpen} title="Settings">
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <circle cx="12" cy="12" r="3"/>
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>
  </svg>
</button>

{#if isOpen}
  <div class="settings-panel">
    <div class="settings-section">
      <h4>List Title</h4>
      <input
        type="text"
        value={title}
        oninput={(e) => title.value = e.target.value}
        class="settings-input"
        placeholder="My Tier List"
      />
    </div>

    <div class="settings-section">
      <h4>Tiers</h4>
      <div class="tier-list-editor">
        {#each tiers as tier, i}
          <div class="tier-editor-row">
            <input
              type="color"
              value={tier.color}
              oninput={(e) => updateTier(tier.id, { color: e.target.value })}
              class="tier-color-input"
            />
            <input
              type="text"
              value={tier.name}
              oninput={(e) => updateTier(tier.id, { name: e.target.value })}
              class="tier-name-input"
              placeholder="Tier name"
            />
            <button class="tier-remove-btn" onclick={() => removeTier(tier.id)} title="Remove tier">×</button>
          </div>
        {/each}
      </div>

      <div class="add-tier-form">
        <input
          type="text"
          bind:value={newTierName}
          placeholder="New tier name"
          class="tier-name-input"
          onkeydown={(e) => e.key === 'Enter' && handleAddTier()}
        />
        <input
          type="color"
          bind:value={newTierColor}
          class="tier-color-input"
        />
        <button class="btn btn-primary btn-sm" onclick={handleAddTier} disabled={!newTierName.trim()}>
          Add
        </button>
      </div>
    </div>

    <div class="settings-section">
      <h4>Data</h4>
      <div class="data-actions">
        <button class="btn btn-secondary" onclick={handleExport}>
          Export JSON
        </button>
        <button class="btn btn-secondary" onclick={() => showImport = !showImport}>
          Import JSON
        </button>
        <button class="btn btn-danger" onclick={() => {
          if (confirm('Reset all tiers and items? This cannot be undone.')) resetAll()
        }}>
          Reset All
        </button>
      </div>

      {#if showImport}
        <div class="import-area">
          <textarea
            bind:value={importJson}
            placeholder='Paste JSON data or use file import...'
            class="import-textarea"
            rows="4"
          ></textarea>
          <div class="import-actions">
            <button class="btn btn-primary btn-sm" onclick={handleImport} disabled={!importJson.trim()}>
              Import
            </button>
            <label class="btn btn-secondary btn-sm file-label">
              From File
              <input type="file" accept=".json" onchange={handleFileImport} hidden />
            </label>
          </div>
        </div>
      {/if}
    </div>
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
    z-index: 100;
    transition: background 0.15s, transform 0.15s;
    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
  }

  .settings-toggle:hover {
    background: var(--surface-3);
    transform: rotate(30deg);
  }

  .settings-panel {
    position: fixed;
    bottom: 72px;
    right: 20px;
    width: 320px;
    max-height: 70vh;
    overflow-y: auto;
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 16px;
    z-index: 100;
    box-shadow: 0 8px 32px rgba(0,0,0,0.4);
  }

  .settings-section {
    margin-bottom: 16px;
  }

  .settings-section:last-child {
    margin-bottom: 0;
  }

  .settings-section h4 {
    margin: 0 0 8px 0;
    font-size: 13px;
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
  }

  .settings-input:focus {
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
    gap: 6px;
  }

  .tier-color-input {
    width: 32px;
    height: 32px;
    border: 1px solid var(--border);
    border-radius: 4px;
    cursor: pointer;
    padding: 2px;
    background: var(--surface-1);
  }

  .tier-name-input {
    flex: 1;
    padding: 6px 10px;
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 4px;
    color: var(--text);
    font-size: 13px;
    outline: none;
  }

  .tier-name-input:focus {
    border-color: var(--accent);
  }

  .tier-remove-btn {
    width: 28px;
    height: 28px;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
    font-size: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background 0.15s, color 0.15s;
  }

  .tier-remove-btn:hover {
    background: rgba(255, 68, 68, 0.2);
    color: #ff4444;
  }

  .add-tier-form {
    display: flex;
    gap: 6px;
    margin-top: 8px;
  }

  .btn {
    padding: 8px 14px;
    border: none;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.15s, opacity 0.15s;
    white-space: nowrap;
  }

  .btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .btn-sm {
    padding: 6px 12px;
    font-size: 12px;
  }

  .btn-primary {
    background: var(--accent);
    color: white;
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
    background: rgba(255, 68, 68, 0.15);
    color: #ff6b6b;
    border: 1px solid rgba(255, 68, 68, 0.3);
  }

  .btn-danger:hover:not(:disabled) {
    background: rgba(255, 68, 68, 0.25);
  }

  .data-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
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
    font-family: monospace;
    resize: vertical;
    outline: none;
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
  }
</style>
