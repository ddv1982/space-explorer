import { undercarriage, gearFrames } from './src/config/undercarriage.ts';
import { waterMotion } from './src/config/water.ts';
import { surfaceShaders } from './src/config/surfaceShaders.ts';
import { surfaces, vehicles, minerals } from './src/config/surfaces.ts';
import { sights } from './src/config/sights.ts';
import { regions } from './src/config/regions.ts';
import { trails } from './src/config/trails.ts';
import { fleetCatalog } from './src/config/fleetCatalog.ts';
import { PLANET_INTERMISSION_PROFILES } from './src/config/planetProfiles.ts';
import { shaders } from './src/config/shaders.ts';
import { SFX } from './src/systems/audio/sfx/recipes.ts';
import { SECTOR_PATHS } from './src/config/flightPaths.ts';
import { EXPEDITION } from './src/config/sites.ts';
import { CROSSINGS } from './src/config/crossings.ts';
import { defineConfig } from 'vite';
import path from 'path';
import { story } from './src/config/story/catalog.ts';
import { LEVELS } from './src/config/levels/registry.ts';

// Browser tests run against the dev server (the harness is dev-only); keep their pages stable.
const e2e = process.env.SPACE_EXPLORER_E2E === '1';

// Keep the runtime exports stable for all consumers. Boot fills these containers
// from one content-hashed request before any scene builds shaders or audio.
const dataModules = new Map([
  ['config/undercarriage', 'export const undercarriage={},gearFrames={};'],
  ['config/water', 'export const waterMotion = {};'],
  ['config/surfaceShaders', 'export const surfaceShaders = {};'],
  ['config/sights', 'export const sights = {};'],
  ['config/regions', 'export const regions = {};'],
  ['config/trails', 'export const trails = {};'],
  ['config/fleetCatalog', 'export const fleetCatalog = {};'],
  ['config/story/catalog', 'export const story = {};'],
  ['config/flightPaths', 'export const SECTOR_PATHS = [];'],
  ['config/sites', 'export const EXPEDITION = [];'],
  ['config/crossings', 'export const CROSSINGS = [];'],
  ['config/planetProfiles', 'export const PLANET_INTERMISSION_PROFILES = [];'],
  ['config/shaders', 'export const shaders = {};'],
  ['systems/audio/sfx/recipes', 'export const SFX = {};'],
]);
const source = path.resolve(import.meta.dirname, 'src');

export default defineConfig({
  // The authoring modules expand scores and waves at build time. Ship their data as a
  // separately cached asset, keeping the generators out of the browser's module graph.
  plugins: [
    {
      name: 'campaign-data',
      apply: 'build',
      load(id) {
        if (!id.endsWith('.ts')) return;
        const key = path.relative(source, id).replaceAll(path.sep, '/').slice(0, -3);
        if (key === 'config/surfaces') {
          const ref = this.emitFile({
            type: 'asset',
            name: 'destinations.json',
            source: JSON.stringify({
              surfaces,
              vehicles,
              minerals,
              regions,
              trails,
              sights,
              waterMotion,
              surfaceShaders,
              undercarriage,
              gearFrames,
            }),
          });
          return `export const surfaces = [], vehicles = {}, minerals = {}, surfaceUrl = import.meta.ROLLUP_FILE_URL_${ref};`;
        }
        if (key !== 'config/levels/registry') return dataModules.get(key);
        const ref = this.emitFile({
          type: 'asset',
          name: 'campaign.json',
          source: JSON.stringify({
            levels: LEVELS,
            fleetCatalog,
            story,
            paths: SECTOR_PATHS,
            sites: EXPEDITION,
            crossings: CROSSINGS,
            shaders,
            sounds: SFX,
            planets: PLANET_INTERMISSION_PROFILES,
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
      phaser: path.resolve(import.meta.dirname, 'node_modules/phaser/dist/phaser-arcade-physics.min.js'),
    },
  },
  build: {
    target: 'es2020',
    // Avoid legacy CSS expansion. Keep fallbacks through Safari 15.
    cssTarget: ['chrome90', 'firefox95', 'safari15'],
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        // Shared chunks are referenced from many import tables. Preserve
        // meaningful names for scenes and the separately budgeted engine.
        chunkFileNames: ({ name }) =>
          name.endsWith('Scene') || name === 'phaser' ? 'assets/[name]-[hash].js' : 'assets/[hash].js',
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
