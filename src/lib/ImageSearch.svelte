<script>
  import { addItem } from './stores.svelte.js'

  let query = $state('')
  let results = $state([])
  let loading = $state(false)
  let error = $state('')
  let searchTimeout = null

  // DuckDuckGo image search via lite endpoint
  async function searchDuckDuckGo(searchQuery) {
    const url = `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(searchQuery)}&kl=wt-wt&iar=images&iax=images&ia=images`

    // Try using a CORS proxy
    const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`

    const resp = await fetch(proxyUrl, {
      headers: { 'Accept': 'text/html' }
    })

    if (!resp.ok) throw new Error('Search failed')

    const html = await resp.text()

    // Parse image results from DuckDuckGo HTML
    const parser = new DOMParser()
    const doc = parser.parseFromString(html, 'text/html')

    const imageResults = []
    // DuckDuckGo lite has image results in specific elements
    const imgs = doc.querySelectorAll('img[src*="external-content"]')
    imgs.forEach(img => {
      const src = img.getAttribute('src')
      if (src && src.startsWith('http')) {
        imageResults.push({
          name: query,
          thumbnail: src,
          imageUrl: src,
        })
      }
    })

    return imageResults
  }

  // Wikimedia Commons search (reliable fallback)
  async function searchWikimedia(searchQuery) {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(searchQuery)}&srnamespace=6&format=json&srlimit=20&origin=*`

    const resp = await fetch(url)
    if (!resp.ok) throw new Error('Wikimedia search failed')

    const data = await resp.json()
    const results = []

    for (const item of (data.query?.search || []).slice(0, 16)) {
      const title = item.title.replace('File:', '')
      // Get thumbnail via imageinfo API
      try {
        const infoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=File:${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|thumbnail&iiurlwidth=200&format=json&origin=*`
        const infoResp = await fetch(infoUrl)
        const infoData = await infoResp.json()
        const pages = infoData.query?.pages || {}
        const page = Object.values(pages)[0]
        const imageInfo = page?.imageinfo?.[0]

        if (imageInfo) {
          results.push({
            name: title.replace(/\.[^.]+$/, '').replace(/_/g, ' ').substring(0, 40),
            thumbnail: imageInfo.thumburl || imageInfo.url,
            imageUrl: imageInfo.url,
          })
        }
      } catch {
        // Skip this item if thumbnail fetch fails
      }
    }

    return results
  }

  // Openverse API search (CC-licensed images)
  async function searchOpenverse(searchQuery) {
    const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(searchQuery)}&page_size=20`

    const resp = await fetch(url, {
      headers: {
        'Accept': 'application/json',
      }
    })

    if (!resp.ok) throw new Error('Openverse search failed')

    const data = await resp.json()
    return (data.results || []).map(item => ({
      name: item.title?.substring(0, 40) || searchQuery,
      thumbnail: item.thumbnail || item.url,
      imageUrl: item.url,
    }))
  }

  async function doSearch() {
    const q = query.trim()
    if (!q) {
      results = []
      return
    }

    loading = true
    error = ''

    try {
      // Try Openverse first (most reliable, CC images)
      results = await searchOpenverse(q)
    } catch (e1) {
      try {
        // Fallback to Wikimedia Commons
        results = await searchWikimedia(q)
      } catch (e2) {
        try {
          // Last resort: DuckDuckGo via proxy
          results = await searchDuckDuckGo(q)
        } catch (e3) {
          error = 'Image search unavailable. Try a different query.'
          results = []
        }
      }
    } finally {
      loading = false
    }
  }

  function handleInput(e) {
    query = e.target.value
    clearTimeout(searchTimeout)
    searchTimeout = setTimeout(doSearch, 400)
  }

  function handleKeydown(e) {
    if (e.key === 'Enter') {
      clearTimeout(searchTimeout)
      doSearch()
    }
  }

  function addResult(result) {
    addItem({
      name: result.name,
      imageUrl: result.imageUrl,
      thumbnail: result.thumbnail,
    })
  }

  function addCustomItem() {
    const name = query.trim()
    if (!name) return
    addItem({ name })
    query = ''
    results = []
  }
</script>

<div class="image-search">
  <div class="search-header">
    <h3>Add Items</h3>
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
      {#each results as result, i}
        <button class="result-item" onclick={() => addResult(result)} title="Click to add: {result.name}">
          <img
            src={result.thumbnail}
            alt={result.name}
            loading="lazy"
            class="result-img"
          />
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

  .search-header h3 {
    margin: 0 0 12px 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--text);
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
