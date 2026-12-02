import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));

// Deck the Halls door-decorating contest: a second site built from this repo.
// Shares package.json, .env.local and src/firebase.js with the bake-off.
export default defineConfig({
  root: 'deck-the-halls',
  envDir: here,
  plugins: [react(), tailwindcss()],
  base: './',
  build: {
    outDir: '../dist-doors',
    emptyOutDir: true,
  },
});
