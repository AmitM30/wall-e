import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import type { Release } from './src/core/version';

// BASE_PATH is set by the deploy workflow (for example "/wall-e/" on GitHub Pages).
// "./" keeps local builds and previews working from any folder.
const base = process.env.BASE_PATH ?? './';

/**
 * Tells the game which lines a parent has recorded, as a map from a line's key to its file.
 * It is read from the `voice` folder of the public directory, so a new clip needs no change in the code.
 */
const voiceClips = (): Plugin => ({
  name: 'voice-clips',
  config({ root = '.', publicDir }) {
    const folder = resolve(root, publicDir || 'public', 'voice');
    // The two formats the service worker below keeps for offline play.
    const files = existsSync(folder) ? readdirSync(folder).filter((f) => /\.(m4a|mp3)$/.test(f)) : [];
    const clips = Object.fromEntries(files.map((f) => [f.slice(0, -4), f]));
    return { define: { __VOICE_CLIPS__: JSON.stringify(clips) } };
  },
});

/**
 * Tells the game its version. RELEASE is set by the deploy workflow; without it the game says "dev".
 * The build stops if the commits cannot be counted: a wrong number is worse than none.
 */
const version = (): Plugin => ({
  name: 'version',
  config: () => ({ define: { __RELEASE__: JSON.stringify(process.env.RELEASE ? release() : null) } }),
});

function release(): Release {
  const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  if (git('rev-parse', '--is-shallow-repository') !== 'false') {
    throw new Error('The version is the number of commits, and this checkout has only the newest: it needs "fetch-depth: 0".');
  }
  // The day in the time zone of whoever merged it. Building the same commit again gives the same files.
  return { commits: Number(git('rev-list', '--count', 'HEAD')), day: git('log', '-1', '--format=%cs') };
}

export default defineConfig({
  base,
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
    // The game, and the progress page parents open from any device.
    rolldownOptions: { input: ['index.html', 'progress.html'] },
  },
  plugins: [
    voiceClips(),
    version(),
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
