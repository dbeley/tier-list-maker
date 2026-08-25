<script>
  import { store } from './stores.svelte.js'

  let query = $state('')
  let results = $state([])
  let loading = $state(false)
  let error = $state('')
  let searchTimeout = null
  let searchProvider = $state('duckduckgo')

  const PROVIDERS = [
    { id: 'duckduckgo', name: 'DuckDuckGo' },
    { id: 'openverse', name: 'Openverse (CC)' },
    { id: 'wikimedia', name: 'Wikimedia Commons' },
  ]

  // ─── DuckDuckGo image search via CORS proxy ───
  async function searchDuckDuckGo(searchQuery) {
    // Step 1: get vqd token from DuckDuckGo
    const vqdUrl = `https://duckduckgo.com/?q=${encodeURIComponent(searchQuery)}&iax=images&ia=images`
    const vqdResp = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(vqdUrl)}`)
    if (!vqdResp.ok) throw new Error('DDG vqd fetch failed')
    const vqdHtml = await vqdResp.text()

    // Extract vqd token
    const vqdMatch = vqdHtml.match(/vqd=["']([^"']+)/)
    if (!vqdMatch) throw new Error('Could not extract DDG token')
    const vqd = vqdMatch[1]

    // Step 2: fetch image results
    const imgUrl = `https://duckduckgo.com/i.js?q=${encodeURIComponent(searchQuery)}&vqd=${vqd}&l=us-en&p=1&sexp=&dfr0=1&s=0`
    const imgResp = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(imgUrl)}`)
    if (!imgResp.ok) throw new Error('DDG image fetch failed')
    const imgData = await imgResp.json()

    return (imgData.results || []).map(item => ({
      name: item.title?.substring(0, 40) || searchQuery,
      thumbnail: item.thumbnail || item.image,
      imageUrl: item.image || item.thumbnail,
      source: item.source || '',
    }))
  }

  // ─── Openverse API (CC-licensed images) ───
  async function searchOpenverse(searchQuery) {
    const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(searchQuery)}&page_size=20`
    const resp = await fetch(url, { headers: { Accept: 'application/json' } })
    if (!resp.ok) throw new Error('Openverse search failed')
    const data = await resp.json()
    return (data.results || [])
      .filter(item => item.thumbnail || item.url)
      .map(item => ({
        name: item.title?.substring(0, 40) || searchQuery,
        thumbnail: item.thumbnail || item.url,
        imageUrl: item.url,
        source: item.creator || '',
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
      try {
        const infoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=File:${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|thumbnail&iiurlwidth=200&format=json&origin=*`
        const infoResp = await fetch(infoUrl)
        const infoData = await infoResp.json()
        const pages = infoData.query?.pages || {}
        const page = Object.values(pages)[0]
        const imageInfo = page?.imageinfo?.[0]
        if (imageInfo?.thumburl || imageInfo?.url) {
          out.push({
            name: title.replace(/\.[^.]+$/, '').replace(/_/g, ' ').substring(0, 40),
            thumbnail: imageInfo.thumburl || imageInfo.url,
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

    const providers = {
      duckduckgo: searchDuckDuckGo,
      openverse: searchOpenverse,
      wikimedia: searchWikimedia,
    }

    // Try selected provider first, then fallbacks
    const fallbackOrder = searchProvider === 'duckduckgo'
      ? ['duckduckgo', 'openverse', 'wikimedia']
      : searchProvider === 'openverse'
        ? ['openverse', 'duckduckgo', 'wikimedia']
        : ['wikimedia', 'duckduckgo', 'openverse']

    for (const providerId of fallbackOrder) {
      try {
        const fn = providers[providerId]
        const r = await fn(q)
        if (r.length > 0) {
          results = r
          loading = false
          return
        }
      } catch { /* try next */ }
    }

    error = 'No images found. Try a different query.'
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

  function handleImgError(e) {
    e.target.style.display = 'none'
    e.target.nextElementSibling?.classList.add('img-failed')
  }
</script>

<div class="image-search">
  <div class="search-header">
    <h3>Add Items</h3>
    <select class="provider-select" bind:value={searchProvider} onchange={() => query.trim() && doSearch()}>
      {#each PROVIDERS as p}
        <option value={p.id}>{p.name}</option>
      {/each}
    </select>
  </div>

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

  {#if results.length > 0}
    <div class="search-results">
      {#each results as result}
        <button class="result-item" onclick={() => addResult(result)} title="Click to add: {result.name}">
          <img
            src={result.thumbnail}
            alt={result.name}
            loading="lazy"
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
  }

  .search-header h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--text);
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

  :global(.img-failed) {
    display: flex !important;
  }

  :global(.img-failed) + .result-img-fallback {
    display: flex;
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
