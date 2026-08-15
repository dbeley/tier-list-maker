import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

// https://vite.dev/config/
export default defineConfig({
  plugins: [svelte()],
  base: './',  // Relative paths for GitHub Pages
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
})
