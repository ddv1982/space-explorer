import { SECTOR_PATHS } from './src/config/flightPaths.ts';
import { EXPEDITION } from './src/config/sites.ts';
import { CROSSINGS } from './src/config/crossings.ts';
import { defineConfig } from 'vite';
import path from 'path';
import { story } from './src/config/story/catalog.ts';
import { LEVELS } from './src/config/levels/registry.ts';

// Browser tests run against the dev server (the harness is dev-only); keep their pages stable.
const e2e = process.env.SPACE_EXPLORER_E2E === '1';

export default defineConfig({
  // The authoring modules expand scores and waves at build time. Ship their data as a
  // separately cached asset, keeping the generators out of the browser's module graph.
  plugins: [
    {
      name: 'campaign-data',
      apply: 'build',
      load(id) {
        if (id === path.resolve(import.meta.dirname, 'src/config/story/catalog.ts')) return 'export const story = {};';
        if (id === path.resolve(import.meta.dirname, 'src/config/flightPaths.ts'))
          return 'export const SECTOR_PATHS = [];';
        if (id === path.resolve(import.meta.dirname, 'src/config/sites.ts')) return 'export const EXPEDITION = [];';
        if (id === path.resolve(import.meta.dirname, 'src/config/crossings.ts')) return 'export const CROSSINGS = [];';
        if (id !== path.resolve(import.meta.dirname, 'src/config/levels/registry.ts')) return;
        const ref = this.emitFile({
          type: 'asset',
          name: 'campaign.json',
          source: JSON.stringify({
            levels: LEVELS,
            story,
            paths: SECTOR_PATHS,
            sites: EXPEDITION,
            crossings: CROSSINGS,
          }),
        });
        return `export const LEVELS = []; export const campaignUrl = import.meta.ROLLUP_FILE_URL_${ref};`;
      },
    },
  ],
  server: e2e ? { hmr: false, watch: null } : undefined,
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      // The game uses Arcade throughout. Phaser's published Arcade build omits Matter.js.
      phaser: path.resolve(import.meta.dirname, 'node_modules/phaser/dist/phaser-arcade-physics.js'),
    },
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/phaser')) {
            return 'phaser';
          }

          if (id.includes('node_modules')) {
            return 'vendor';
          }
        },
      },
    },
  },
});
