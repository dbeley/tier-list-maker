<script>
  import { store } from './stores.svelte.js'
  import { PROVIDERS, searchImages } from './api/images.js'

  let query = $state('')
  let customUrl = $state('')
  let results = $state([])
  let loading = $state(false)
  let error = $state('')
  let notice = $state('')
  let provider = $state('auto')
  let showUrlInput = $state(false)
  let failed = $state({})
  let searchedFor = $state('')
  let hasSearched = $state(false)

  let debounceTimer = null
  let controller = null

  async function runSearch() {
    const q = query.trim()
    if (q.length < 2) {
      results = []
      hasSearched = false
      return
    }

    controller?.abort()
    const mine = new AbortController()
    controller = mine

    loading = true
    error = ''
    notice = ''
    failed = {}

    try {
      const { results: list, errors } = await searchImages(q, provider, mine.signal)
      if (mine.signal.aborted) return
      results = list
      searchedFor = q
      hasSearched = true
      if (errors.length) notice = `Some sources failed: ${errors.join(' · ')}`
      if (!list.length) error = `No image found for “${q}”. Try a shorter query or another source.`
    } catch (err) {
      if (err?.name === 'AbortError') return
      error = `Search failed: ${err?.message || err}`
      results = []
    } finally {
      if (controller === mine) loading = false
    }
  }

  function onQueryInput(e) {
    query = e.target.value
    clearTimeout(debounceTimer)
    debounceTimer = setTimeout(runSearch, 450)
  }

  function onKeydown(e) {
    if (e.key === 'Enter') {
      clearTimeout(debounceTimer)
      runSearch()
    }
  }

  function onProviderChange() {
    clearTimeout(debounceTimer)
    if (query.trim().length >= 2) runSearch()
  }

  function addResult(result) {
    const id = store.addItem({
      name: result.name,
      imageUrl: result.imageUrl,
      thumbnail: result.thumbnail,
      source: result.source,
    })
    if (!id) notice = `“${result.name}” is already in the list.`
  }

  function addTextOnly() {
    const name = query.trim()
    if (!name) return
    const id = store.addItem({ name })
    if (id) {
      query = ''
      results = []
      hasSearched = false
    } else {
      notice = `“${name}” is already in the list.`
    }
  }

  function addFromUrl() {
    const url = customUrl.trim()
    if (!url) return

    if (!/^https?:\/\//i.test(url)) {
      error = 'The URL must start with http:// or https://'
      return
    }

    const fallback = url.split('/').pop()?.replace(/\.[^.]+$/, '')?.replace(/[_-]+/g, ' ') || 'Image'
    const name = query.trim() || fallback

    const id = store.addItem({ name: name.substring(0, 60), imageUrl: url, thumbnail: url })
    customUrl = ''
    showUrlInput = false
    if (id) {
      notice = `Added “${name.substring(0, 30)}”.`
      setTimeout(() => (notice = ''), 2500)
    } else {
      notice = 'That item is already in the list.'
    }
  }
</script>

<div class="image-search">
  <div class="search-header">
    <h3>Add items</h3>
    <div class="header-actions">
      <button
        class="url-toggle"
        class:active={showUrlInput}
        onclick={() => (showUrlInput = !showUrlInput)}
        title="Paste an image URL"
      >
        URL
      </button>
      <select
        class="provider-select"
        bind:value={provider}
        onchange={onProviderChange}
        aria-label="Image source"
        title="Where to look for images"
      >
        {#each PROVIDERS as p}
          <option value={p.id}>{p.label}</option>
        {/each}
      </select>
    </div>
  </div>

  {#if showUrlInput}
    <div class="url-input-row">
      <input
        type="url"
        bind:value={customUrl}
        placeholder="https://example.com/image.png"
        class="url-input"
        onkeydown={(e) => e.key === 'Enter' && addFromUrl()}
      />
      <button class="btn btn-primary btn-sm" onclick={addFromUrl} disabled={!customUrl.trim()}>Add</button>
    </div>
  {/if}

  <div class="search-bar">
    <input
      type="text"
      value={query}
      oninput={onQueryInput}
      onkeydown={onKeydown}
      placeholder="Search a logo or image…"
      class="search-input"
      spellcheck="false"
      autocomplete="off"
    />
    {#if loading}
      <div class="search-spinner" aria-hidden="true"></div>
    {/if}
  </div>

  <div class="search-actions">
    <button class="btn btn-secondary" onclick={addTextOnly} disabled={!query.trim()}>Text only</button>
    <button class="btn btn-primary" onclick={runSearch} disabled={query.trim().length < 2 || loading}>
      Search
    </button>
  </div>

  {#if error}
    <div class="search-error">{error}</div>
  {/if}

  {#if notice}
    <div class="search-notice">{notice}</div>
  {/if}

  {#if results.length > 0}
    <div class="results-meta">
      <span>{results.length} results for “{searchedFor}”</span>
      <span class="results-hint">click to add</span>
    </div>
    <div class="search-results">
      {#each results as result (result.key)}
        <button
          class="result-item"
          onclick={() => addResult(result)}
          title="{result.name} · {result.source}"
        >
          {#if !failed[result.key]}
            <img
              src={result.thumbnail}
              alt=""
              class="result-img"
              loading="lazy"
              decoding="async"
              referrerpolicy="no-referrer"
              onerror={() => (failed[result.key] = true)}
            />
          {:else}
            <div class="result-img-fallback">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21,15 16,10 5,21" />
              </svg>
            </div>
          {/if}
          <span class="result-name">{result.name}</span>
          <span class="result-source">{result.source}</span>
        </button>
      {/each}
    </div>
  {:else if hasSearched && !loading && !error}
    <div class="search-empty">Nothing usable for “{searchedFor}”.</div>
  {/if}
</div>

<style>
  .image-search {
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 16px;
  }

  .search-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
    gap: 8px;
  }

  .search-header h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--text);
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .url-toggle,
  .provider-select {
    padding: 4px 8px;
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 4px;
    color: var(--text-muted);
    font-size: 11px;
    cursor: pointer;
    outline: none;
    font-family: inherit;
  }

  .url-toggle.active {
    color: var(--text);
    border-color: var(--accent);
  }

  .provider-select:focus,
  .url-toggle:focus-visible {
    border-color: var(--accent);
  }

  .url-input-row {
    display: flex;
    gap: 6px;
    margin-bottom: 10px;
  }

  .url-input {
    flex: 1;
    min-width: 0;
    padding: 8px 12px;
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 6px;
    color: var(--text);
    font-size: 13px;
    outline: none;
  }

  .url-input:focus,
  .search-input:focus {
    border-color: var(--accent);
  }

  .search-bar {
    position: relative;
    display: flex;
    align-items: center;
  }

  .search-input {
    width: 100%;
    padding: 10px 38px 10px 14px;
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--text);
    font-size: 14px;
    outline: none;
    transition: border-color 0.15s;
  }

  .search-input::placeholder,
  .url-input::placeholder {
    color: var(--text-muted);
  }

  .search-spinner {
    position: absolute;
    right: 12px;
    width: 16px;
    height: 16px;
    border: 2px solid var(--border);
    border-top-color: var(--accent);
    border-radius: 50%;
    animation: spin 0.6s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .search-actions {
    display: flex;
    gap: 8px;
    margin-top: 10px;
  }

  .btn {
    padding: 8px 14px;
    border: none;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    font-family: inherit;
    transition: background 0.15s, opacity 0.15s;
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

  .search-error,
  .search-notice {
    margin-top: 10px;
    padding: 8px 12px;
    border-radius: 6px;
    font-size: 12px;
    line-height: 1.4;
  }

  .search-error {
    background: rgba(239, 68, 68, 0.1);
    border: 1px solid rgba(239, 68, 68, 0.3);
    color: #ff8080;
  }

  .search-notice {
    background: rgba(99, 102, 241, 0.12);
    border: 1px solid rgba(99, 102, 241, 0.3);
    color: #a5b4fc;
  }

  .results-meta {
    display: flex;
    justify-content: space-between;
    margin-top: 12px;
    font-size: 11px;
    color: var(--text-muted);
  }

  .results-hint {
    opacity: 0.7;
  }

  .search-results {
    margin-top: 6px;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
    gap: 6px;
    max-height: 320px;
    overflow-y: auto;
    padding: 2px;
  }

  .result-item {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 6px;
    cursor: pointer;
    overflow: hidden;
    padding: 0;
    font-family: inherit;
    transition: transform 0.12s, border-color 0.12s;
  }

  .result-item:hover {
    transform: translateY(-2px);
    border-color: var(--accent);
  }

  .result-img {
    width: 100%;
    height: 62px;
    object-fit: contain;
    padding: 4px;
  }

  .result-img-fallback {
    width: 100%;
    height: 62px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--surface-3);
    color: var(--text-muted);
  }

  .result-name {
    font-size: 9px;
    padding: 2px 4px;
    text-align: center;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    width: 100%;
    color: var(--text-muted);
    background: var(--surface-2);
  }

  .result-source {
    font-size: 8px;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    color: var(--text-muted);
    opacity: 0.6;
    padding-bottom: 2px;
    width: 100%;
    text-align: center;
    background: var(--surface-2);
  }

  .search-empty {
    margin-top: 10px;
    font-size: 12px;
    color: var(--text-muted);
  }
</style>
