import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH is set by the deploy workflow (for example "/wall-e/" on GitHub Pages).
// "./" keeps local builds and previews working from any folder.
const base = process.env.BASE_PATH ?? './';

export default defineConfig({
  base,
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
    // The game, and the progress page parents open from any device.
    rolldownOptions: { input: ['index.html', 'progress.html'] },
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,m4a,mp3}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
      manifest: {
        name: 'Space-Block Academy',
        short_name: 'Space-Block',
        description: 'Maths and physics games: make ten, land on the Moon, grow the base.',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#0b1026',
        theme_color: '#0b1026',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
