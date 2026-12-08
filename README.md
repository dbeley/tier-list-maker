# Tier List Maker

A drag-and-drop tier list creator that runs entirely in the browser, hosted on GitHub Pages.

Search real logos, drop them into S/A/B/C/D/F tiers, rename anything inline, and export a PNG.
A list can also be generated from a topic with an LLM, which then fetches a logo for every item.

**Live:** https://dbeley.github.io/tier-list-maker/

## Features

- **Logo & image search** — four sources, ranked and de-duplicated:
  - **Iconify** (`logos:`, `simple-icons:`, `devicon:`…) — brand logos. This is what makes
    "linux distributions" or "browsers" work: exact, square, transparent logos.
  - **Wikipedia** article lead images — people, places, products.
  - **Wikimedia Commons** — one request per search, MIME/size filtered.
  - **Openverse** — CC-licensed photos, for non-brand subjects.
- **Relevance ranking** — token coverage, exact-name bonus, penalties for screenshots, diagrams,
  banners and tiny files, then de-duplication across sources (`src/lib/api/relevance.js`).
- **Rename any item** — double-click a tile (or `F2`, or the ✎ button). `Esc` cancels, `Enter` saves.
- **Drag & drop** — mouse and touch. Items can be reordered *inside* a tier, and touch drag
  long-presses to start (so the page still scrolls) and auto-scrolls near the screen edge.
- **Keyboard** — `Alt`+`←`/`→` moves an item to the previous/next tier, `Alt`+`↑`/`↓` reorders it.
- **AI item generation** — describe the list ("linux distributions"), pick a model, and get
  unranked items with logos. Review, rename or drop each one before adding.
- **Customisable tiers** — add, rename, recolour, reorder, remove (a removed tier returns its
  items to Unranked).
- **PNG export** at 2× with a filename derived from the title.
- **JSON import/export**, automatic `localStorage` persistence, undo after delete.

## Quick start

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/
npm test         # unit tests (node:test, no extra dependency)
```

On NixOS: `nix develop` gives Node 22, then the same commands.

## Generate items with an LLM

A static GitHub Pages site can only call APIs that send CORS headers. These were verified from
a real browser, so the table is about what actually works, not what is documented:

| Provider | Direct from the page |
|---|---|
| OpenRouter, Groq, DeepSeek, Mistral, Together, HuggingFace router, Google Gemini | yes |
| OpenAI | no (CORS) |
| **OpenCode Zen / Go** | **no** — `opencode.ai` answers 404 to the CORS preflight |

Your key never leaves the browser: it is sent straight to the provider and kept in
`sessionStorage` (or `localStorage` if you tick "remember on this device").

### Using OpenCode Zen / Go anyway

`opencode.ai` refuses browser requests, and browsers refuse to let an `https://` page reach
`127.0.0.1` without a permission prompt. So serve the app locally instead — one command, page
and API on the same origin, no key to type:

```bash
npm run local      # builds, then serves http://127.0.0.1:8788/
```

Then in the app: **Generate with AI → Provider: OpenCode Zen → Use local proxy**. The base URL
becomes the same origin, and the proxy supplies your key from `$OPENCODE_API_KEY`,
`$OPENCODE_GO_API_KEY`, `~/.hermes/.env` or the OpenCode CLI's `auth.json`. It is never printed
and never sent anywhere except the provider.

The proxy only answers the GitHub Pages origin and localhost, so another website cannot ride on
your subscription, and it listens on `127.0.0.1` unless you pass `HOST=0.0.0.0`.

### No key at all

The **Paste a list** tab accepts any text or JSON (one item per line works). Run your prompt in
`opencode`, ChatGPT, whatever, paste the answer, and the app still resolves logos for every item.

## How it is built

```
src/
  App.svelte               layout, PNG export, undo toast
  app.css                  theme tokens + self-hosted Inter @font-face
  assets/fonts/            Inter variable woff2 (latin) + OFL licence
  lib/
    stores.svelte.js       single source of truth: validated state + debounced persistence
    normalize.js           validation/normalisation of anything loaded or imported
    api/
      images.js            the four CORS-safe image sources + name -> logo resolution
      relevance.js         pure scoring / ranking / de-duplication
      llm.js               provider presets, request building, readable errors
      llmParse.js          tolerant parsing of model output
      cache.js             localStorage result cache with TTL
    drag/
      dropZoneRegistry.js  which elements are drop targets
      dropTargets.js       point -> { zone, insertion index } (shared by mouse and touch)
      touchDrag.js         long-press drag, floating clone, edge auto-scroll
    TierRow.svelte, TierItem.svelte, UnrankedPool.svelte,
    ImageSearch.svelte, AiGenerate.svelte, Settings.svelte
test/                      unit tests for the pure modules
tools/cors-proxy.mjs       optional local proxy for providers without CORS
```

Everything except the optional proxy is static: no server, no build-time secrets, no tracking.

## Deploy to GitHub Pages

Push to `main` — `.github/workflows/deploy.yml` runs the unit tests, builds with Node 22 and
publishes `dist/`. In **Settings → Pages**, the source must be **GitHub Actions** (already set
for this repo).

## Tech stack

- **Svelte 5** (runes) + **Vite**
- **html-to-image** for PNG export
- **Iconify / Wikipedia / Wikimedia Commons / Openverse** image APIs
- **Inter** self-hosted (variable, latin subset) — no third-party font CDN, so the export can
  inline the font. SIL Open Font License 1.1, see `src/assets/fonts/OFL.txt`
- **node:test** for the unit tests, run by CI before every deploy

## License

MIT
