# Tier List Maker

A drag-and-drop tier list creator with image search. Create, customize, and export tier lists with ease.

## Features

- **Drag & Drop** — Drag items between tiers and the unranked pool
- **Image Search** — Search for images via Openverse (CC-licensed) and Wikimedia Commons
- **Customizable Tiers** — Add, remove, rename, and recolor tiers
- **Export as PNG** — Download your tier list as a high-resolution image
- **Import/Export JSON** — Save and load your tier list data
- **Persistent State** — Your work is saved to localStorage automatically
- **Dark Theme** — Easy on the eyes

## Quick Start

### With NixOS

```bash
nix develop
npm install
npm run dev
```

### Without NixOS

```bash
# Requires Node.js 18+
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

## Development

```bash
npm run dev       # Start dev server with hot reload
npm run build     # Build for production
npm run preview   # Preview production build
```

## Deploy to GitHub Pages

1. Push this repo to GitHub
2. Go to **Settings → Pages**
3. Set **Source** to "GitHub Actions"
4. The workflow in `.github/workflows/deploy.yml` will build and deploy automatically

Or manually:

```bash
npm run build
# Upload the `dist/` folder to GitHub Pages
```

## NixOS Host

To serve from a NixOS machine, add this to your configuration:

```nix
services.caddy = {
  enable = true;
  virtualHosts."tierlist.example.com" = {
    extraConfig = ''
      root * /path/to/tier-list-maker/dist
      file_server
      try_files {path} /index.html
    '';
  };
};
```

## Tech Stack

- **Svelte 5** — Reactive UI with runes
- **Vite** — Fast build tooling
- **html-to-image** — PNG export
- **Openverse API** — CC-licensed image search
- **Wikimedia Commons** — Fallback image search

## License

MIT
