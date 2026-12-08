<script>
  import { onMount } from 'svelte'
  import { store } from './stores.svelte.js'
  import { generateItems, describeError, listModels, presetById, LLM_PRESETS, defaultProxyBaseUrl, normalizeBaseUrl } from './api/llm.js'
  import { parseItemList } from './api/llmParse.js'
  import { resolveImageForName, mapLimit } from './api/images.js'

  let { open = $bindable(false) } = $props()

  const CONFIG_KEY = 'tlm:llm-config'
  const KEY_KEY = 'tlm:llm-key'

  let tab = $state('model') // 'model' | 'paste'
  let topic = $state('')
  let count = $state(20)
  let extra = $state('')
  let pasted = $state('')

  let providerId = $state('openrouter')
  let baseUrl = $state(presetById('openrouter').baseUrl)
  let model = $state('')
  let apiKey = $state('')
  let rememberKey = $state(false)

  let phase = $state('form') // form | working | review
  let progress = $state('')
  let error = $state('')
  let models = $state([])
  let loadingModels = $state(false)
  let proposals = $state([])
  let controller = null
  let showKey = $state(false)

  const preset = $derived(presetById(providerId))
  const selectedCount = $derived(proposals.filter((p) => p.included).length)
  // local mode: the page is served by the proxy, so it can add the key itself
  const isLocal = $derived(/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?/i.test(baseUrl))

  // restore saved settings once, on mount
  onMount(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null')
      if (saved) {
        if (saved.providerId) providerId = saved.providerId
        if (saved.baseUrl) baseUrl = saved.baseUrl
        if (saved.model) model = saved.model
        if (typeof saved.rememberKey === 'boolean') rememberKey = saved.rememberKey
      }
      const key = localStorage.getItem(KEY_KEY) || sessionStorage.getItem(KEY_KEY)
      if (key) apiKey = key
    } catch {
      /* ignore */
    }
  })

  function persistConfig() {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify({ providerId, baseUrl, model, rememberKey }))
      if (rememberKey) localStorage.setItem(KEY_KEY, apiKey)
      else localStorage.removeItem(KEY_KEY)
      sessionStorage.setItem(KEY_KEY, apiKey)
    } catch {
      /* ignore */
    }
  }

  function selectPreset(id) {
    providerId = id
    const p = presetById(id)
    if (id !== 'custom') {
      baseUrl = p.baseUrl
      model = ''
    }
    models = []
    error = ''
  }

  function close() {
    if (phase === 'working') return
    open = false
    error = ''
  }

  function onWindowKeydown(e) {
    if (!open) return
    if (e.key === 'Escape') close()
  }

  async function loadModels() {
    loadingModels = true
    error = ''
    try {
      persistConfig()
      const list = await listModels({ baseUrl, apiKey })
      models = list
      if (!model && list.length) model = list[0]
      if (!list.length) error = 'The provider returned an empty model list — type the model id manually.'
    } catch (err) {
      error = describeError(err)
    } finally {
      loadingModels = false
    }
  }

  function buildFromList(items) {
    proposals = items.map((item, i) => ({
      key: `${i}-${item.name}`,
      name: item.name,
      query: item.query || item.name,
      included: true,
      state: 'pending',
      thumbnail: null,
      imageUrl: null,
      source: null,
    }))
  }

  async function resolveImages() {
    controller = new AbortController()
    const signal = controller.signal
    let done = 0
    const total = proposals.length
    progress = `Finding logos 0/${total}`

    await mapLimit(proposals, 3, async (proposal) => {
      if (signal.aborted) return
      // one slow source must never stall the whole batch
      const itemController = new AbortController()
      const cancelItem = () => itemController.abort()
      signal.addEventListener('abort', cancelItem)
      const timer = setTimeout(cancelItem, 8000)
      try {
        const image = await resolveImageForName(proposal.name, proposal.query, itemController.signal)
        if (image) {
          proposal.thumbnail = image.thumbnail
          proposal.imageUrl = image.imageUrl
          proposal.source = image.source
          proposal.state = 'ok'
        } else {
          proposal.state = 'missing'
        }
      } catch {
        proposal.state = 'missing'
      } finally {
        clearTimeout(timer)
        signal.removeEventListener('abort', cancelItem)
        done += 1
        progress = `Finding logos ${done}/${total}`
      }
    })
  }

  async function generate() {
    if (!topic.trim()) {
      error = 'Describe what the tier list is about.'
      return
    }
    if (!normalizeBaseUrl(baseUrl)) {
      error = 'A base URL is required.'
      return
    }
    if (!model.trim()) {
      error = 'Pick a model (click “Load models”).'
      return
    }

    error = ''
    phase = 'working'
    progress = 'Asking the model…'
    persistConfig()

    try {
      const { items } = await generateItems(
        { topic: topic.trim(), count: Number(count) || 20, extra: extra.trim() },
        { baseUrl, apiKey, model: model.trim() },
      )
      if (!items.length) throw new Error('The model returned no items.')
      buildFromList(items.slice(0, Math.max(1, Math.min(60, Number(count) || 20))))
      progress = `Finding logos 0/${proposals.length}`
      await resolveImages()
      phase = 'review'
    } catch (err) {
      error = describeError(err)
      phase = 'form'
    }
  }

  async function fromPaste() {
    const items = parseItemList(pasted)
    if (!items.length) {
      error = 'No items found in that text.'
      return
    }
    error = ''
    buildFromList(items)
    phase = 'working'
    await resolveImages()
    phase = 'review'
  }

  function removeProposal(key) {
    proposals = proposals.filter((p) => p.key !== key)
  }

  function addToBoard() {
    const picked = proposals.filter((p) => p.included)
    const { added } = store.addItems(
      picked.map((p) => ({
        name: p.name,
        imageUrl: p.imageUrl,
        thumbnail: p.thumbnail,
        source: p.source,
      })),
    )
    if (added === 0) {
      error = 'Those items are already in the list.'
      return
    }
    phase = 'form'
    proposals = []
    pasted = ''
    open = false
  }

  function reset() {
    phase = 'form'
    proposals = []
    error = ''
  }
</script>

<svelte:window onkeydown={onWindowKeydown} />

{#if open}
  <div class="overlay" role="presentation" onclick={(e) => e.target === e.currentTarget && close()}>
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="ai-title">
      <header class="modal-header">
        <div>
          <h2 id="ai-title">Generate items</h2>
          <p class="subtitle">
            Describe the list, the model proposes items, and logos are fetched automatically as unranked items.
          </p>
        </div>
        <button class="close-btn" onclick={close} aria-label="Close" disabled={phase === 'working'}>×</button>
      </header>

      {#if phase === 'review'}
        <div class="review-head">
          <span>{proposals.length} items · {selectedCount} selected</span>
          <button class="btn btn-ghost btn-sm" onclick={reset}>Start over</button>
        </div>

        <div class="proposal-list">
          {#each proposals as proposal (proposal.key)}
            <div class="proposal" class:excluded={!proposal.included}>
              <input
                type="checkbox"
                bind:checked={proposal.included}
                aria-label="Include {proposal.name}"
              />
              <div class="thumb">
                {#if proposal.thumbnail}
                  <img src={proposal.thumbnail} alt="" loading="lazy" referrerpolicy="no-referrer" />
                {:else}
                  <span class="thumb-missing">no image</span>
                {/if}
              </div>
              <input class="proposal-name" bind:value={proposal.name} maxlength="60" aria-label="Item name" />
              <span class="proposal-source">{proposal.source || (proposal.state === 'missing' ? 'text only' : '')}</span>
              <button class="proposal-remove" onclick={() => removeProposal(proposal.key)} aria-label="Drop {proposal.name}">×</button>
            </div>
          {/each}
        </div>

        {#if error}
          <div class="error">{error}</div>
        {/if}

        <footer class="modal-footer">
          <button class="btn btn-secondary" onclick={reset}>Back</button>
          <button class="btn btn-primary" onclick={addToBoard} disabled={selectedCount === 0}>
            Add {selectedCount} item{selectedCount === 1 ? '' : 's'} to unranked
          </button>
        </footer>
      {:else}
        <div class="tabs">
          <button class="tab" class:active={tab === 'model'} onclick={() => (tab = 'model')}>Ask a model</button>
          <button class="tab" class:active={tab === 'paste'} onclick={() => (tab = 'paste')}>Paste a list</button>
        </div>

        {#if tab === 'model'}
          <div class="field">
            <label for="ai-topic">What is the tier list about?</label>
            <input
              id="ai-topic"
              bind:value={topic}
              placeholder="Linux distributions, jazz pianists, 90s game consoles…"
              class="input"
              disabled={phase === 'working'}
            />
          </div>

          <div class="row">
            <div class="field field-sm">
              <label for="ai-count">Items</label>
              <input id="ai-count" type="number" min="3" max="60" bind:value={count} class="input" disabled={phase === 'working'} />
            </div>
            <div class="field">
              <label for="ai-extra">Extra instructions <span class="opt">(optional)</span></label>
              <input
                id="ai-extra"
                bind:value={extra}
                placeholder="only desktop distros, include niche ones…"
                class="input"
                disabled={phase === 'working'}
              />
            </div>
          </div>

          <details class="settings-box">
            <summary>Model &amp; API key</summary>

            <div class="row">
              <div class="field">
                <label for="ai-provider">Provider</label>
                <select
                  id="ai-provider"
                  class="input"
                  value={providerId}
                  onchange={(e) => selectPreset(e.target.value)}
                  disabled={phase === 'working'}
                >
                  {#each LLM_PRESETS as p}
                    <option value={p.id}>{p.label}{p.browserOk ? '' : ' — needs proxy'}</option>
                  {/each}
                </select>
              </div>
              <div class="field">
                <label for="ai-model">Model</label>
                <div class="input-row">
                  <input
                    id="ai-model"
                    bind:value={model}
                    list="ai-models"
                    placeholder={preset.modelHint || 'model id'}
                    class="input"
                    disabled={phase === 'working'}
                  />
                  <button class="btn btn-ghost btn-sm" onclick={loadModels} disabled={loadingModels || phase === 'working'}>
                    {loadingModels ? '…' : 'Load'}
                  </button>
                </div>
                <datalist id="ai-models">
                  {#each models as m}
                    <option value={m}></option>
                  {/each}
                </datalist>
              </div>
            </div>

            <div class="field">
              <label for="ai-base">Base URL</label>
              <input id="ai-base" bind:value={baseUrl} class="input mono" disabled={phase === 'working'} />
            </div>

            <div class="field">
              <label for="ai-key">API key</label>
              <div class="input-row">
                <input
                  id="ai-key"
                  type={showKey ? 'text' : 'password'}
                  bind:value={apiKey}
                  placeholder="sk-…"
                  class="input mono"
                  autocomplete="off"
                  disabled={phase === 'working'}
                />
                <button class="btn btn-ghost btn-sm" onclick={() => (showKey = !showKey)}>
                  {showKey ? 'Hide' : 'Show'}
                </button>
              </div>
              <label class="checkbox">
                <input type="checkbox" bind:checked={rememberKey} />
                Remember the key on this device
              </label>
              <p class="hint">
                The key stays in your browser and is sent straight to the provider — this app has no server.
                By default it is kept for the session only.
                {#if preset.keyUrl}
                  <a href={preset.keyUrl} target="_blank" rel="noreferrer noopener">Get a key</a>.
                {/if}
              </p>
            </div>

            {#if preset.note}
              <div class="notice">
                {preset.note}
                <button
                  class="btn btn-ghost btn-sm"
                  onclick={() => { providerId = 'custom'; baseUrl = defaultProxyBaseUrl(); model = preset.modelHint; }}
                >
                  Use local proxy
                </button>
              </div>
            {/if}

            {#if isLocal}
              <p class="hint local-hint">
                Local mode: the proxy adds your API key, so the field above can stay empty.
              </p>
            {/if}
          </details>
        {:else}
          <div class="field">
            <label for="ai-paste">Paste a list (one item per line, or JSON)</label>
            <textarea
              id="ai-paste"
              bind:value={pasted}
              rows="8"
              class="input mono"
              placeholder={'Ubuntu\nDebian\nArch Linux\n…'}
            ></textarea>
            <p class="hint">
              Works with any model, including OpenCode Go in your terminal: run the prompt there and paste the answer.
            </p>
          </div>
        {/if}

        {#if phase === 'working'}
          <div class="working">
            <div class="working-spinner"></div>
            <span>{progress}</span>
          </div>
        {/if}

        {#if error}
          <div class="error">{error}</div>
        {/if}

        <footer class="modal-footer">
          <button class="btn btn-secondary" onclick={close} disabled={phase === 'working'}>Cancel</button>
          {#if tab === 'model'}
            <button class="btn btn-primary" onclick={generate} disabled={phase === 'working' || !topic.trim()}>
              Generate
            </button>
          {:else}
            <button class="btn btn-primary" onclick={fromPaste} disabled={phase === 'working' || !pasted.trim()}>
              Build items
            </button>
          {/if}
        </footer>
      {/if}
    </div>
  </div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    background: rgba(6, 8, 16, 0.72);
    backdrop-filter: blur(3px);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding: 48px 16px;
    z-index: 200;
    overflow-y: auto;
  }

  .modal {
    width: 100%;
    max-width: 720px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 20px;
    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
  }

  .modal-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
  }

  .modal-header h2 {
    margin: 0 0 4px;
    font-size: 18px;
  }

  .subtitle {
    margin: 0;
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.45;
    max-width: 60ch;
  }

  .close-btn {
    background: transparent;
    border: none;
    color: var(--text-muted);
    font-size: 22px;
    line-height: 1;
    cursor: pointer;
    padding: 0 4px;
  }

  .close-btn:hover {
    color: var(--text);
  }

  .tabs {
    display: flex;
    gap: 4px;
    border-bottom: 1px solid var(--border);
    margin-bottom: 14px;
  }

  .tab {
    background: transparent;
    border: none;
    border-bottom: 2px solid transparent;
    color: var(--text-muted);
    font-size: 13px;
    padding: 8px 10px;
    cursor: pointer;
    font-family: inherit;
  }

  .tab.active {
    color: var(--text);
    border-bottom-color: var(--accent);
  }

  .field {
    margin-bottom: 12px;
    flex: 1;
    min-width: 0;
  }

  .field-sm {
    flex: 0 0 90px;
  }

  .field label {
    display: block;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--text-muted);
    margin-bottom: 5px;
  }

  .opt {
    text-transform: none;
    letter-spacing: 0;
    opacity: 0.7;
  }

  .row {
    display: flex;
    gap: 10px;
  }

  .input {
    width: 100%;
    padding: 9px 11px;
    background: var(--surface-1);
    border: 1px solid var(--border);
    border-radius: 6px;
    color: var(--text);
    font-size: 13px;
    outline: none;
    font-family: inherit;
    box-sizing: border-box;
  }

  .input:focus {
    border-color: var(--accent);
  }

  .mono {
    font-family: var(--font-mono, monospace);
    font-size: 12px;
  }

  textarea.input {
    resize: vertical;
  }

  .input-row {
    display: flex;
    gap: 6px;
    align-items: center;
  }

  .settings-box {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px 12px;
    margin-bottom: 12px;
    background: rgba(0, 0, 0, 0.12);
  }

  .settings-box summary {
    cursor: pointer;
    font-size: 13px;
    color: var(--text);
    user-select: none;
  }

  .settings-box[open] summary {
    margin-bottom: 12px;
  }

  .checkbox {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 8px;
    font-size: 12px;
    color: var(--text-muted);
    text-transform: none;
    letter-spacing: 0;
  }

  .hint {
    margin: 6px 0 0;
    font-size: 11px;
    color: var(--text-muted);
    line-height: 1.45;
  }

  .hint a {
    color: var(--accent);
  }

  .local-hint {
    color: #6ee7a8;
  }

  .notice {
    font-size: 12px;
    line-height: 1.5;
    color: #fbbf24;
    background: rgba(251, 191, 36, 0.08);
    border: 1px solid rgba(251, 191, 36, 0.25);
    border-radius: 6px;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    align-items: flex-start;
  }

  .working {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 13px;
    color: var(--text-muted);
    padding: 8px 0;
  }

  .working-spinner {
    width: 16px;
    height: 16px;
    border: 2px solid var(--border);
    border-top-color: var(--accent);
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .error {
    margin-top: 10px;
    padding: 8px 12px;
    background: rgba(239, 68, 68, 0.1);
    border: 1px solid rgba(239, 68, 68, 0.3);
    border-radius: 6px;
    color: #ff8080;
    font-size: 12px;
    line-height: 1.5;
  }

  .modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 16px;
  }

  .review-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    color: var(--text-muted);
    margin-bottom: 10px;
  }

  .proposal-list {
    display: grid;
    gap: 4px;
    max-height: 46vh;
    overflow-y: auto;
    padding-right: 4px;
  }

  .proposal {
    display: grid;
    grid-template-columns: 18px 40px 1fr auto 24px;
    align-items: center;
    gap: 8px;
    padding: 4px 6px;
    border-radius: 6px;
    background: var(--surface-1);
  }

  .proposal.excluded {
    opacity: 0.45;
  }

  .thumb {
    width: 40px;
    height: 34px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--surface-3);
    border-radius: 4px;
    overflow: hidden;
  }

  .thumb img {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }

  .thumb-missing {
    font-size: 8px;
    color: var(--text-muted);
    text-align: center;
    line-height: 1.1;
  }

  .proposal-name {
    background: transparent;
    border: 1px solid transparent;
    border-radius: 4px;
    color: var(--text);
    font-size: 13px;
    padding: 4px 6px;
    font-family: inherit;
    outline: none;
    min-width: 0;
  }

  .proposal-name:hover,
  .proposal-name:focus {
    border-color: var(--border);
    background: var(--surface-2);
  }

  .proposal-source {
    font-size: 10px;
    color: var(--text-muted);
    text-transform: uppercase;
    letter-spacing: 0.4px;
    white-space: nowrap;
  }

  .proposal-remove {
    background: transparent;
    border: none;
    color: var(--text-muted);
    cursor: pointer;
    font-size: 15px;
    line-height: 1;
  }

  .proposal-remove:hover {
    color: var(--danger);
  }

  .btn {
    padding: 9px 16px;
    border: none;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    font-family: inherit;
    transition: background 0.15s, opacity 0.15s;
  }

  .btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .btn-sm {
    padding: 5px 10px;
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

  .btn-ghost {
    background: transparent;
    border: 1px solid var(--border);
    color: var(--text-muted);
    padding: 6px 10px;
    font-size: 12px;
  }

  .btn-ghost:hover:not(:disabled) {
    color: var(--text);
    border-color: var(--accent);
  }

  @media (max-width: 620px) {
    .overlay {
      padding: 12px 8px;
    }
    .row {
      flex-direction: column;
      gap: 0;
    }
    .field-sm {
      flex: 1;
    }
    .proposal {
      grid-template-columns: 18px 34px 1fr 20px;
    }
    .proposal-source {
      display: none;
    }
  }
</style>
