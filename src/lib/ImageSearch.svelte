<script>
  import { store } from './stores.svelte.js'

  let query = $state('')
  let customUrl = $state('')
  let results = $state([])
  let loading = $state(false)
  let error = $state('')
  let success = $state('')
  let searchTimeout = null
  let searchProvider = $state('openverse')
  let showUrlInput = $state(false)
  let searchKey = $state(0)

  const PROVIDERS = [
    { id: 'openverse', name: 'Openverse (CC)' },
    { id: 'wikimedia', name: 'Wikimedia Commons' },
  ]

  // ─── Openverse API (CC images — best free CORS-friendly source) ───
  async function searchOpenverse(searchQuery) {
    const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(searchQuery)}&page_size=20`
    const resp = await fetch(url, { headers: { Accept: 'application/json' } })
    if (!resp.ok) throw new Error('Openverse search failed')
    const data = await resp.json()
    return (data.results || [])
      .filter(item => {
        // Filter out SVGs, very small images, and items without thumbnails
        if (!item.thumbnail && !item.url) return false
        if (item.filetype === 'svg') return false
        if (item.width && item.width < 100) return false
        if (item.height && item.height < 100) return false
        return true
      })
      .map(item => ({
        name: item.title?.substring(0, 40) || searchQuery,
        thumbnail: item.thumbnail || item.url,
        imageUrl: item.url,
        source: item.creator || item.source || '',
      }))
  }

  // ─── Wikimedia Commons ───
  async function searchWikimedia(searchQuery) {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(searchQuery)}&srnamespace=6&format=json&srlimit=20&origin=*`
    const resp = await fetch(url)
    if (!resp.ok) throw new Error('Wikimedia search failed')
    const data = await resp.json()
    const out = []
    for (const item of (data.query?.search || []).slice(0, 16)) {
      const title = item.title.replace('File:', '')
      // Skip SVGs and very small files
      if (/\.(svg|svgz)$/i.test(title)) continue
      try {
        const infoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=File:${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|thumbnail|size&iiurlwidth=200&format=json&origin=*`
        const infoResp = await fetch(infoUrl)
        const infoData = await infoResp.json()
        const pages = infoData.query?.pages || {}
        const page = Object.values(pages)[0]
        const imageInfo = page?.imageinfo?.[0]
        if (imageInfo?.thumburl && (!imageInfo.width || imageInfo.width >= 100)) {
          out.push({
            name: title.replace(/\.[^.]+$/, '').replace(/_/g, ' ').substring(0, 40),
            thumbnail: imageInfo.thumburl,
            imageUrl: imageInfo.url,
            source: 'Wikimedia Commons',
          })
        }
      } catch { /* skip */ }
    }
    return out
  }

  // ─── Search dispatcher ───
  async function doSearch() {
    const q = query.trim()
    if (!q) { results = []; return }
    loading = true
    error = ''
    success = ''
    searchKey++ // Force Svelte to recreate all DOM elements

    const providers = {
      openverse: searchOpenverse,
      wikimedia: searchWikimedia,
    }

    const fallbackOrder = searchProvider === 'openverse'
      ? ['openverse', 'wikimedia']
      : ['wikimedia', 'openverse']

    for (const providerId of fallbackOrder) {
      try {
        const r = await providers[providerId](q)
        if (r.length > 0) {
          results = r
          loading = false
          return
        }
      } catch { /* try next */ }
    }

    error = 'No images found. Try a different query or paste an image URL.'
    results = []
    loading = false
  }

  function handleInput(e) {
    query = e.target.value
    clearTimeout(searchTimeout)
    searchTimeout = setTimeout(doSearch, 500)
  }

  function handleKeydown(e) {
    if (e.key === 'Enter') {
      clearTimeout(searchTimeout)
      doSearch()
    }
  }

  function addResult(result) {
    store.addItem({
      name: result.name,
      imageUrl: result.imageUrl,
      thumbnail: result.thumbnail,
    })
  }

  function addCustomItem() {
    const name = query.trim()
    if (!name) return
    store.addItem({ name })
    query = ''
    results = []
  }

  function addFromUrl() {
    const url = customUrl.trim()
    if (!url) return

    // Extract name from URL or use query
    let name = query.trim() || url.split('/').pop()?.replace(/\.[^.]+$/, '')?.replace(/[_-]/g, ' ') || 'Image'

    store.addItem({
      name: name.substring(0, 40),
      imageUrl: url,
      thumbnail: url,
    })

    customUrl = ''
    showUrlInput = false
    success = `Added "${name.substring(0, 30)}" from URL`
    setTimeout(() => success = '', 2000)
  }

  function handleImgError(e) {
    e.target.style.display = 'none'
    const fallback = e.target.nextElementSibling
    if (fallback) fallback.style.display = 'flex'
  }
</script>

<div class="image-search">
  <div class="search-header">
    <h3>Add Items</h3>
    <div class="header-actions">
      <button
        class="url-toggle"
        onclick={() => showUrlInput = !showUrlInput}
        title="Paste image URL"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
        </svg>
        URL
      </button>
      <select class="provider-select" bind:value={searchProvider} onchange={() => query.trim() && doSearch()}>
        {#each PROVIDERS as p}
          <option value={p.id}>{p.name}</option>
        {/each}
      </select>
    </div>
  </div>

  {#if showUrlInput}
    <div class="url-input-row">
      <input
        type="url"
        bind:value={customUrl}
        placeholder="https://example.com/image.jpg"
        class="url-input"
        onkeydown={(e) => e.key === 'Enter' && addFromUrl()}
      />
      <button class="btn btn-primary btn-sm" onclick={addFromUrl} disabled={!customUrl.trim()}>
        Add
      </button>
    </div>
  {/if}

  <div class="search-bar">
    <input
      type="text"
      value={query}
      oninput={handleInput}
      onkeydown={handleKeydown}
      placeholder="Search for images or type a name..."
      class="search-input"
    />
    {#if loading}
      <div class="search-spinner"></div>
    {/if}
  </div>

  <div class="search-actions">
    <button class="btn btn-secondary" onclick={addCustomItem} disabled={!query.trim()}>
      Add Text Only
    </button>
    <button class="btn btn-primary" onclick={doSearch} disabled={!query.trim() || loading}>
      Search Images
    </button>
  </div>

  {#if error}
    <div class="search-error">{error}</div>
  {/if}

  {#if success}
    <div class="search-success">{success}</div>
  {/if}

  {#if results.length > 0}
    <div class="search-results" key={searchKey}>
      {#each results as result (result.thumbnail + result.name)}
        <button class="result-item" onclick={() => addResult(result)} title="Click to add: {result.name}">
          <img
            src={result.thumbnail}
            alt={result.name}
            class="result-img"
            onerror={handleImgError}
          />
          <div class="result-img-fallback">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
              <circle cx="8.5" cy="8.5" r="1.5"/>
              <polyline points="21,15 16,10 5,21"/>
            </svg>
          </div>
          <span class="result-name">{result.name}</span>
        </button>
      {/each}
    </div>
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

  .url-toggle {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 3px 8px;
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 4px;
    color: var(--text-muted);
    font-size: 11px;
    cursor: pointer;
    transition: background 0.15s;
  }

  .url-toggle:hover {
    background: var(--surface-3);
  }

  .provider-select {
    padding: 4px 8px;
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 4px;
    color: var(--text-muted);
    font-size: 11px;
    cursor: pointer;
    outline: none;
  }

  .provider-select:focus {
    border-color: var(--accent);
  }

  .url-input-row {
    display: flex;
    gap: 6px;
    margin-bottom: 10px;
  }

  .url-input {
    flex: 1;
    padding: 8px 12px;
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 6px;
    color: var(--text);
    font-size: 13px;
    outline: none;
  }

  .url-input:focus {
    border-color: var(--accent);
  }

  .url-input::placeholder {
    color: var(--text-muted);
  }

  .search-bar {
    position: relative;
    display: flex;
    align-items: center;
  }

  .search-input {
    width: 100%;
    padding: 10px 14px;
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--text);
    font-size: 14px;
    outline: none;
    transition: border-color 0.2s;
  }

  .search-input:focus {
    border-color: var(--accent);
  }

  .search-input::placeholder {
    color: var(--text-muted);
  }

  .search-spinner {
    position: absolute;
    right: 12px;
    width: 18px;
    height: 18px;
    border: 2px solid var(--border);
    border-top-color: var(--accent);
    border-radius: 50%;
    animation: spin 0.6s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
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

  .search-error {
    margin-top: 10px;
    padding: 8px 12px;
    background: rgba(255, 68, 68, 0.1);
    border: 1px solid rgba(255, 68, 68, 0.3);
    border-radius: 6px;
    color: #ff6b6b;
    font-size: 13px;
  }

  .search-success {
    margin-top: 10px;
    padding: 8px 12px;
    background: rgba(34, 197, 94, 0.1);
    border: 1px solid rgba(34, 197, 94, 0.3);
    border-radius: 6px;
    color: #22c55e;
    font-size: 13px;
  }

  .search-results {
    margin-top: 12px;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
    gap: 6px;
    max-height: 300px;
    overflow-y: auto;
    padding: 4px;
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
    transition: transform 0.15s, border-color 0.15s;
  }

  .result-item:hover {
    transform: translateY(-2px);
    border-color: var(--accent);
  }

  .result-img {
    width: 100%;
    height: 65px;
    object-fit: cover;
  }

  .result-img-fallback {
    display: none;
    width: 100%;
    height: 65px;
    align-items: center;
    justify-content: center;
    background: var(--surface-3);
    color: var(--text-muted);
  }

  .result-name {
    font-size: 9px;
    padding: 3px 4px;
    text-align: center;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    width: 100%;
    color: var(--text-muted);
    background: var(--surface-2);
  }
</style>
